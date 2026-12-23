# AI 协作规范与高质量提示词指令集

本工作室已深度配置 `AGENTS.md`、`GEMINI.md`、`.agents/rules/` 与 `.agents/skills/`。日常创作时，只需用清晰中文说明目标即可让 Antigravity 或 Codex 自动调度整套工具链。

## 常用高质量中文创作指令示例

### 1. 从零创建完整 3D 短片项目
> 请在 `AI-3D-Studio` 中基于 `full-pipeline` 模板新建项目「DeepSea-Sub」（中文名：深海探测器），先用 Blender `bpy` 建模钛合金载人深潜器并导出 GLB 与 2 张 Cycles OptiX 渲染图，再编写 Three.js 深海热液喷口与发光生物粒子场景，最后用 Remotion 渲染 10 秒 1080P 30FPS 中文解说视频，并抽帧做视觉审查。

### 2. 单独升级现有三维场景视觉效果
> 请打开 `projects/Planet-Laboratory/src/scene/PlanetLabScene.tsx` 和 `assets/shaders/earthAtmosphere.ts`，给地球增加极光环效果并微调晨昏线对比度，先用 `scripts/render-video.mjs --still 180` 出图给我看，确认满意后再重新渲染 1080P 视频。

### 3. Blender 参数化机械/产品建模
> 请基于 `templates/blender-basic` 创建项目「Mechanical-Watch」，用 Python `bpy` 精确建模齿轮组与蓝宝石表壳，配置金属拉丝 PBR 材质并用 RTX 4060 OptiX 输出 3 张不同角度的 1080P 影棚渲染图和 GLB 模型，在 `apps/three-studio` 模型展示器中验证加载。

### 4. 快速输出多平台视频版本
> 请为「星球实验室」分别使用 `standard-1080p`（横屏 16:9）、`vertical-9x16`（竖屏短视频）与 `square-1x1`（方形）三套预设输出视频到 `videos/`，并用 `ffprobe` 输出规格对照表。

### 5. 断点续作指令
> 请先读取 `AI-3D-Studio/PROGRESS.md`、`TASKS.md` 和 `CHANGELOG.md`，核对当前进度和剩余任务，然后继续推进下一步并完成后运行 `npm test` 验收。
