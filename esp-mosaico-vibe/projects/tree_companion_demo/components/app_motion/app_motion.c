#include "app_motion.h"
#include <stdio.h>
#include <string.h>
#include "bsp/subboard.h"
#include "driver/gpio.h"
#include "esp_iris.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "mosaico_module_mgr.h"
#include "led_strip.h"
#include "soc/soc_caps.h"

enum { SAMPLE_MS = 100, LEASE_MS = 8000, WARMUP_MS = 15000, INTERACT_LED_COUNT = 6 };
typedef struct {
    app_motion_snapshot_t snapshot;
    bool running, stopping, requested;
    int64_t lease_at, sampled_at, motion_at;
    // Worker-owned: avoid the >128-byte discovery snapshot on task stacks.
    mosaico_module_mgr_info_t info;
    mosaico_module_lease_t lease;
    led_strip_handle_t strip;
    gpio_num_t pin;
    int64_t opened_at;
    bool previous_motion, module_ready, sampling;
} motion_context_t;
static motion_context_t context;
static portMUX_TYPE state_lock = portMUX_INITIALIZER_UNLOCKED;

static void set_health(app_motion_health_t health, esp_err_t error)
{
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.health = health;
    context.snapshot.error = error;
    context.snapshot.motion = false;
    taskEXIT_CRITICAL(&state_lock);
}

static void stop_sampling(void)
{
    context.sampling = false;
    context.previous_motion = false;
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.slot = -1;
    context.snapshot.motion = false;
    context.sampled_at = 0;
    context.motion_at = 0;
    taskEXIT_CRITICAL(&state_lock);
}

static esp_err_t close_module(void)
{
    context.module_ready = false;
    stop_sampling();
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.leds_off = false;
    taskEXIT_CRITICAL(&state_lock);
    if (!context.lease.id) {
        return ESP_OK;
    }
    if (context.strip) {
        const esp_err_t ret = led_strip_del(context.strip);
        if (ret != ESP_OK) {
            return ret;
        }
        context.strip = NULL;
    }
    esp_err_t ret = gpio_reset_pin(context.pin);
    if (ret != ESP_OK) {
        return ret;
    }
    ret = mosaico_module_mgr_release(&context.lease);
    if (ret != ESP_OK) {
        return ret;
    }
    context.lease.id = 0;
    return ESP_OK;
}

static esp_err_t clear_module_leds(void)
{
    const led_strip_config_t strip_config = {
        .strip_gpio_num = bsp_subboard_map_gpio((bsp_subboard_slot_t)context.lease.slot, GPIO_NUM_15),
        .max_leds = INTERACT_LED_COUNT,
        .led_model = LED_MODEL_WS2812,
        .color_component_format = LED_STRIP_COLOR_COMPONENT_FMT_GRB,
    };
    const led_strip_rmt_config_t rmt_config = {
        .clk_src = RMT_CLK_SRC_DEFAULT,
        .resolution_hz = 10 * 1000 * 1000,
        .mem_block_symbols = SOC_RMT_MEM_WORDS_PER_CHANNEL,
    };
    esp_err_t ret = led_strip_new_rmt_device(&strip_config, &rmt_config, &context.strip);
    if (ret == ESP_OK) {
        ret = led_strip_clear(context.strip);
    }
    return ret;
}

