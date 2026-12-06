"""Apply temporary metadata-only diagnostics after prepare-presence-deps.py.

Re-running prepare-presence-deps.py removes all changes made by this script.
No image bytes are logged. --quiet-scan isolates background EEPROM scanning.
"""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--quiet-scan', action='store_true')
parser.add_argument('--pulse-pwdn', action='store_true')
parser.add_argument('--sensor-reset', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1] / '.presence-components'
if args.quiet_scan:
    path = root / 'mosaico_module_mgr/mosaico_module_mgr.c'
    source = path.read_text()
    anchor = 'static bool slot_probe_allowed_locked(const slot_state_t *state)\n{\n'
    assert source.count(anchor) == 1
    source = source.replace(anchor, anchor + '''    /* Diagnostic: no background SCCB traffic while camera owns shared pins. */
    const slot_state_t *left = &s_manager.slots[MOSAICO_MODULE_MGR_SLOT_LEFT];
    if (left->info.owner_state == MOSAICO_MODULE_OWNER_CLAIMED &&
        (left->claim_flags & MOSAICO_MODULE_CLAIM_USE_SLOT_CONTROL_GPIO)) {
        return false;
    }
''')
    path.write_text(source)

path = root / 'mosaico_module_camera/mosaico_camera.c'
source = path.read_text()
if args.sensor_reset:
    anchor = '    struct v4l2_format format = {.type = V4L2_BUF_TYPE_VIDEO_CAPTURE};'
    assert source.count(anchor) == 1
    source = source.replace(anchor, '''    if (camera->sensor_id.pid == SC101IOT_PID) {
        esp_cam_sensor_format_t selected = {0};
        ESP_RETURN_ON_ERROR(camera_ioctl(camera->fd, VIDIOC_G_SENSOR_FMT, &selected, "get reset format"), TAG, "get format before reset failed");
        uint8_t reset = 0;
        ESP_RETURN_ON_ERROR(sensor_write_reg(camera->fd, 0xf0, 0x31), TAG, "reset page failed");
        ESP_RETURN_ON_ERROR(sensor_read_reg(camera->fd, 0x03, &reset), TAG, "read reset failed");
        ESP_RETURN_ON_ERROR(sensor_write_reg(camera->fd, 0x03, reset | 1), TAG, "sensor reset failed");
        vTaskDelay(pdMS_TO_TICKS(10));
        ESP_RETURN_ON_ERROR(camera_ioctl(camera->fd, VIDIOC_S_SENSOR_FMT, &selected, "restore reset format"), TAG, "restore format failed");
        ESP_LOGW(TAG, "CAM_DIAG sensor software reset and format restored");
    }
''' + anchor)
if args.pulse_pwdn:
    anchor = '    vTaskDelay(pdMS_TO_TICKS(CAMERA_PWDN_WAKE_DELAY_MS));\n'
    start = source.index('static esp_err_t initialize_video_device(')
    pos = source.index(anchor, start)
    source = source[:pos] + '''    ESP_RETURN_ON_ERROR(gpio_set_level(camera->hardware.pwdn_io, 1), TAG, "diagnostic sleep failed");
    vTaskDelay(pdMS_TO_TICKS(50));
    ESP_RETURN_ON_ERROR(gpio_set_level(camera->hardware.pwdn_io, 0), TAG, "diagnostic wake failed");
''' + source[pos:]
anchor = 'static esp_err_t apply_module_tuning(int fd)\n'
diagnostic = '''static void camera_signal_diagnostic(mosaico_camera_handle_t camera)
{
    if (camera->sensor_id.pid != 0xda4a) {
        return;
    }
    uint8_t page = 0, stream = 0, delay = 0;
    esp_err_t ret = sensor_read_reg(camera->fd, 0xf0, &page);
    if (ret == ESP_OK) ret = sensor_write_reg(camera->fd, 0xf0, 0x31);
    if (ret == ESP_OK) ret = sensor_read_reg(camera->fd, 0x00, &stream);
    if (ret == ESP_OK) ret = sensor_write_reg(camera->fd, 0xf0, 0x36);
    if (ret == ESP_OK) ret = sensor_read_reg(camera->fd, 0x40, &delay);
    const esp_err_t restored = sensor_write_reg(camera->fd, 0xf0, page);
    gpio_input_enable(camera->hardware.pwdn_io);
    ESP_LOGW(TAG, "CAM_DIAG pwdn_pad=%d reset_pad=%d", gpio_get_level(camera->hardware.pwdn_io), gpio_get_level(camera->hardware.reset_io));
    unsigned edges[3] = {0}, high[3] = {0};
    const gpio_num_t pins[3] = {camera->hardware.pclk_io, camera->hardware.vsync_io, camera->hardware.de_io};
    int previous[3] = {gpio_get_level(pins[0]), gpio_get_level(pins[1]), gpio_get_level(pins[2])};
    for (unsigned tick = 0; tick < 150; ++tick) {
        for (unsigned sample = 0; sample < 200; ++sample) {
            for (unsigned i = 0; i < 3; ++i) {
                const int level = gpio_get_level(pins[i]);
                edges[i] += level != previous[i];
                high[i] += level;
                previous[i] = level;
            }
        }
        vTaskDelay(pdMS_TO_TICKS(1));
    }
    ESP_LOGW(TAG, "CAM_DIAG regs=%d restore=%d stream=0x%02x delay=0x%02x PCLK=%u/%u VSYNC=%u/%u DE=%u/%u",
             ret, restored, stream, delay, edges[0], high[0], edges[1], high[1], edges[2], high[2]);
    gpio_dump_io_configuration(stdout, BIT64(17) | BIT64(55) | BIT64(19) | BIT64(48) | BIT64(53));
}

'''
assert source.count(anchor) == 1
source = source.replace(anchor, diagnostic + anchor)
anchor = '        ret = discard_stream_frames(camera, camera->info.buffer_count);'
assert source.count(anchor) == 1
source = source.replace(anchor, '        camera_signal_diagnostic(camera);\n' + anchor)
path.write_text(source)
print('Metadata diagnostics enabled; quiet scan:', args.quiet_scan, 'PWDN pulse:', args.pulse_pwdn, 'sensor reset:', args.sensor_reset)
