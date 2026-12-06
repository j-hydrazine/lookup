#include <stdio.h>
#include <string.h>
#include <new>
#include "include/app_presence.h"
#include "presence_rotation.h"
#include "human_face_detect.hpp"
#include "mosaico_module_camera.h"
#include "esp_cache.h"
#include "esp_heap_caps.h"
#include "esp_iris.h"
#include "esp_random.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace {
constexpr uint32_t kLeaseMs = 8000, kSampleMs = 1000;
constexpr unsigned kWidth = 240, kHeight = 320;
// Singleton service; RPC only changes the mailbox. Worker owns capture/model memory.
struct Context {
    app_presence_snapshot_t snapshot{};
    bool requested = false, stopping = false, running = false;
    int64_t lease_at = 0, sampled_at = 0;
    mosaico_camera_handle_t camera = nullptr;
    HumanFaceDetect *model = nullptr;
    uint8_t *rgb = nullptr, *rotated = nullptr;
    unsigned preferred_turns = 0;
    uint32_t previous_hash = 0, repeated = 0;
    mosaico_camera_frame_t frame{};
    mosaico_camera_info_t info{};
} context;
portMUX_TYPE state_lock = portMUX_INITIALIZER_UNLOCKED;

void health(app_presence_health_t state, esp_err_t error = ESP_OK)
{
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.health = state;
    context.snapshot.error = error;
    context.snapshot.faces = 0;
    context.snapshot.score_permille = 0;
    taskEXIT_CRITICAL(&state_lock);
}

bool wanted()
{
    taskENTER_CRITICAL(&state_lock);
    const bool enabled = context.requested && !context.stopping &&
                         (esp_timer_get_time() - context.lease_at) / 1000 < kLeaseMs;
    context.snapshot.enabled = enabled;
    taskEXIT_CRITICAL(&state_lock);
    return enabled;
}

esp_err_t close_camera()
{
    if (context.camera) {
        // No frame is outstanding at this point; conversion/inference are synchronous.
        const esp_err_t ret = mosaico_camera_del(context.camera);
        if (ret != ESP_OK) {
            health(APP_PRESENCE_STOPPING, ret);
            return ret; // Retain owned resources and retry; never free a live DMA buffer.
        }
        context.camera = nullptr;
    }
    delete context.model;
    context.model = nullptr;
    heap_caps_free(context.rgb);
    context.rgb = nullptr;
    heap_caps_free(context.rotated);
    context.rotated = nullptr;
    return ESP_OK;
}

esp_err_t open_camera()
{
    health(APP_PRESENCE_STARTING);
    context.model = new (std::nothrow) HumanFaceDetect(
        static_cast<HumanFaceDetect::model_type_t>(CONFIG_DEFAULT_HUMAN_FACE_DETECT_MODEL), false);
    context.rgb = static_cast<uint8_t *>(heap_caps_malloc(kWidth * kHeight * 3, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT));
    context.rotated = static_cast<uint8_t *>(heap_caps_malloc(kWidth * kHeight * 3, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT));
    context.preferred_turns = 0;
    if (!context.model || !context.rgb || !context.rotated) {
        health(APP_PRESENCE_MODEL_ERROR, ESP_ERR_NO_MEM);
        return ESP_ERR_NO_MEM;
    }
    mosaico_camera_config_t config = MOSAICO_CAMERA_DEFAULT_CONFIG();
    config.buffer_count = 2;
    config.discovery_timeout_ms = 800;
    config.frame_timeout_ms = 1000;
    esp_err_t ret = mosaico_camera_new(&config, &context.camera);
    bool camera_found = false;
    if (ret == ESP_OK) {
        ret = mosaico_camera_open(context.camera);
    }
    if (ret == ESP_OK) {
        ret = mosaico_camera_get_info(context.camera, &context.info);
        camera_found = ret == ESP_OK;
        if (camera_found) {
            taskENTER_CRITICAL(&state_lock);
            context.snapshot.width = context.info.width;
            context.snapshot.height = context.info.height;
            taskEXIT_CRITICAL(&state_lock);
        }
    }
    if (ret == ESP_OK && context.info.pixel_format != V4L2_PIX_FMT_UYVY) {
        ret = ESP_ERR_NOT_SUPPORTED;
    }
    if (ret == ESP_OK) {
        ret = mosaico_camera_start_stream(context.camera);
    }
    if (ret != ESP_OK) {
        health(camera_found ? APP_PRESENCE_FRAME_ERROR : APP_PRESENCE_NO_CAMERA, ret);
    }
    context.previous_hash = context.repeated = 0;
    return ret;
}

uint8_t channel(int value) { return value < 0 ? 0 : value > 255 ? 255 : value; }

