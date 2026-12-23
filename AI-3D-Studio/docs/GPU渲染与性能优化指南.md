# GPU 渲染与性能优化指南

> 本机实测配置：AMD Ryzen 9 7940HS（8 核 16 线程）+ NVIDIA GeForce RTX 4060 Laptop GPU（8GB VRAM）+ 32GB 内存。

## 1. Blender Cycles GPU 优化策略

- **首选后端**：OptiX（RTX 4060 硬件光追核心），`common_utils.py` 已设为第一优先级，开启 `Adaptive Sampling (0.02)` 与 `OpenImageDenoise`。
- **推荐采样数**：
  - 快速构图预览：`16 ~ 32` 采样（约 2~4 秒/张 1080P）
  - 标准交付静图：`48 ~ 64` 采样（约 7~10 秒/张 1080P）
  - 精细玻璃/暗部特写：`96 ~ 128` 采样
- **EEVEE Next 适用场景**：需要每秒数十帧的高速动画序列预览时，可传入 `--engine EEVEE`。

## 2. Three.js 实时渲染优化策略

- **GPU 加速验证**：打开实时网页后观察右上角「加速类型」，正常应显示 **独立显卡硬件渲染**（`ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU Direct3D11...)`）。若显示「软件渲染」，请检查 Windows 图形设置是否为浏览器指定高性能 GPU。
- **DPR 控制**：`SceneManager` 默认限制 `dpr={[1, 2]}`，兼顾高分屏清晰度与帧率稳定。
- **阴影与后处理**：阴影贴图默认 `2048×2048`；如在复杂多模型场景中帧率下降，可关闭 `<PostProcessing>` 辉光或将阴影贴图降至 `1024`。
- **防显存泄漏**：切换模型或销毁组件时始终通过 `ResourceManager.disposeAll()` 释放几何、材质与贴图。

## 3. Remotion 三维视频渲染加速

- **ANGLE 硬件 WebGL**：`scripts/render-video.mjs` 默认配置 `--gl angle` 并复用系统 Chrome，让每帧 WebGL 2 渲染由 RTX 4060 硬件加速完成。
- **合理并发数 (`--concurrency`)**：8GB 显存建议 `concurrency = 4`（默认值）。过高并发会导致多 Chromium 标签争抢显存反而变慢；本机实测 4 并发渲染 300 帧 1080P 仅需 43.8 秒。
- **先预览后精渲**：调试阶段先用 `--still 90` 渲染单帧或 `--preset quick-preview` 验证节奏，定稿后再用 `standard-1080p` 输出成品。
