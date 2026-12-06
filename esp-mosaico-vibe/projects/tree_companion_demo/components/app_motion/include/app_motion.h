#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "esp_err.h"

typedef enum {
    APP_MOTION_OFF, APP_MOTION_STARTING, APP_MOTION_READY,
    APP_MOTION_NO_MODULE, APP_MOTION_ERROR, APP_MOTION_WARMUP, APP_MOTION_STOPPING
} app_motion_health_t;

typedef struct {
    uint32_t session, sequence, age_ms, events, motion_age_ms;
    bool enabled, motion, leds_off;
    int slot; // -1 unknown, 0 left, 1 right.
    app_motion_health_t health;
    int32_t error;
} app_motion_snapshot_t;

/** Start module discovery/LED clearing and RPC 0x2401/1; PIR sampling stays opt-in. */
esp_err_t app_motion_start(void);
/** Unregister RPC and wait up to four seconds for worker-owned cleanup. */
esp_err_t app_motion_stop(void);
/** Thread-safe value copy. Ages in ms; UINT32_MAX means no valid sample/event. */
app_motion_snapshot_t app_motion_read(void);
