# app_game_runtime

Composes `app_game` with the Engine's native/Host module ABI, input translation,
rendering and diagnostic JSON. The same implementation runs on both platforms.
It depends publicly on `examples_common` for the Engine ABI type, privately on
`app_game` and Raylib Lite. The model never depends back on this adapter.

```c
const raylib_lite_game_module_v1_t *module = app_game_runtime_module();
/* The Engine allocates module->state_size and drives the documented lifecycle. */
```

The getter returns an immutable borrowed descriptor without errors or timeouts.
The Engine allocates zeroed `state_size` bytes per instance and retains them through
shutdown. That storage holds one owned opaque model handle. Shutdown releases it,
including after partial initialization. Callbacks run serially on the owning
loop, never from an ISR or after shutdown. State/input remain valid for each call.

`initialize` borrows nullable `asset_root` for the call (this template has no assets),
returning 0 on success or -1 on model allocation/configuration failure. `render`
returns 0 on a submitted frame, -1 if unavailable. `state_json` borrows output;
capacity counts bytes including NUL, while its result excludes NUL. It returns -1
for NULL output, zero capacity or truncation. Other results follow Engine ABI v1.

Callbacks do not wait on worker tasks. Initialization and rendering use Engine
scheduling with no additional deadline. Its single drawing context permits one
active renderer; model instances remain isolated.

Project identity, viewport pixels and tick frequency (Hz) live in
`private/game_config.h`; this directory is never exported to another component.
Keep gameplay in `app_game`, platform translation and drawing here. Introduce a
separate renderer only when its independent responsibility warrants it.

The current Engine Host runner accepts source lists but cannot declare component
include directories. Source files therefore reference application **public**
headers by relative path, while firmware also declares explicit CMake dependencies.
No private headers cross component boundaries and no third-party runner is patched.

The single application bridge registers Iris RPC `0x2400/1`. A bounded mailbox
protected by a FreeRTOS spinlock separates the RPC worker from the game loop.
The request is `v1 <revision> <growth> <visible> <effect> <ack>`; response JSON
contains schema, event, action, growth, visible and revision. Effect values are
0 idle, 1 water, 2 wind, 3 feeding. The response describes the last completed
game tick, not the newly queued command; the desktop polls for applied state.
Registration failure aborts initialization; shutdown unregisters the service.
Host simulation uses no-op bridge functions and never opens hardware.

`private/generated/plant_shapes.h` is generated from the user's five transparent camphor SVGs.
In the desktop demo, run `tools/import-camphor.mjs`, then `tools/export-shape.mjs`.
The source art is aligned to a common root; 480px palette rectangles become triangles
through `shared/tree-art.js` and `shared/shape.js`. Five arrays serve all 13 growth
levels (stage changes at 0, 3, 6, 9 and 12), preserving existing progress.
Regenerate rather than hand-edit. The native renderer uses five colors and binary
edge coverage; desktop SVG rendering retains the source's antialiasing.
After component source changes restart the Host simulator: this pinned runner's
hot reload watches main/ and configuration, not components/.

The bridge also accepts `v2 <revision> <growth> <visible> <effect> <ack>
<scene_id> <scene_mode> <scene_ms> <edge>` (one line). The bounded payload is
at most 127 bytes. Elapsed time accepts -5000..3600000 ms; modes 0..3 and edges
0..2 are checked before publishing the mailbox. Responses retain schema 1 and
advertise `canopy:2`, with the applied scene ID/mode/time. A v1 request returns
to ordinary rendering, so older desktop clients remain compatible.

The shared native renderer grows the generated vector tree for 4800 ms and
scales/leans it beyond the viewport over 2200 ms, retaining the trunk on screen.
The desktop renders its own expanded crown from the same scene time. Host and
device use this exact C renderer; desktop preview is a visual approximation.

The bridge advertises `ambient:1` and `gestures:3`. `v3` extends the v2 request
with `<ambient_kind> <ambient_ms> <ambient_manual>` (0..6, 0..3600000, 0..1).
Legacy v1/v2 requests clear ambient playback. Native and Host share the same
pose/gesture implementation; the desktop uses its existing richer leaf animation.
The RPC command and snapshot are copied separately to keep loop stack usage bounded.

