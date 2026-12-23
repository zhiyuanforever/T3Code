# Rule 01: 工作室目录与 Monorepo 架构规范

1. 本项目采用 npm workspaces 架构：`packages/*`、`apps/*`、`projects/*` 统一共享根目录 `node_modules`。
2. 公共能力必须沉淀到 `packages/`：
   - `@ai3d/shared`：视频预设、模板元数据与共享类型
   - `@ai3d/animation-engine`：确定性动画时间、缓动、伪随机、相机轨道与物理帧缓存
   - `@ai3d/three-components`：场景管理器、灯光、相机、粒子、后处理、GLB 加载器、GPU 检测器与着色器导出
   - `@ai3d/video-components`：中文字幕、片头标题、转场、柱状图表与时间码水印
   - `@ai3d/utilities`：数学工具、确定性星空生成与高清截图
3. 严禁在 `projects/` 子目录中重复安装 `three`/`react`/`remotion` 等重量级依赖。
4. 所有路径拼接必须使用 `node:path` 与 `scripts/lib/paths.mjs`，确保中文目录名与空格目录名完全兼容。
