// SPDX-License-Identifier: Apache-2.0
#pragma once
#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/** Opaque model owned by one loop; no concurrent or ISR access.
 * Lifecycle and timing contracts: ../README.md. */
typedef struct app_game *app_game_handle_t;

enum { APP_GAME_DOUBLE_TAP_TICKS = 12, APP_GAME_ACTION_AMBIENT = 6, APP_GAME_ACTION_REST = 7, APP_GAME_ACTION_DISMISS = 8 };
enum { APP_GAME_ACTION_FERTILIZE = 9, APP_GAME_NURSERY_GROWTH = 6, APP_GAME_CARE_TICKS = 78, APP_GAME_CARE_TAIL_TICKS = 54 };
/* Open touch when the look-up cue ends, while projection foliage continues. */
enum { APP_GAME_ACTION_CANOPY_TAP = 10, APP_GAME_CANOPY_READY_MS = 8200, APP_GAME_NO_APPLE = -10000 };
/* Shared apple clock, matching desktop shared/canopy-play.js (milliseconds). */
enum { APP_GAME_APPLE_START_MS = 2100, APP_GAME_APPLE_IMPACT_MS = 3600,
       APP_GAME_APPLE_BOUNCE_END_MS = 4250, APP_GAME_APPLE_FADE_MS = 4800, APP_GAME_APPLE_END_MS = 5200 };
enum { APP_GAME_ACTION_RESET = 11 };
enum { APP_GAME_ACTION_IMMERSIVE = 12, APP_GAME_IMMERSIVE_MS = 30000 };
enum { APP_GAME_RESET_X = 400, APP_GAME_RESET_Y = 28, APP_GAME_RESET_W = 44, APP_GAME_RESET_H = 44 };
enum { APP_GAME_RESET_CANCEL_X = 76, APP_GAME_RESET_ACCEPT_X = 254, APP_GAME_RESET_DIALOG_Y = 266,
       APP_GAME_RESET_DIALOG_W = 150, APP_GAME_RESET_DIALOG_H = 44 };

typedef enum {
    APP_GAME_OK = 0,
    APP_GAME_INVALID_ARGUMENT,
    APP_GAME_NO_MEMORY,
} app_game_err_t;

typedef struct {
    uint16_t width;    /**< Viewport width in pixels, 1..65535. */
    uint16_t height;   /**< Viewport height in pixels, 1..65535. */
} app_game_config_t;

enum { APP_INTRO_SPLASH, APP_INTRO_HELLO, APP_INTRO_CHOOSE, APP_INTRO_DONE };

typedef struct {
    uint8_t intro_step;
    uint8_t tree_choice; /**< 0 pink, 1 green, 2 gold; 255 legacy tree. */
    uint32_t plant_session; /**< New planting token; host must acknowledge before syncing. */
    uint32_t tick;       /**< Update count, wraps modulo 2^32; not milliseconds. */
    int32_t pointer_x;   /**< Pixels from left edge, 0..width-1. */
    int32_t pointer_y;   /**< Pixels from top edge, 0..height-1. */
    bool pointer_down;
    bool paused;
    bool reset_confirm; /**< Modal confirmation; tree-body input is consumed while open. */
    uint8_t growth;
    bool visible;
    bool online;
    uint8_t action;
    uint32_t event_id;
    uint32_t acknowledged;
    uint32_t revision;
    uint32_t last_sync_tick;
    uint8_t effect;
    uint32_t effect_tick;
    uint8_t care_kind; /**< Green sapling: 1 watering, 3 feeding; zero when idle. */
    uint32_t care_tick;
    uint32_t scene_id;
    int32_t scene_ms;    /**< Scene-local clock; negative values are a start countdown. */
    int32_t scene_return_from_ms;
    uint8_t scene_mode;  /**< 0 idle, 1 armed, 2 playing, 3 returning. */
    uint8_t scene_edge;  /**< Small screen beside desktop: 0 left, 1 right, 2 below. */
    uint32_t canopy_play_id;
    uint8_t canopy_taps;
    bool canopy_touched; /**< Dismiss the first-touch prompt immediately, including online input. */
    uint16_t canopy_feedback_ms; /**< Immediate local tap response remaining, 0..650 ms. */
    int32_t canopy_shake_ms, apple_ms; /**< Local effect clocks; APP_GAME_NO_APPLE means none. */
    bool rest_unlocked, immersive; /**< One rest activation per scene, after a completed apple. */
    int32_t immersive_ms;
    uint32_t bird_id;
    int32_t bird_ms;
    uint8_t bird_edge;
    bool bird_landed; /**< Set only after a settled frame is presented. */
    uint8_t ambient_kind; /**< 0 idle, 1 shake, 2 stretch, 3 peek, 4 dance, 5 listen, 6 rain. */
    uint32_t ambient_ms;
    bool ambient_manual;
} app_game_snapshot_t;

