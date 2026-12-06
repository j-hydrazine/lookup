# 四季体验素材

来源：用户提供的 `抬头见树-交互梳理/济客松冲冲冲 (3).zip`。

- `day.svg`：原包 `梦幻旋涡云海 1.svg`，原样复制。
- `night.svg`：原包 `香樟-大屏-1.svg`，去掉四条树干路径，保留原旋涡星空背景；去掉外组混合模式和背景的 0.8 透明度，便于独立昼夜过渡。
- 树干与折线叶片继续使用 `shared/canopy-art.generated.js` 的原稿几何。

原有树木展开不变。展开后保留原稿，苹果落完后在小屏 EXIT 左侧显示「沉浸休息」，点击才播放一次 30 秒体验，春夏秋冬各 7.5 秒，最后 2.2 秒淡出到黑屏。不会自动重播，也不关闭投影窗口。

`renderer/immersive-preview.html` 可单独体验；`tests/immersive-canopy.mjs` 检查画面、时间线和黑屏；`tests/immersive-projection.mjs` 检查外接投影的实际自动结束。