esp_err_t sample()
{
    // Drain queued frames before sampling, so a low inference rate cannot replay old buffers.
    esp_err_t ret = mosaico_camera_discard_frames(context.camera, 2);
    if (ret != ESP_OK) {
        return ret;
    }
    ret = mosaico_camera_get_frame(context.camera, &context.frame);
    if (ret != ESP_OK) {
        return ret;
    }
    const auto &frame = context.frame;
    const size_t stride = frame.bytes_per_line ? frame.bytes_per_line : frame.width * 2;
    if (!frame.data || frame.pixel_format != V4L2_PIX_FMT_UYVY || (frame.width & 1) ||
            stride < frame.width * 2 || frame.size < stride * frame.height) {
        ret = ESP_ERR_INVALID_SIZE;
    } else {
        ret = esp_cache_msync(const_cast<void *>(frame.data), frame.size,
                              ESP_CACHE_MSYNC_FLAG_DIR_M2C | ESP_CACHE_MSYNC_FLAG_INVALIDATE);
    }
    uint64_t sum = 0, squares = 0;
    uint32_t hash = 2166136261U;
    if (ret == ESP_OK) {
        // Nearest-neighbour UYVY -> BGR888, rotated CCW to match the board's portrait camera.
        // CPU conversion at 1 Hz avoids competing with the LCD for a PPA/DMA transaction.
        const auto *source = static_cast<const uint8_t *>(frame.data);
        for (unsigned y = 0; y < kHeight; ++y) {
            const unsigned sx = frame.width - 1 - y * frame.width / kHeight;
            for (unsigned x = 0; x < kWidth; ++x) {
                const unsigned sy = x * frame.height / kWidth;
                const uint8_t *pair = source + sy * stride + (sx / 2) * 4;
                const int luma = pair[(sx & 1) ? 3 : 1], u = pair[0] - 128, v = pair[2] - 128;
                const int c = luma - 16;
                uint8_t *out = context.rgb + (y * kWidth + x) * 3;
                out[0] = channel((298 * c + 516 * u + 128) >> 8);
                out[1] = channel((298 * c - 100 * u - 208 * v + 128) >> 8);
                out[2] = channel((298 * c + 409 * v + 128) >> 8);
                sum += luma;
                squares += luma * luma;
                hash = (hash ^ luma) * 16777619U;
            }
        }
    }
    const esp_err_t returned = mosaico_camera_return_frame(context.camera, &context.frame);
    if (returned != ESP_OK) {
        return returned;
    }
    if (ret != ESP_OK) {
        return ret;
    }
    const unsigned mean = sum / (kWidth * kHeight);
    const unsigned variance = squares / (kWidth * kHeight) - mean * mean;
    context.repeated = hash == context.previous_hash ? context.repeated + 1 : 0;
    context.previous_hash = hash;
    app_presence_health_t quality = mean < 25 || mean > 240 ? APP_PRESENCE_LOW_LIGHT :
                                    variance < 8 ? APP_PRESENCE_FLAT_FRAME :
                                    context.repeated >= 8 ? APP_PRESENCE_STALE_FRAME : APP_PRESENCE_READY;
    unsigned faces = 0, score = 0;
    const int64_t start = esp_timer_get_time();
    if (quality == APP_PRESENCE_READY) {
        // A folded CameraBoard can change orientation. Try the last successful
        // direction first, then the other quarter-turns on the SAME fresh frame.
        // These are alternatives, never extra temporal presence samples.
        for (unsigned attempt = 0; attempt < 4; ++attempt) {
            const unsigned turns = (context.preferred_turns + attempt) % 4;
            const uint16_t width = turns % 2 ? kHeight : kWidth;
            const uint16_t height = turns % 2 ? kWidth : kHeight;
            const uint8_t *pixels = context.rgb;
            if (turns) {
                presence_rotate_bgr(context.rgb, context.rotated, kWidth, kHeight, turns);
                pixels = context.rotated;
            }
            dl::image::img_t image = {.data = const_cast<uint8_t *>(pixels), .width = width, .height = height,
                                    .pix_type = dl::image::DL_IMAGE_PIX_TYPE_BGR888};
            for (const auto &face : context.model->run(image)) {
                const int cx = (face.box[0] + face.box[2]) / 2;
                const int cy = (face.box[1] + face.box[3]) / 2;
                if (face.score >= .5f && cx >= (int)width / 10 && cx <= (int)width * 9 / 10 &&
                        cy >= (int)height / 20 && cy <= (int)height * 19 / 20) {
                    ++faces;
                    const unsigned candidate = face.score * 1000;
                    score = candidate > score ? candidate : score;
                }
            }
            if (faces) {
                context.preferred_turns = turns;
                break;
            }
        }
    }
    taskENTER_CRITICAL(&state_lock);
    context.snapshot.sequence++;
    context.snapshot.width = frame.width;
    context.snapshot.height = frame.height;
    context.snapshot.rotation_deg = (90 + context.preferred_turns * 90) % 360;
    context.snapshot.faces = faces;
    context.snapshot.score_permille = score;
    context.snapshot.mean_luma = mean;
    context.snapshot.inference_ms = (esp_timer_get_time() - start) / 1000;
    context.snapshot.health = quality;
    context.snapshot.error = ESP_OK;
    context.sampled_at = esp_timer_get_time();
    taskEXIT_CRITICAL(&state_lock);
    return ESP_OK;
}

