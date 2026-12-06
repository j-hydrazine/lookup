"""Exercise the real motion worker with fake hardware and a deterministic clock."""
from pathlib import Path
import subprocess
import tempfile

PROJECT = Path(__file__).resolve().parents[1]
HEADERS = (
    "esp_err.h", "bsp/subboard.h", "driver/gpio.h", "esp_iris.h",
    "esp_random.h", "esp_timer.h", "freertos/FreeRTOS.h", "freertos/task.h",
    "mosaico_module_mgr.h", "led_strip.h", "soc/soc_caps.h",
)
HARNESS = r'''
#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
typedef int esp_err_t;
enum { ESP_OK, ESP_ERR_TIMEOUT, ESP_ERR_NOT_FOUND, ESP_ERR_INVALID_ARG,
       ESP_ERR_INVALID_STATE, ESP_ERR_INVALID_SIZE, ESP_ERR_NO_MEM };
typedef int gpio_num_t;
typedef int bsp_subboard_slot_t;
typedef int portMUX_TYPE;
#define portMUX_INITIALIZER_UNLOCKED 0
#define taskENTER_CRITICAL(x) ((void)(x))
#define taskEXIT_CRITICAL(x) ((void)(x))
#define pdMS_TO_TICKS(x) (x)
#define pdPASS 1
enum { GPIO_NUM_4=4, GPIO_NUM_15=15, GPIO_MODE_INPUT=1,
       GPIO_PULLUP_DISABLE=0, GPIO_PULLDOWN_ENABLE=1, GPIO_INTR_DISABLE=0,
       MOSAICO_BOARD_TYPE_INTERACT=0x16, MOSAICO_MODULE_MGR_SLOT_AUTO=-1,
       MOSAICO_MODULE_PRESENCE_PRESENT=1, MOSAICO_MODULE_DESCRIPTOR_VALID=1,
       LED_MODEL_WS2812=1, LED_STRIP_COLOR_COMPONENT_FMT_GRB=1,
       RMT_CLK_SRC_DEFAULT=0, SOC_RMT_MEM_WORDS_PER_CHANNEL=48 };
typedef struct { uint64_t pin_bit_mask; int mode, pull_up_en, pull_down_en, intr_type; } gpio_config_t;
typedef struct { int id, slot; } mosaico_module_lease_t;
typedef struct { int presence, descriptor_state; struct { int board_type; } eeprom; } mosaico_module_mgr_info_t;
typedef struct { int expected_type, slot, timeout_ms, flags; } mosaico_module_mgr_claim_config_t;
typedef void *led_strip_handle_t;
typedef struct { int strip_gpio_num, max_leds, led_model, color_component_format; } led_strip_config_t;
typedef struct { int clk_src, resolution_hz, mem_block_symbols; } led_strip_rmt_config_t;
typedef struct { size_t payload_size; const uint8_t *payload; } esp_iris_rpc_request_t;
static int mode, tick, reads, clears, deletes, releases, creates, fail_delete;
static int64_t clock_us;
static bool claimed, present=true;
static int esp_iris_rpc_register(int s, int m, void *fn, void *ctx) { return 0; }
static int esp_iris_rpc_unregister(int s, int m) { return 0; }
static uint32_t esp_random(void) { return 1; }
static int64_t esp_timer_get_time(void) { return clock_us; }
static int gpio_reset_pin(int pin) { return 0; }
static int gpio_config(const gpio_config_t *cfg) { return 0; }
static int gpio_get_level(int pin) { reads++; return 1; }
static int bsp_subboard_map_gpio(int slot, int pin) { return slot == 1 ? (pin == 4 ? 5 : 38) : pin; }
static int mosaico_module_mgr_init(void *cfg) { return 0; }
static int mosaico_module_mgr_claim(const mosaico_module_mgr_claim_config_t *cfg, mosaico_module_lease_t *lease) {
    assert(cfg->expected_type == 0x16); assert(!claimed);
    if (mode == 3) return ESP_ERR_NOT_FOUND;
    claimed=true; lease->id=1; lease->slot=1; return 0;
}
static int mosaico_module_mgr_release(const mosaico_module_lease_t *lease) {
    assert(claimed); claimed=false; releases++; return 0;
}
static int mosaico_module_mgr_get_info(int slot, mosaico_module_mgr_info_t *info) {
    *info=(mosaico_module_mgr_info_t){.presence=present, .descriptor_state=1, .eeprom={.board_type=0x16}};
    return 0;
}
static int led_strip_new_rmt_device(const led_strip_config_t *cfg, const led_strip_rmt_config_t *rmt, led_strip_handle_t *out) {
    assert(claimed); assert(cfg->strip_gpio_num==38 && cfg->max_leds==6);
    assert(rmt->mem_block_symbols==48); creates++; *out=(void *)1; return 0;
}
static int led_strip_clear(led_strip_handle_t strip) {
    clears++; return mode==2 ? ESP_ERR_INVALID_STATE : ESP_OK;
}
static int led_strip_del(led_strip_handle_t strip) {
    if (fail_delete) { fail_delete--; return ESP_ERR_INVALID_STATE; }
    deletes++; return 0;
}
static int xTaskCreate(void *fn, const char *name, int stack, void *arg, int priority, void *task) { return pdPASS; }
static void vTaskDelete(void *task) {}
static void vTaskDelay(int ms);
#include "app_motion.c"
static void vTaskDelay(int ms) {
    clock_us += ms * 1000;
    tick++;
    app_motion_snapshot_t s=app_motion_read();
    if (mode==0) {
        // Boot with sampling disabled must still clear LEDs and retain the slot.
        assert(!s.enabled && s.health==APP_MOTION_OFF && s.leds_off);
        assert(reads==0 && clears==1 && releases==0 && claimed);
        if(tick==3) context.stopping=true;
    } else if (mode==1) {
        if(tick==1) { context.requested=true; context.lease_at=clock_us; }
        if(tick>1 && tick<170) context.lease_at=clock_us;
        if(tick==100) { assert(s.health==APP_MOTION_WARMUP); assert(reads==0); }
        if(tick==169) { assert(s.health==APP_MOTION_READY && s.motion && reads>0); }
        if(tick==260) {
            assert(!s.enabled && s.health==APP_MOTION_OFF && s.slot==-1);
            assert(s.age_ms==UINT32_MAX && !s.motion && s.leds_off);
            assert(claimed && releases==0 && clears==1);
            context.stopping=true;
        }
    } else if(mode==2) {
        assert(s.health==APP_MOTION_ERROR && !s.leds_off && reads==0);
        // A failed cleanup keeps ownership until deletion can succeed.
        if(tick==1) assert(claimed && releases==0 && creates==1);
        if(tick==2) { assert(!claimed && releases==2 && creates==2); context.stopping=true; }
    } else if(mode==3) {
        assert(!s.enabled && s.health==APP_MOTION_OFF && !s.leds_off);
        assert(creates==0 && reads==0 && !claimed);
        context.stopping=true;
    } else if(mode==4) {
        if(tick==1) { assert(s.leds_off && claimed); present=false; }
        if(tick==2) { assert(!s.leds_off && !claimed && releases==1); present=true; }
        if(tick==3) { assert(s.leds_off && claimed && clears==2); context.stopping=true; }
    }
    assert(tick<300);
}
int main(void) {
    for(mode=0; mode<5; mode++) {
        tick=reads=clears=deletes=releases=creates=0;
        fail_delete=mode==2 ? 1 : 0;
        clock_us=1000000; claimed=false; present=true;
        assert(app_motion_start()==ESP_OK);
        worker(NULL);
        assert(!context.running && !claimed && !context.strip);
    }
    puts("PASS: boot off, opt-in sampling/lease expiry, cleanup retry, absent module, reconnect");
}
'''

with tempfile.TemporaryDirectory(prefix="mosaico-motion-leds-") as directory:
    temp = Path(directory)
    for name in HEADERS:
        header = temp / name
        header.parent.mkdir(parents=True, exist_ok=True)
        header.write_text("#pragma once\n")
    harness = temp / "test.c"
    harness.write_text(HARNESS)
    binary = temp / "test"
    subprocess.run([
        "cc", "-std=c11", "-Wall", "-Wextra", "-Werror", "-Wno-unused-parameter",
        "-I", str(temp), "-I", str(PROJECT / "components/app_motion"),
        "-I", str(PROJECT / "components/app_motion/include"), str(harness), "-o", str(binary),
    ], check=True)
    subprocess.run([str(binary)], check=True)
