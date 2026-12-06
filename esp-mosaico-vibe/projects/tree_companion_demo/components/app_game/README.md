# app_game

Owns viewport configuration, pointer state, pause/reset and fixed-step game rules.
It is pure C with no Engine, RTOS, display or other application dependency.
The private instance is defined only in `app_game.c`; `include/app_game.h` exports
an opaque handle, configuration values and value snapshots.

```c
app_game_handle_t game = NULL;
const app_game_config_t config = {480, 480}; /* pixels */
if (app_game_create(&config, &game) == APP_GAME_OK) {
    app_game_set_pointer(game, 20, 30, true);
    app_game_update(game); /* one fixed tick, not elapsed milliseconds */
    app_game_snapshot_t snapshot = app_game_read(game);
    (void)snapshot;
    app_game_destroy(&game);
}
```

The creator owns the handle and serializes every call on one loop. Config is
copied, snapshots contain no owned pointers, destroy clears the owner handle.
Destroy before reusing an owned handle slot; callbacks must not retain freed handles.
Calls are synchronous, with no locks, waits or deadlines; only create/destroy use
the allocator. Other operations perform bounded in-memory work. Creation reports
invalid arguments or allocation failure; harmless NULL behavior for other
operations is documented in the public header. Ticks wrap modulo 2^32; viewport
coordinates are pixels and are clamped.

Plant behavior: tree-body taps wait 12 ticks (400 ms at 30 Hz). One tap
cycles ambient states (idle/shake/stretch/peek/dance/listen); two taps issue only
travel. Offline double taps preserve visibility. Drag movement outside a 24-pixel radius,
pause, scene entry and visibility loss cancel pending taps. Water/wind/canopy
controls remain immediate. Offline water grows one step; tree-body taps never grow.
Online actions are acknowledged: 1 travel, 2 water, 3 wind, 4 canopy, 5 return,
6 ambient-next. One event stays in flight, with a bounded 32-action FIFO for
subsequent input. Ownership loss or heartbeat timeout clears queued input.
`app_game_sync` applies desktop growth/visibility; a 150-tick heartbeat timeout
marks the link offline while preserving visibility. Growth is bounded to 12.
`app_game_ambient` applies a pose and millisecond progress; manual poses loop.
The model advances pose time at 30 Hz between desktop corrections. Long-term
persistence belongs to the desktop coordinator.

The 24-pixel tolerance applies to daily tree taps and canopy taps, including
diagonal finger wobble. Once a gesture leaves that radius it remains a drag even
if the finger returns to its starting point. The 48-pixel downward dismissal
threshold and the 400 ms double-tap window remain unchanged. The desktop bridge
flushes a new action's pose and acknowledgement before its next idle delay or
sensor poll; it does not speculate about the host-owned ambient state.

Mature daily trees (growth >= 6, care animation finished, visible on the small
screen) expose a small circular-arrow symbol at the top right, with no visible
button box or text. Its 44 x 44 pixel touch target contains an approximately
18-pixel symbol. Opening it cancels pending taps; its modal
consumes tree and bottom-control input. Cancel preserves growth. Confirm on
release emits action 11 (desktop reset), clears local growth/effects and returns
to the opening introduction without rebooting. The existing planting flow then
creates a fresh session; old desktop heartbeats are rejected during introduction.
Scenes, bird journeys, hidden trees and seedlings do not expose RESET. Collected
inspiration files remain owned by the desktop archive and are never deleted.

Adapters translate input into these public calls. Rendering
reads snapshots and must not reach into the private struct. Test game rules with
a native C compiler without firmware or graphics dependencies.

The canopy scene adds actions 4 (start) and 5 (return). The CANOPY target is
the top-right rectangle, x > 310 and 62 <= y <= 104. During a scene any tap
requests return. Offline scenes animate locally without changing stored growth.
`app_game_canopy` sets scene ID, mode (0 idle/1 armed/2 playing/3 returning),
elapsed milliseconds and edge (0 left/1 right/2 below). The owning 30 Hz loop
advances 33/33/34 ms between host corrections. Armed scenes do not advance.
Remote scenes end on heartbeat loss; local scenes are bounded to one minute.
Invalid mode, edge or time values are ignored. There are no additional allocations.

2026-12-05 简化交互：底部左按钮 action=7 触发电脑休息提醒，右按钮 action=4 展开树荫；移除顶部按钮。单拍循环 0–6（6=下雨），双击 action=1；向下划至少 48 像素 action=8 拒绝当前提醒，主机仅在邀请中受理。下划取消待判定单拍。离线保留日常七态与树荫；提醒需连接电脑。

Canopy interaction: after 8200 ms (when the look-up cue ends), release a tap inside x=175..275,
y=20..375 to emit action 10. Three taps produce one apple in standalone mode;
online the desktop owns the count and sends the effect event. Effects reset on
scene changes, ignore duplicate/older IDs and advance locally between heartbeats.
The bottom-right EXIT region is the explicit scene exit; tree taps never travel.

### 沉浸休息（2026-12-06）

苹果动画结束后显示 EXIT 左侧的「沉浸休息」按钮，命中框为 x=36..229、y=424..463。action 12 请求主机播放；`immersive_rest:1` 表示支持 v7，v7 在 v6 字段后追加 0/1 播放状态。播放中屏蔽树干点按和重复启动，保留 EXIT。等待阶段取消一分钟自动结束；离线模拟器在休息 30 秒后退出，在线由主机在末尾 2.2 秒触发返回。丢失心跳的既有退出规则保留。