Gesture capability 3 adds manual rain (ambient kind 6), rest button event 7, and downward swipe dismissal event 8. The two bottom controls are REST and CANOPY; there is no top canopy control.

## Small-screen introduction and clockwise display

The shared renderer now starts with the approved title, greeting and three original
saplings. Assets are generated by `tools/prepare-intro.py` from the existing
SVG files and Fusion Pixel font; font license files remain in the source assets.
No new canopy renderer or projection flow is introduced. Confirmation returns to
the original REST/CANOPY screen. The device stores the chosen species in its own
`tree_intro` NVS namespace; a failed write leaves the choice screen retryable.
Every boot starts at the title, including when a species is already stored;
the stored species only selects the initial item in the chooser.
The browser Host keeps this choice in memory only. Host reset returns to the title.

`screen_rotation.h` rotates the acquired RGB565 framebuffer 90 degrees clockwise
in place immediately before presentation. Pointer input is transformed by its
inverse before reaching the model, so all original hit targets remain aligned.
Both Host and firmware use these transforms. Physical orientation still requires
checking the installed module. Projection is not required for the introduction.

The introduction and daily REST/CANOPY controls share the neon green palette in
`private/button_theme.h` (#c6ff35 fill, dark text/border and an offset shadow).
Daily controls darken and shift down while held; their hit areas and actions are
unchanged and stay inside the physical R60 display outline after rotation.

Each confirmed planting now resets the native growth/activity model and creates a
nonzero random `plant_session`. Bridge responses advertise `session_sync:1` and
include that token, `tree_choice`, and `intro_step`. The desktop starts a new garden
once per device/token, preserving inspiration files but excluding their old fruit
count. Its persisted `deviceSession` prevents reconnects from starting over.
`v4` adds the accepted planting token after the v3 fields. Until that token matches,
the native bridge rejects incoming growth, ownership, canopy and ambient state;
it also rejects host state throughout introduction. Old hosts cannot overwrite a
fresh sapling with a previous garden. Local interactions still work offline.

Newly selected saplings start at a larger 216 px display height. Below growth 6,
the two bottom targets show pixel-font water/fertilizer labels and request care;
each care action adds two growth levels, including offline. At growth 6 the same
row returns to REST/CANOPY. Display height eases toward 297 px as it grows.
Device action 9 denotes fertilizer; action 3 retains its existing wind meaning.
A hidden tree no longer disables small-screen tap detection. Only a transition
from visible to hidden cancels an in-flight gesture; subsequent host heartbeats
do not erase a pending return double tap. Desktop routing accepts the device
travel gesture in both ownership states, retaining in-flight transfer guards.

Green trees reuse the supplied camphor artwork: the selected sapling transitions
to the existing young tree, then the existing mature tree at growth 6. Growth 12
uses the existing flowering artwork. No replacement branch or leaf art is introduced.
Watering and feeding play distinct 3-second animations; green-tree double taps,
REST and CANOPY stay locked until maturity and the final care reveal complete.
The desktop green renderer rejoins the existing foliage/flower/fruit renderer on
maturity, including the original fruit-per-collected-file behavior. Other species
retain their existing visuals. Read-only diagnostics expose care_kind/can_travel.

## Bird return and canopy handoff

Bridge capability `bird:1` supports v5, which appends
`<bird_id> <bird_ms> <bird_edge>` to v4. IDs are nonzero uint32 values;
elapsed milliseconds accept -5000..3600000 and edge is left/right/bottom (0/1/2).
A zero ID clears the journey. The game loop owns elapsed time and drawing;
mailbox replies expose `bird_id`, `bird_ms`, and `bird_landed`.
Landing is acknowledged only after a frame at or beyond 5400 ms is presented,
not by the transport timer. A new journey, planting, or host timeout clears it.

The angular bird reuses the browser artwork and 3400/1300/700 ms choreography.
Its feet meet the original camphor's right twig. Desktop holds the perch until
receiving the matching acknowledgement, then starts the existing canopy scene.
Without a projector, that scene plays on the small screen alone; the desktop
does not expand a substitute canopy. The standalone Host simulator's REST
button previews this return and handoff locally (excluded from ESP builds).

## Continuous canopy rise and quiet return

The native crown now rises at a constant 91 px/s over 7000 ms, matching the
browser's 637 px extension. Green mature trees retain their 390 px scale when
entering canopy mode. The model anchors time once per scene phase and advances
locally, so delayed repeated host samples cannot rewind or jump the animation.
Return/cancel and new scene IDs still establish a new timeline normally.

During the bird's home flight, the daily caption and buttons fade together over
1400 ms starting at journey time 3400 ms. Canopy mode shows no preparation,
return, or PIR text; its existing tap-to-return interaction remains active.

## Daily travel controls

Mature daily controls now read 休息一下 and 桌面旅游 in the existing pixel font.
The right button emits travel action 1, identical to the double-tap gesture;
care controls and their maturity gate are unchanged. Canopy still follows the
bird journey instead of being launched by the travel button.

`preview.html` uses the Host's supported custom-preview manifest entry and
frame/input endpoints. Its desktop surface reuses the last native tree frame;
no replacement tree drawing is introduced. Offline Host travel toggles visibility
for this simulation, while ESP builds keep offline trees at home. Both surfaces
support double-tap return. No device firmware was installed for this change.

Canopy apple extension (v6): v5 plus `play_id shake_ms apple_ms` and advertised
`canopy_play:1`. `apple_ms=-10000` means no apple; the desktop uses -1600 to allow a
2.5-second projection shadow before the native handoff at 2100 ms after a 600 ms look-down cue (offline uses
-600). The native apple descends for 1500 ms, impacts at 3600 ms and finishes at
5200 ms; these named timings in `app_game.h` match desktop `canopy-play.js`. The RPC parser uses a bounded 256-byte stack buffer for 19 decimal fields;
this small fixed scratch is within the existing RPC task stack budget. The same C
renderer animates the original seated sprite's brief impact response and a small
polygonal apple. Resting sprite position, proportions and source data are unchanged.
The new EXIT button is separate from the tree hit region. Build and simulator
verification do not imply installation or physical projector acceptance.

Canopy gaze guidance (2026-12-06): during growth, 0.8–8.2 seconds, a centered 72px midnight-blue (#18283b)
“抬头看看” sprite in the existing pixel font and upward arrow guide the viewer to the projection.
The cue stays within the R60 safe area, clears on exit, and shares timing with
`renderer/canopy-guidance.js`.

Care settling (2026-12-06): watering and fertilizer retain their first 1.8
seconds; the remaining 1.2 seconds run at 1.5x speed, finishing at 2.6 seconds
(78 ticks). Input unlock, native care visuals and final growth interpolation
use the same accelerated tail.

### 沉浸休息（2026-12-06）

苹果动画结束后显示 EXIT 左侧的「沉浸休息」按钮，命中框为 x=36..229、y=424..463。action 12 请求主机播放；`immersive_rest:1` 表示支持 v7，v7 在 v6 字段后追加 0/1 播放状态。播放中屏蔽树干点按和重复启动，保留 EXIT。等待阶段取消一分钟自动结束；离线模拟器在休息 30 秒后退出，在线由主机在末尾 2.2 秒触发返回。丢失心跳的既有退出规则保留。

树干点击即时反馈（2026-12-06）：有效树干触摸抬手后，本地立即启动 650 ms 树干轻摆及四片绿色光点；在线时不等待主机回复。落果或沉浸播放期间仍回应触摸，但不重置落果、计数或播放。反馈不移动坐姿人物和树根，退出场景时清除。

首次点树引导（2026-12-06）：「抬头看看」退场且可点按（scene_ms >= 8200）后，右侧显示 48px 蓝黑色「碰碰我」，向左箭头指向树干。提示文字区域也接受点按；第一次有效触摸本地立即隐藏，同场景不再出现。退出再进入重置引导。
