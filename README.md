# 抬头见树 · Lookup

一棵陪伴你工作，提醒你抬头、歇口气的魔法小树。

小树可以在实体小屏与电脑桌面之间往返，接收灵感文件、长出果实，并通过枝叶和小鸟邀请你休息。有外接投影时，树冠可以延伸到第三块屏幕，播放昼夜与四季。

## 项目演示

https://github.com/user-attachments/assets/8cdf1962-e95e-4c0d-b2b3-3e763756e31b

## 项目展板

[![抬头见树项目展板，展示小树的成长、桌面互动与休息投影](docs/lookup-poster.png)](https://raw.githubusercontent.com/j-hydrazine/lookup/main/docs/lookup-poster.png)

## 源码说明

这是 2026-12-06 整理的源码快照，包含 Electron 桌面程序、素材和 ESP-Mosaico 小屏应用源码。它不是已签名的安装包；依赖、编译产物、个人存档和设备配置均不包含在仓库中。

## 快速开始：桌面预览

当前桌面版本面向 macOS 14.2 及以上；原生状态检测需要 Xcode Command Line Tools。建议使用 Node.js 22 LTS 或更高版本及 pnpm。

```sh
git clone https://github.com/j-hydrazine/lookup.git
cd lookup/tree-companion-demo
pnpm install --frozen-lockfile
node node_modules/electron/install.js
pnpm start
```

`electron/install.js` 用于确保 Electron 二进制已经安装（部分 pnpm 配置会跳过依赖安装脚本）。第一次运行需要编译本机状态检测工具；若尚未安装编译工具，可先执行 `xcode-select --install`。

安装完成后也可双击 `tree-companion-demo/run.command`。没有 `.data/hardware.json` 时自动进入小屏预览模式，不需要真实设备。

- 双击小屏植物，让它来到电脑桌面；双击桌面小树或点击回家按钮返回。
- 单击小树切换日常动作；先选择灵感文件夹，再拖入练习文件体验结果。
- **灵感收集会将拖入的文件移到所选文件夹**，首次体验请使用可移动的练习文件。
- `CANOPY` 展开树荫；三次点树后接上苹果互动，再进入沉浸休息。
- 双击 `体验四季投影.command` 可单独预览四季片段。
- 关闭控制面板只会隐藏窗口；从菜单栏小树菜单退出应用。

首次使用状态检测时，按界面提示开启相应权限。全套硬件和多屏体验需要额外配置；桌面预览不代表硬件已经连接。

## 目录

| 路径 | 内容 |
| --- | --- |
| `tree-companion-demo/desktop/` | Electron 主进程、存档、硬件桥接、文件收集 |
| `tree-companion-demo/renderer/` | 工作室、桌宠、小屏及投影界面 |
| `tree-companion-demo/shared/` | 共享状态、动画、树形数据 |
| `tree-companion-demo/assets/` | 树形原稿、运行素材和字体许可 |
| `tree-companion-demo/native/` | macOS 状态检测源码 |
| `tree-companion-demo/tests/` | 单元测试和独立 UI／硬件验证脚本 |
| `esp-mosaico-vibe/projects/tree_companion_demo/` | 配套小屏固件源码 |

保留桌面与固件的相对目录，是为了让树形导出和校验工具直接找到配套源码。仓库中的 `esp-mosaico-vibe/` **仅包含本项目应用**，不包含完整 SDK。

## 小屏硬件

请阅读 [硬件接入说明](docs/HARDWARE.md)，准备独立的 Mosaico 工作区和本机设备配置。不要将设备配置、网关状态、凭据或存档提交到 Git。

## 验证

在 `tree-companion-demo/` 下运行：

```sh
pnpm test
node --test tests/*.test.cjs tests/*.test.mjs
node tools/export-shape.mjs --check
```

这些单元测试和树形校验不需要真实设备。其他 UI 脚本可能需要 Electron、Chrome 或模拟器；名称包含 `hardware` 的脚本会操作所配置的设备，仅用于明确选择设备后的联调。

本次发布的验证范围见 [发布记录](docs/RELEASE.md)。详细交互规则见 [桌面说明](tree-companion-demo/README.md)。

## 素材与许可

树形素材来自项目提供的原稿。字体来源和第三方许可保留在 [字体说明](tree-companion-demo/assets/fonts/README.md) 及对应许可文件中。当前未为整个项目新增开源许可证；第三方内容仍适用其原有许可。
