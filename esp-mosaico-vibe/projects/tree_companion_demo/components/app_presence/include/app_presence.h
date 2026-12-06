#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "esp_err.h"
#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    APP_PRESENCE_OFF = 0, APP_PRESENCE_STARTING, APP_PRESENCE_READY,
    APP_PRESENCE_NO_CAMERA, APP_PRESENCE_FRAME_ERROR, APP_PRESENCE_LOW_LIGHT,
    APP_PRESENCE_FLAT_FRAME, APP_PRESENCE_STALE_FRAME, APP_PRESENCE_MODEL_ERROR,
    APP_PRESENCE_STOPPING
} app_presence_health_t;

typedef struct {
    uint32_t session, sequence; // Service ID and processed-frame counter.
    uint32_t age_ms, inference_ms; // Milliseconds; age is UINT32_MAX before first frame.
    uint16_t width, height; // Source pixels.
    uint16_t faces, score_permille; // Face count and maximum score, 0..1000.
    uint16_t rotation_deg; // Last successful image rotation; not evidence of a face.
    uint16_t mean_luma; // Mean luminance, 0..255.
    bool enabled;
    app_presence_health_t health;
    int32_t error;
} app_presence_snapshot_t;

/** Register RPC 0x2401/1 and start one idle worker. Camera remains off until a
 * leased `p1 1` request. Called once by application startup; repeated calls fail.
 * Allocation/RPC failure rolls back. Ownership details: ../README.md. */
esp_err_t app_presence_start(void);
/** Request shutdown, unregister RPC and wait for the worker to return its frames.
 * Returns ESP_ERR_TIMEOUT without freeing live resources if cleanup takes >4 s. */
esp_err_t app_presence_stop(void);
/** Copy a thread-safe value snapshot. age_ms=UINT32_MAX before any valid sample. */
app_presence_snapshot_t app_presence_read(void);

#ifdef __cplusplus
}
#endif
