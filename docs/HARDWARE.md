# 小屏硬件接入

桌面预览不需要硬件。本仓库仅收录 `tree_companion_demo` 应用，不收录整套 SDK、工具链或设备身份。

## 开发环境

使用独立的 [ESP-Mosaico 工作区](https://github.com/esp-mosaico/esp-mosaico-vibe)，按其环境配置和设备操作文档准备依赖。本次源码配套版本：

- 工作区：`1fbf0f704e8a30d2acdc7d4416d5895cfc96dd45`
- `esp-mosaico-utils`：`f58f4f9e5363f908b17a8e1ea8fdf4dd77561ef1`
- `esp-mosaico-bsp`：`5f88b91e1be055d1d3674364123b2779a1758377`
- ESP-IDF：`7b9cc1ac79f865983f59bb8ff3ff43eb74ff1dbe`
- 芯片：`esp32s31`；Python 3.10+；Raylib Lite Registry 运行时版本见应用依赖清单。

将本仓库 `esp-mosaico-vibe/projects/tree_companion_demo/` 复制到完整工作区的 `projects/tree_companion_demo/`。这应在新环境中进行，不要覆盖正在运行或开发中的工程。

在完整工作区内执行应用的 `tools/prepare-presence-deps.py`，生成 `.presence-components/` 中的本地兼容依赖。该脚本依赖上述 BSP 源码，生成目录不纳入版本控制。随后按工作区的游戏开发说明准备 Engine、模拟器和构建环境：

```sh
python projects/tree_companion_demo/tools/prepare-presence-deps.py
python mosaico.py game prepare
python mosaico.py game sim --project projects/tree_companion_demo
python mosaico.py game build --project projects/tree_companion_demo
```

设备安装、更新和身份核实须遵循完整工作区的设备操作文档，通过 `mosaico.py` 完成，保留 Vibe Mode、凭据和不可变分区。发布整理过程没有执行刷机、重启设备或接管网关。

## 桌面连接配置

在桌面程序下创建被 Git 忽略的 `.data/hardware.json`，填入**本机实际路径与核实后的设备 ID**：

```json
{
  "workspace": "/absolute/path/to/esp-mosaico-vibe",
  "project": "/absolute/path/to/esp-mosaico-vibe/projects/tree_companion_demo",
  "deviceId": "YOUR_VERIFIED_DEVICE_ID"
}
```

桌面桥接使用该工作区的 `.venv/bin/python` 和 `mosaico.py iris rpc`。不要复制另一台机器的设备身份或运行配置。不提供该文件时，桌面保持预览模式。

投影使用 macOS 扩展显示器；在控制面板选择目标屏幕后进入黑底待机。设备断开或显示器配置改变时，应检查实际输出，不将预览状态作为实机验收。
