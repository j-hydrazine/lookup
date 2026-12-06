# 香樟五阶段素材

用户提供的原稿保存在 `originals/`，不修改原稿内容：

| 阶段 | 成长等级 | 来源 |
| --- | --- | --- |
| 苗 | 0–2 | `抬头见树-交互梳理/2.zip` |
| 抽条 | 3–5 | `抬头见树-交互梳理/2.zip` |
| 幼树 | 6–8 | `抬头见树-交互梳理/2.zip` |
| 成树 | 9–11 | `抬头见树-交互梳理/香樟-成树.svg` |
| 开花 | 12 | `抬头见树-交互梳理/香樟-开花.svg` |

五个源文件均为透明底，不做抠图、重绘或颜色替换。桌面和工作室读取同目录下的英文名 SVG，只调整 viewBox，将树根对齐到 480×480 画板的 y=425，保留原稿的相对大小、透明空隙和花朵路径。成树和开花保留矢量路径，放大时仍清晰；其余阶段保留原稿内嵌图片。

PNG 是同一原稿的透明栅格输出，用于预览和生成原生小屏数据。小屏沿用现有三角形渲染器，使用 480px 网格、5 色调色板和透明阈值，合并相邻矩形后导出三角形；小屏边缘与桌面的抗锯齿略有差别。

在 `tree-companion-demo` 运行：

```sh
node tools/import-camphor.mjs
node tools/export-shape.mjs
node tools/export-foliage.mjs
node tools/export-shape.mjs --check
node tests/tree-art.mjs
```

导入需要本机 Chrome 和已安装的 Playwright。保留原来的 0–12 成长数据、互动和往返规则；每三个等级更换阶段，第 12 级开花。全屏/投影场景另使用 `canopy/final.svg` 中的用户原稿，详情见该目录说明。

`foliage/` 和 `shared/foliage.generated.js` 由 `export-foliage.mjs` 生成，保留原稿笔画作为独立动画图层；幼苗绿色茎的下段固定保留，不参与落叶。休息反馈不修改原始 SVG。
