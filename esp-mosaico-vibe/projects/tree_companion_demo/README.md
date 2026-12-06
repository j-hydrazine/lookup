# tree_companion_demo

抬头见树的 ESP-Mosaico 小屏应用，负责植物显示、触摸、日常动作、跨屏邀请、苹果互动，以及通过 Iris RPC 与 Electron 桌面程序交换状态。

完整环境准备见 [硬件接入](../../../docs/HARDWARE.md)，桌面体验见 [桌面说明](../../../tree-companion-demo/README.md)。本目录必须放入完整的 Mosaico 工作区后才能构建；仓库不包含 SDK、工具链、网关状态或设备身份。

- `main/`：应用入口。
- `components/app_game/`：植物状态与规则。
- `components/app_game_runtime/`：屏幕绘制、输入和协议桥接。
- `components/app_motion/`：运动及灯光。
- `components/app_presence/`：在场检测。
- `tests/`：原生逻辑验证源码。
- `tools/prepare-presence-deps.py`：生成项目本地兼容依赖。

保留现有 Vibe Mode 和分区协议。设备操作使用完整工作区的 `mosaico.py`，具体步骤遵循其设备操作文档。
