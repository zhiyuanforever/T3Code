---
name: remotion-video-director
description: 编排与渲染 Remotion + Three.js 确定性视频，配置 8 套视频预设并执行 FFprobe 校验
---

# Skill: Remotion 视频编排与渲染导演

## 适用场景
需要将 Three.js 场景、数据图表、片头动画和中文字幕合成 MP4 视频，或切换不同纵横比预设时使用。

## 标准步骤
1. 在 `apps/remotion-studio/src/Root.tsx` 或项目 `src/remotion/Root.tsx` 中注册 `<Composition>`，尺寸与帧率优先引用 `@ai3d/shared` 的 `VIDEO_PRESETS`。
2. 嵌入三维场景时使用 `@remotion/three` 的 `<ThreeCanvas>`，内部同时挂载 `createProceduralSpaceEnvironment(gl)` 确保金属材质反射正确。
3. 若场景内加载 `.glb` 或异步纹理，必须使用 `delayRender()` / `continueRender()` 等待 `onLoaded` 触发后再捕获帧，避免首帧出现占位几何体。
4. 叠加 `@ai3d/video-components` 提供的 `AnimatedTitle`、`SubtitleOverlay`、`TransitionWrapper`、`WatermarkHUD`。
5. 先用 `node scripts/render-video.mjs --composition <ID> --still <frame>` 输出 2~3 张关键静图做视觉复核。
6. 确认构图与字幕无误后，执行完整渲染：`node scripts/render-video.mjs --composition <ID> --preset standard-1080p --gl angle --concurrency 4`。
7. 检查自动输出的 FFprobe 报告（`codec=h264`、分辨率、帧率、时长与文件大小）。
