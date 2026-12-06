"""Prepare project-local BSP copies; upstream/cache/managed_components stay untouched."""
from pathlib import Path
import shutil

project = Path(__file__).resolve().parents[1]
source = project.parents[1] / "submodule/esp-mosaico-bsp/components"
dest = project / ".presence-components"
for name in ("esp-mosaico-bsp", "mosaico_module_mgr", "mosaico_module_camera"):
    shutil.copytree(source / name, dest / name, dirs_exist_ok=True)

bsp = dest / "esp-mosaico-bsp"
p = bsp / "idf_component.yml"
s = p.read_text()
assert 'version: "~1.6"' in s
p.write_text(s.replace('version: "~1.6"', 'version: "^2.0.0-beta1"'))

# Only power/revision/subboard are used. Audio/display/sensors stay owned by the
# already-running Engine Board Manager; do not compile a second codec adapter.
p = bsp / "CMakeLists.txt"
s = p.read_text()
for name in ("audio", "nand_flash", "sensors", "battery"):
    s = s.replace(f'    "onboard/{name}.c"\n', '')
p.write_text(s)

# The game Board Manager already owns I2C0. Borrow that handle, never create a
# second controller instance. The BSP remains the owner of a newly needed I2C1.
p = bsp / "onboard/esp_mosaico.c"
s = p.read_text()
old = '    ESP_RETURN_ON_ERROR(detect_board_variant(), TAG, "detect board variant failed");\n    const gpio_num_t sda'
new = '''    if (i2c_master_get_bus_handle(BSP_I2C_PORT, &s_i2c_bus) == ESP_OK && s_i2c_bus) {
        return ESP_OK;
    }
    ESP_RETURN_ON_ERROR(detect_board_variant(), TAG, "detect board variant failed");
    const gpio_num_t sda'''
assert old in s
p.write_text(s.replace(old, new))

p = bsp / "onboard/subboard.c"
s = p.read_text()
old = '    const i2c_master_bus_config_t config = {\n        .i2c_port = BSP_SUBBOARD_I2C_PORT_V1_2,'
new = '''    if (i2c_master_get_bus_handle(BSP_SUBBOARD_I2C_PORT_V1_2, &s_i2c_bus) == ESP_OK && s_i2c_bus) {
        return ESP_OK;
    }
    const i2c_master_bus_config_t config = {
        .i2c_port = BSP_SUBBOARD_I2C_PORT_V1_2,'''
assert old in s
p.write_text(s.replace(old, new))
print("Prepared camera/BSP compatibility copies in", dest)

# Mosaico owns PWDN: awake must be established BEFORE sensor register setup.
# The generic SC101IOT driver otherwise asserts high during detection. Match
# Espressif esp-vision's Mosaico camera lifecycle and leave the pin board-owned.
camera = dest / "mosaico_module_camera"
p = camera / "mosaico_camera.c"
s = p.read_text()
anchor = "static esp_err_t initialize_video_device(mosaico_camera_handle_t camera)\n{\n"
addition = """    const gpio_config_t pwdn = {
        .pin_bit_mask = 1ULL << camera->hardware.pwdn_io,
        .mode = GPIO_MODE_OUTPUT,
    };
    ESP_RETURN_ON_ERROR(gpio_set_level(camera->hardware.pwdn_io, 0), TAG, "preset camera PWDN failed");
    ESP_RETURN_ON_ERROR(gpio_config(&pwdn), TAG, "configure camera PWDN failed");
    ESP_RETURN_ON_ERROR(gpio_sleep_sel_dis(camera->hardware.pwdn_io), TAG, "disable PWDN sleep override failed");
    vTaskDelay(pdMS_TO_TICKS(CAMERA_PWDN_WAKE_DELAY_MS));
"""
assert s.count(anchor) == 1
s = s.replace(anchor, anchor + addition)
old = ".pwdn_pin = camera->hardware.pwdn_io,"
assert s.count(old) == 1
s = s.replace(old, ".pwdn_pin = GPIO_NUM_NC, /* Board owns PWDN, including sensor detection. */")
p.write_text(s)
