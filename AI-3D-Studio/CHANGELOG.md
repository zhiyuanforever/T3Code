# AI-3D-Studio 变更日志 (CHANGELOG)

所有环境配置变化、软件版本变化、依赖变化、核心功能更新和问题修复均记录在此。

## [1.0.0] - 2026-12-23

### 正式交付
- **环境与工具链**：完成 Windows 11 + RTX 4060 环境探测与 `scripts/doctor.mjs`（修复中文用户路径 UTF-8 编码），本地便携部署 Blender 4.5.0 LTS（OPTIX + CUDA 加速），完成 409 个 npm workspaces 依赖无冲突安装。
- **五大核心包与着色器**：实现 `@ai3d/shared`、`@ai3d/animation-engine`、`@ai3d/three-components`、`@ai3d/video-components`、`@ai3d/utilities` 以及程序化地球/云层/大气/星云 GLSL 着色器。
- **端到端基准作品「星球实验室」**：
  - Blender `build_station.py` 程序化构建轨道空间站并输出 `.blend` / `.glb` / `.obj` 与 2 张 1080P Cycles OPTIX 渲染图（附加 `EDGE_SPLIT` 硬表面法线与完整翼展构图优化）。
  - Three.js 实时交互网页实测 RTX 4060 165 FPS，支持 GPU 能力检测、电影运镜/自由视角切换与高清 PNG 截图。
  - Remotion 渲染输出 `videos/planet-laboratory-1080p.mp4`（H.264 1920×1080 30FPS 10.00s，12.79 MB），并引入 `delayRender` 模型等待、径向星点精灵纹理与无硬边大气衰减。
- **七套模板与工作室应用**：完成 7 套可复用模板与 `create-project` CLI；完成 `apps/three-studio` 模型展示器、`apps/remotion-studio`、`apps/dashboard`（`127.0.0.1:4170` 本地中文控制面板与 22+ 项真实 API + 路径穿越 403 拦截）。
- **16 个批处理脚本**：完成 `01`~`16` 中文 `.bat` 一键脚本（严格 UTF-8 CRLF，支持 `--check` 非交互测试）。
- **AI 协作与中文文档**：完成 `AGENTS.md`、`GEMINI.md`、4 份 `.agents/rules/`、8 项 `.agents/skills/` 与 20 份完整中文文档。
- **全量自动化验收**：完成 28 项端到端测试套件 `tests/run-all.mjs` 全部通过（28/28）及多模态视觉审查，输出 `docs/最终验收报告.md`。

## [0.1.0] - 2026-12-23

### 环境初始化
- 初始化 `AI-3D-Studio` 根目录、断点恢复三件套与基础配置 JSON。
