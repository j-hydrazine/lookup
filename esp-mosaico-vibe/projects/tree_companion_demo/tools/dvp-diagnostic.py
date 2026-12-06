"""Temporarily add bounded metadata-only DVP logs; use --remove to restore."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("sdk", type=Path)
parser.add_argument("--remove", action="store_true")
args = parser.parse_args()
path = args.sdk / "components/esp_driver_cam/dvp/src/esp_cam_ctlr_dvp_cam.c"
anchor = "    size_t dma_recv_size = esp_cam_ctlr_dvp_dma_get_recv_size(&ctlr->dma);\n"
legacy = """    // TREE_DVP_DIAGNOSTIC: counts only, never image data.
    static unsigned tree_dvp_frames;
    if (++tree_dvp_frames <= 3 || tree_dvp_frames % 32 == 0) {
        ESP_EARLY_LOGW(TAG, "TREE_DVP frame=%u bytes=%u expected=%u backup=%u",
                      tree_dvp_frames, (unsigned)dma_recv_size,
                      (unsigned)ctlr->fb_size_in_bytes,
                      (unsigned)(ctlr->cur_buf == ctlr->backup_buffer));
    }
"""
addition = """    ++s_tree_dvp_frames;
    s_tree_dvp_bytes = dma_recv_size;
"""
global_anchor = 'static const char *TAG = "dvp_cam";\n'
globals_text = 'static volatile unsigned s_tree_dvp_frames, s_tree_dvp_bytes;\n'
stop_anchor = 'static esp_err_t esp_cam_ctlr_dvp_cam_disable(esp_cam_ctlr_handle_t handle)\n{\n'
stop_text = '    ESP_LOGW(TAG, "TREE_DVP frames=%u last_bytes=%u", s_tree_dvp_frames, s_tree_dvp_bytes);\n'
source = path.read_text().replace(legacy, "")
assert source.count(anchor) == 1
if args.remove:
    source = source.replace(addition, "").replace(globals_text, "").replace(stop_text, "")
elif addition not in source:
    source = source.replace(anchor, anchor + addition)
    assert source.count(global_anchor) == source.count(stop_anchor) == 1
    source = source.replace(global_anchor, global_anchor + globals_text)
    source = source.replace(stop_anchor, stop_anchor + stop_text)
path.write_text(source)
print("DVP diagnostic", "removed" if args.remove else "enabled")