void worker(void *)
{
    bool opened = false;
    unsigned failures = 0;
    while (true) {
        const bool enabled = wanted();
        taskENTER_CRITICAL(&state_lock);
        const bool stopping = context.stopping;
        taskEXIT_CRITICAL(&state_lock);
        if (!enabled) {
            if (close_camera() == ESP_OK) {
                opened = false;
                health(APP_PRESENCE_OFF);
                if (stopping) {
                    break;
                }
            }
            vTaskDelay(pdMS_TO_TICKS(100));
            continue;
        }
        if (!opened) {
            if (close_camera() != ESP_OK || open_camera() != ESP_OK) {
                (void)close_camera();
                vTaskDelay(pdMS_TO_TICKS(2000));
                continue;
            }
            opened = true;
            failures = 0;
        }
        const int64_t before = esp_timer_get_time();
        const esp_err_t ret = sample();
        if (ret != ESP_OK) {
            health(APP_PRESENCE_FRAME_ERROR, ret);
            if (++failures >= 3) {
                opened = false;
            }
        } else {
            failures = 0;
        }
        const int64_t remaining = kSampleMs - (esp_timer_get_time() - before) / 1000;
        if (remaining > 0) {
            vTaskDelay(pdMS_TO_TICKS(remaining));
        }
    }
    taskENTER_CRITICAL(&state_lock);
    context.running = false;
    taskEXIT_CRITICAL(&state_lock);
    vTaskDelete(nullptr);
}

esp_err_t rpc(const esp_iris_rpc_request_t *request, uint8_t *out, size_t capacity, size_t *size, void *)
{
    // `p1 0` stops capture; `p1 1` renews an 8-second lease. `p1 ?` is read-only.
    if (request->payload_size != 4 || memcmp(request->payload, "p1 ", 3) != 0) {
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
    const app_presence_snapshot_t s = app_presence_read();
    const int count = snprintf(reinterpret_cast<char *>(out), capacity,
                               "{\"schema\":1,\"session\":%lu,\"frameSeq\":%lu,\"sampleAgeMs\":%lu,"
                               "\"enabled\":%s,\"health\":%u,\"error\":%ld,\"faces\":%u,\"score\":%u,"
                               "\"luma\":%u,\"width\":%u,\"height\":%u,\"inferenceMs\":%lu,\"rotationDeg\":%u}",
                               (unsigned long)s.session, (unsigned long)s.sequence, (unsigned long)s.age_ms,
                               s.enabled ? "true" : "false", (unsigned)s.health, (long)s.error, s.faces,
                               s.score_permille, s.mean_luma, s.width, s.height, (unsigned long)s.inference_ms, s.rotation_deg);
    if (count < 0 || (size_t)count >= capacity) {
        return ESP_ERR_INVALID_SIZE;
    }
    *size = count;
    return ESP_OK;
}
} // namespace

app_presence_snapshot_t app_presence_read(void)
{
    taskENTER_CRITICAL(&state_lock);
    app_presence_snapshot_t value = context.snapshot;
    value.age_ms = context.sampled_at ? (esp_timer_get_time() - context.sampled_at) / 1000 : UINT32_MAX;
    taskEXIT_CRITICAL(&state_lock);
    return value;
}

esp_err_t app_presence_start(void)
{
    if (context.running) {
        return ESP_ERR_INVALID_STATE;
    }
    context.snapshot.session = esp_random();
    context.stopping = false;
    context.running = true;
    esp_err_t ret = esp_iris_rpc_register(0x2401, 1, rpc, nullptr);
    if (ret != ESP_OK) {
        context.running = false;
        return ret;
    }
    // Inference uses its own task; 16 KiB covers the detector call chain, not large local buffers.
    if (xTaskCreate(worker, "presence", 16384, nullptr, 3, nullptr) != pdPASS) {
        (void)esp_iris_rpc_unregister(0x2401, 1);
        context.running = false;
        return ESP_ERR_NO_MEM;
    }
    return ESP_OK;
}

esp_err_t app_presence_stop(void)
{
    (void)esp_iris_rpc_unregister(0x2401, 1);
    taskENTER_CRITICAL(&state_lock);
    context.stopping = true;
    taskEXIT_CRITICAL(&state_lock);
    for (unsigned i = 0; i < 40; ++i) {
        taskENTER_CRITICAL(&state_lock);
        const bool active = context.running;
        taskEXIT_CRITICAL(&state_lock);
        if (!active) {
            return ESP_OK;
        }
        vTaskDelay(pdMS_TO_TICKS(100));
    }
    return ESP_ERR_TIMEOUT;
}