static esp_err_t open_module(void)
{
    esp_err_t ret = mosaico_module_mgr_init(NULL);
    if (ret != ESP_OK) {
        return ret;
    }
    const mosaico_module_mgr_claim_config_t claim = {
        .expected_type = MOSAICO_BOARD_TYPE_INTERACT,
        .slot = MOSAICO_MODULE_MGR_SLOT_AUTO, .timeout_ms = 800, .flags = 0,
    };
    ret = mosaico_module_mgr_claim(&claim, &context.lease);
    if (ret != ESP_OK) {
        return ret;
    }
    context.pin = bsp_subboard_map_gpio((bsp_subboard_slot_t)context.lease.slot, GPIO_NUM_4);
    const gpio_config_t config = {
        .pin_bit_mask = 1ULL << context.pin, .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE, .pull_down_en = GPIO_PULLDOWN_ENABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    ret = gpio_config(&config);
    if (ret == ESP_OK) {
        ret = clear_module_leds();
    }
    if (ret != ESP_OK) {
        const esp_err_t cleanup = close_module();
        return cleanup != ESP_OK ? cleanup : ret;
    }
    context.module_ready = true;
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.leds_off = true;
    taskEXIT_CRITICAL(&state_lock);
    return ESP_OK;
}

static void worker(void *unused)
{
    (void)unused;
    for (;;) {
        const int64_t now = esp_timer_get_time();
        taskENTER_CRITICAL(&state_lock);
        const bool stopping = context.stopping;
        const bool enabled = !stopping && context.requested && (now - context.lease_at) / 1000 < LEASE_MS;
        context.snapshot.enabled = enabled;
        taskEXIT_CRITICAL(&state_lock);
        if (stopping) {
            const esp_err_t ret = close_module();
            set_health(ret == ESP_OK ? APP_MOTION_OFF : APP_MOTION_STOPPING, ret);
            if (ret == ESP_OK) {
                break;
            }
        } else if (!context.module_ready) {
            // Keep the validated slot and idle-low LED output owned even when PIR is off.
            esp_err_t ret = close_module();
            if (ret == ESP_OK) {
                ret = open_module();
            }
            const bool missing = ret == ESP_ERR_TIMEOUT || ret == ESP_ERR_NOT_FOUND;
            set_health(ret == ESP_OK ? (enabled ? APP_MOTION_STARTING : APP_MOTION_OFF) :
                       missing ? (enabled ? APP_MOTION_NO_MODULE : APP_MOTION_OFF) : APP_MOTION_ERROR,
                       !enabled && missing ? ESP_OK : ret);
        } else {
            const esp_err_t ret = mosaico_module_mgr_get_info(context.lease.slot, &context.info);
            if (ret != ESP_OK || context.info.presence != MOSAICO_MODULE_PRESENCE_PRESENT ||
                    context.info.descriptor_state != MOSAICO_MODULE_DESCRIPTOR_VALID ||
                    context.info.eeprom.board_type != MOSAICO_BOARD_TYPE_INTERACT) {
                const esp_err_t cleanup = close_module();
                set_health(cleanup == ESP_OK ? APP_MOTION_NO_MODULE : APP_MOTION_ERROR,
                           cleanup != ESP_OK ? cleanup : ret != ESP_OK ? ret : ESP_ERR_NOT_FOUND);
            } else if (!enabled) {
                stop_sampling();
                set_health(APP_MOTION_OFF, ESP_OK);
            } else if (!context.sampling) {
                context.sampling = true;
                context.opened_at = now;
                taskENTER_CRITICAL(&state_lock);
                context.snapshot.slot = (int)context.lease.slot;
                taskEXIT_CRITICAL(&state_lock);
                set_health(APP_MOTION_WARMUP, ESP_OK);
            } else if ((now - context.opened_at) / 1000 < WARMUP_MS) {
                set_health(APP_MOTION_WARMUP, ESP_OK);
            } else {
                const bool motion = gpio_get_level(context.pin) != 0;
                taskENTER_CRITICAL(&state_lock);
                context.snapshot.motion = motion;
                context.snapshot.sequence++;
                context.snapshot.health = APP_MOTION_READY;
                context.snapshot.error = ESP_OK;
                context.sampled_at = now;
                if (motion) {
                    context.motion_at = now;
                    if (!context.previous_motion) {
                        context.snapshot.events++;
                    }
                }
                taskEXIT_CRITICAL(&state_lock);
                context.previous_motion = motion;
            }
        }
        vTaskDelay(pdMS_TO_TICKS(SAMPLE_MS));
    }
    taskENTER_CRITICAL(&state_lock);
    context.running = false;
    taskEXIT_CRITICAL(&state_lock);
    vTaskDelete(NULL);
}

app_motion_snapshot_t app_motion_read(void)
{
    taskENTER_CRITICAL(&state_lock);
    const int64_t now = esp_timer_get_time();
    app_motion_snapshot_t value = context.snapshot;
    value.age_ms = context.sampled_at ? (now - context.sampled_at) / 1000 : UINT32_MAX;
    value.motion_age_ms = context.motion_at ? (now - context.motion_at) / 1000 : UINT32_MAX;
    taskEXIT_CRITICAL(&state_lock);
    return value;
}

static esp_err_t rpc(const esp_iris_rpc_request_t *request, uint8_t *out, size_t capacity, size_t *size, void *unused)
{
    (void)unused;
    if (request->payload_size != 4 || memcmp(request->payload, "m1 ", 3) != 0) {
        return ESP_ERR_INVALID_ARG;
    }
    const char command = request->payload[3];
    if (command != '0' && command != '1' && command != '?') {
        return ESP_ERR_INVALID_ARG;
    }
    if (command != '?') {
        taskENTER_CRITICAL(&state_lock);
        context.requested = command == '1';
        context.lease_at = esp_timer_get_time();
        taskEXIT_CRITICAL(&state_lock);
    }
    const app_motion_snapshot_t s = app_motion_read();
    const int count = snprintf((char *)out, capacity,
                              "{\"schema\":1,\"source\":\"pir\",\"session\":%lu,\"sampleSeq\":%lu,\"sampleAgeMs\":%lu,"
                              "\"enabled\":%s,\"health\":%u,\"error\":%ld,\"motion\":%s,\"eventCount\":%lu,"
                              "\"motionAgeMs\":%lu,\"slot\":%d,\"ledsOff\":%s}",
                              (unsigned long)s.session, (unsigned long)s.sequence, (unsigned long)s.age_ms,
                              s.enabled ? "true" : "false", (unsigned)s.health, (long)s.error,
                              s.motion ? "true" : "false", (unsigned long)s.events,
                              (unsigned long)s.motion_age_ms, s.slot, s.leds_off ? "true" : "false");
    if (count < 0 || (size_t)count >= capacity) {
        return ESP_ERR_INVALID_SIZE;
    }
    *size = count;
    return ESP_OK;
}

esp_err_t app_motion_start(void)
{
    if (context.running) {
        return ESP_ERR_INVALID_STATE;
    }
    memset(&context, 0, sizeof(context));
    context.snapshot.session = esp_random();
    context.snapshot.slot = -1;
    context.running = true;
    esp_err_t ret = esp_iris_rpc_register(0x2401, 1, rpc, NULL);
    if (ret != ESP_OK) {
        context.running = false;
        return ret;
    }
    if (xTaskCreate(worker, "pir_motion", 4096, NULL, 3, NULL) != pdPASS) {
        (void)esp_iris_rpc_unregister(0x2401, 1);
        context.running = false;
        return ESP_ERR_NO_MEM;
    }
    return ESP_OK;
}

esp_err_t app_motion_stop(void)
{
    (void)esp_iris_rpc_unregister(0x2401, 1);
    taskENTER_CRITICAL(&state_lock);
    context.stopping = true;
    taskEXIT_CRITICAL(&state_lock);
    for (unsigned i = 0; i < 40; ++i) {
        taskENTER_CRITICAL(&state_lock);
        const bool running = context.running;
        taskEXIT_CRITICAL(&state_lock);
        if (!running) {
            return ESP_OK;
        }
        vTaskDelay(pdMS_TO_TICKS(100));
    }
    return ESP_ERR_TIMEOUT;
}
