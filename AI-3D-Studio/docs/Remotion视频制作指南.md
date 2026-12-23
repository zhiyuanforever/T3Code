# Remotion 视频制作与渲染指南

## 1. 8 套内置视频规格预设 (`config/video-presets.json`)

| 预设 ID | 名称 | 分辨率 | 帧率 | CRF | 推荐场景 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `quick-preview` | 快速预览 | 960×540 | 24 FPS | 23 | 构图、运镜与字幕节奏验证 |
| `standard-1080p` | **标准视频 (默认推荐)** | 1920×1080 | 30 FPS | 18 | 日常成品交付，画质与速度最佳平衡 |
| `cinema-24fps` | 电影视频 | 1920×1080 | 24 FPS | 17 | 电影质感短片 |
| `high-fps-60` | 高帧率视频 | 1920×1080 | 60 FPS | 18 | 仅明确需要高流畅度时选用 |
| `qhd-2k` | 2K 视频 | 2560×1440 | 30 FPS | 17 | 高清大屏演示 |
| `uhd-4k` | 4K 视频 | 3840×2160 | 30 FPS | 16 | 超高清母版（仅明确需要时选用） |
| `vertical-9x16` | 竖屏视频 (9:16) | 1080×1920 | 30 FPS | 18 | 抖音/小红书/视频号短视频 |
| `square-1x1` | 方形视频 (1:1) | 1080×1080 | 30 FPS | 18 | 社交媒体方形卡片 |

## 2. 统一渲染命令 (`scripts/render-video.mjs`)

```powershell
# 渲染完整 10 秒 1080P 成品视频
node scripts/render-video.mjs --composition PlanetLaboratory-1080p --preset standard-1080p

# 快速单帧静图审查（第 90 帧）
node scripts/render-video.mjs --composition PlanetLaboratory-1080p --still 90 --output previews/check_090.png

# 仅渲染指定帧范围（如第 0~59 帧）
node scripts/render-video.mjs --composition PlanetLaboratory-1080p --frames 0-59

# 切换竖屏 9:16 预设输出
node scripts/render-video.mjs --composition PlanetLaboratory-Vertical --preset vertical-9x16
```

## 3. Three.js + Remotion 关键工程实践

1. **本地硬件加速**：渲染脚本自动复用本机 Chrome 并默认传入 `--gl angle`，在 RTX 4060 上渲染 300 帧 1080P 复杂三维场景仅需约 44 秒。
2. **异步 GLB 等待机制**：在 `<ThreeCanvas>` 中加载 `.glb` 模型时，务必使用 `delayRender()` / `continueRender()` 等待 `ModelLoader` 的 `onLoaded` 回调完成后再捕获首帧。
3. **离线环境贴图**：Remotion 中的 `<ThreeCanvas>` 需额外挂载 `createProceduralSpaceEnvironment(gl)`，确保金属 PBR 表面反射光泽与实时网页完全一致。
4. **中文无乱码字幕**：统一使用 `@ai3d/video-components` 的 `SubtitleOverlay` 与 `AnimatedTitle`（内置微软雅黑/思源黑体回退栈）。
5. **FFprobe 自动校验**：每次视频渲染完成后，`render-video.mjs` 自动调用 `ffprobe` 输出编码、宽高、帧率、像素格式、时长与文件大小并归档日志至 `logs/render/`。
