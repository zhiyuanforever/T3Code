# AI-3D-Studio（AI 三维创作工作室）

> 基于 **Three.js + Remotion + Blender + FFmpeg** 构建的长期可复用本地三维交互、程序化建模与高清视频创作环境。
> 专为 Windows 11 + NVIDIA RTX 4060（OptiX/CUDA + WebGL 2 ANGLE）以及 Antigravity / Codex AI 协作深度优化。

## 核心能力一览

- **全栈三维引擎融合**：
  - **Blender 4.5.0 LTS 便携版**（`tools/blender/`，零系统侵入）：Python `bpy` 后台程序化建模、Cycles OptiX/CUDA GPU 光追渲染、GLB/GLTF/OBJ/STL 标准化导出。
  - **Three.js 0.187 + React Three Fiber 9.8 + Drei 10.7 + Postprocessing**：离线 PMREM 环境反射、自定义 GLSL 地球/大气/星云着色器、实时 GPU 加速检测、FPS 监控与高清 PNG 截图。
  - **Remotion 4.0.551 + `@remotion/three` + FFmpeg 8.1**：8 套视频规格预设（默认 1080P 30FPS）、确定性逐帧 3D 视频渲染、中文字幕/动态片头/数据图表组件。
- **统一确定性动画时间系统 (`@ai3d/animation-engine`)**：核心公式 `time = frame / fps`，支持 Mulberry32 固定种子随机、Catmull-Rom 相机轨道与物理帧缓存，保证实时网页与离线视频逐帧一致。
- **七套独立可复用项目模板 (`templates/`)**：涵盖纯 Three.js、纯 Remotion、Three+Remotion、模型展示器、Blender 建模、Blender+Three 交互与全链路工作流，新建项目直接复用根目录 `node_modules`。
- **端到端基准作品「星球实验室」(`projects/Planet-Laboratory`)**：完整打通 Blender 轨道空间站建模 → GLB → Three.js 地球/大气/云层/城市灯光实时交互网页 → Remotion 10 秒 1080P MP4 成品视频。
- **本地中文控制面板 (`127.0.0.1:4170`)**：22 项真实后端驱动功能，涵盖硬件监测、一键建项、服务启停、视频与 Blender 渲染队列、在线视频播放、图片灯箱、磁盘统计与安全缓存清理。
- **16 个 Windows 一键批处理脚本**：支持资源管理器双击、终端传参与非交互自动化检测，全面兼容中文路径。
- **完整 AI 协作体系**：内置 `AGENTS.md`、`GEMINI.md`、4 份 `.agents/rules/` 规范与 8 项 `.agents/skills/` 专业技能。

## 5 秒快速上手

双击工作室根目录的任意 `.bat` 文件，或在终端运行：

```powershell
# 1. 启动本地中文控制面板（推荐入口）
npm run dashboard

# 2. 启动基准作品「星球实验室」实时交互网页
npm run dev -- --project Planet-Laboratory

# 3. 启动通用 GLB 模型展示器
npm run dev

# 4. 启动 Remotion 可视化视频工作台
npm run studio

# 5. 一键渲染 10 秒 1080P 视频
npm run render -- --composition PlanetLaboratory-1080p --preset standard-1080p

# 6. 运行 28 项全量自动化验收测试
npm test
```

## 文档导航

- 新手必读：[QUICK_START.md](./QUICK_START.md)
- 架构与规范：[docs/架构设计说明.md](./docs/架构设计说明.md) · [docs/确定性动画时间系统说明.md](./docs/确定性动画时间系统说明.md)
- 引擎指南：[docs/Three开发规范.md](./docs/Three开发规范.md) · [docs/Remotion视频制作指南.md](./docs/Remotion视频制作指南.md) · [docs/Blender自动化建模与渲染指南.md](./docs/Blender自动化建模与渲染指南.md)
- 模板与案例：[docs/七套项目模板使用指南.md](./docs/七套项目模板使用指南.md) · [docs/星球实验室端到端案例详解.md](./docs/星球实验室端到端案例详解.md)
- 控制面板与脚本：[docs/本地控制面板使用手册.md](./docs/本地控制面板使用手册.md) · [docs/批处理脚本与CLI命令参考.md](./docs/批处理脚本与CLI命令参考.md)
- 硬件与运维：[docs/environment-report.md](./docs/environment-report.md) · [docs/GPU渲染与性能优化指南.md](./docs/GPU渲染与性能优化指南.md) · [docs/磁盘管理与缓存清理说明.md](./docs/磁盘管理与缓存清理说明.md) · [docs/安全边界与路径白名单说明.md](./docs/安全边界与路径白名单说明.md)
- AI 协作与排障：[docs/AI协作规范与提示词指令集.md](./docs/AI协作规范与提示词指令集.md) · [docs/Antigravity与Codex协作指南.md](./docs/Antigravity与Codex协作指南.md) · [docs/故障排查与常见问题FAQ.md](./docs/故障排查与常见问题FAQ.md)
- 验收报告：[docs/最终验收报告.md](./docs/最终验收报告.md)