/** Copy config and create a caller-owned model; arguments must be non-NULL.
 * Width/height must be positive; clears *out_handle on failure.
 * Returns APP_GAME_OK, APP_GAME_INVALID_ARGUMENT or APP_GAME_NO_MEMORY. */
app_game_err_t app_game_create(const app_game_config_t *config, app_game_handle_t *out_handle);

/** Free the model and clear the handle; borrowed copies become invalid.
 * NULL pointer/handle is a no-op. */
void app_game_destroy(app_game_handle_t *handle);

/** Set the introduction step and choice on the owning loop. */
void app_game_intro(app_game_handle_t handle, uint8_t step, uint8_t choice);
/** Begin a fresh planting, clearing previous growth and activity. Token must be nonzero. */
void app_game_new_tree(app_game_handle_t handle, uint32_t session, uint8_t choice);
/** Reject stale host snapshots and all host state during introduction. */
bool app_game_accept_session(app_game_handle_t handle, uint32_t session);
/** Selected saplings use care controls until the initial growth stage completes. */
bool app_game_nursery(const app_game_snapshot_t *state);
/** Reset is offered only on the visible mature daily tree, outside scenes/care. */
bool app_game_can_reset(const app_game_snapshot_t *state);

/** Reset input, tick and pause state to zero; keep viewport. NULL is a no-op. */
void app_game_reset(app_game_handle_t handle);
/** Change pause state. NULL is a no-op. Pausing stops ticks, not input recording. */
void app_game_set_paused(app_game_handle_t handle, bool paused);
/** Set pointer coordinates in pixels (clamped to viewport) and button state.
 * NULL handle is a no-op. */
void app_game_set_pointer(app_game_handle_t handle, int32_t x, int32_t y, bool pressed);
/** Advance one fixed tick unless paused; the caller supplies cadence (default 30 Hz).
 * NULL handle is a no-op; no rendering or hardware access. */
void app_game_update(app_game_handle_t handle);
/** Return a value snapshot on the owning loop; NULL returns all zeros. */
app_game_snapshot_t app_game_read(app_game_handle_t handle);
/** Apply one desktop snapshot on the game loop. Growth is capped at 12.
 * ack identifies the last consumed touch event; revisions are host-owned. */
void app_game_sync(app_game_handle_t handle, uint32_t revision, uint8_t growth,
                   bool visible, uint8_t effect, uint32_t ack);
/** Set a canopy scene on the owning loop. Host refreshes elapsed milliseconds;
 * the game advances locally between snapshots. NULL or invalid modes are ignored. */
void app_game_canopy(app_game_handle_t handle, uint32_t id, uint8_t mode,
                     int32_t elapsed_ms, uint8_t edge);
void app_game_bird(app_game_handle_t handle, uint32_t id, int32_t elapsed_ms, uint8_t edge);
void app_game_bird_presented(app_game_handle_t handle, uint32_t id);
/** Anchor a new canopy interaction once; duplicate heartbeats never replay it. */
void app_game_canopy_play(app_game_handle_t handle, uint32_t id, int32_t shake_ms, int32_t apple_ms);
/** Apply host-authoritative rest state without rewinding its local clock. */
void app_game_immersive(app_game_handle_t handle, bool active);
bool app_game_can_immerse(const app_game_snapshot_t *state);

/** Apply ambient pose and elapsed milliseconds on the owning game loop. */
void app_game_ambient(app_game_handle_t handle, uint8_t kind, uint32_t elapsed_ms, bool manual);

#ifdef __cplusplus
}
#endif
