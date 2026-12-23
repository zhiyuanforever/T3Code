# AI-3D-Studio AI 协作与开发规范 (AGENTS.md)

> 适用于 Codex CLI、Antigravity 及所有在本工作区协作的 AI 编程代理。

## 1. 工作区定位与核心原则

- **工作室根目录**：`C:\Users\练轩成\T3Code\AI-3D-Studio`（含中文路径，所有命令与脚本必须用双引号包裹路径并采用 UTF-8 编码）。
- **核心定位**：基于 **Three.js + Remotion + Blender + FFmpeg** 的长期可复用三维动画与视频创作工作室。
- **依赖复用铁律**：新建项目统一通过 `npm run create-project` 从 `templates/` 创建到 `projects/<name>`，直接复用根目录 `node_modules`，**禁止**在子项目下重复执行 `npm install`。
- **断点恢复铁律**：每次开展大型任务前后必须阅读并更新 `TASKS.md`、`PROGRESS.md`、`CHANGELOG.md`。

## 2. 必须遵守的四大技术契约

1. **统一确定性时间系统**：
   - 所有用于视频输出的三维场景与动效必须由 `time = frame / fps`（`@ai3d/animation-engine` 的 `frameToTime`）驱动。
   - 严禁在可渲染场景中使用不受控的 `Math.random()` 或依赖 `Date.now()` / `requestAnimationFrame` 累加误差；请统一使用 `SeededRandom`、`DeterministicCameraPath`、`SimulationFrameCache`。
2. **Blender 后台自动化管线**：
   - 统一通过 `node scripts/blender-run.mjs` 或 `scripts/lib/blender.mjs` 调用便携版 Blender 4.5.0（`tools/blender/`）。
   - 强制使用 `--background --factory-startup --python-exit-code 1`，并在输出中检查 Python Traceback。
   - 材质优先使用 `blender/materials/pbr_library.py` 标准 Principled BSDF 参数；导出 GLB 自动执行 Z-up → Y-up 转换。
3. **默认视频规格**：
   - 默认推荐 `standard-1080p`（1920×1080，30FPS，H.264，CRF 18，yuv420p），快速验证时选用 `quick-preview`（960×540，24FPS）。
   - 未经用户明确要求，不要默认直接渲染 4K 或 60FPS。
4. **本地安全边界**：
   - 控制面板与开发服务器必须仅监听 `127.0.0.1`，禁止监听 `0.0.0.0`。
   - 所有文件读取、清理与目录打开必须通过 `scripts/lib/paths.mjs` 的 `assertInsideStudio()` 白名单校验。
   - `clean-cache` 仅允许清理 `cache/` 与 `.vite` 临时缓存，绝不删除 `projects/`、`videos/`、`renders/`、`assets/`、`tools/blender/`。

## 3. 修改后验证与交付标准

- 类型与构建：`npm run typecheck`、`npm run lint`、`npm run build`。
- 端到端测试：`npm test`（运行 28 项全量自动化验收套件 `tests/run-all.mjs`）。
- 视觉验收：任何涉及 3D 画面、材质、相机、字幕的改动，必须实际渲染静图或视频抽帧并进行视觉检查。
- 仓库提交：遵守上级 `C:\Users\练轩成\T3Code\AGENTS.md` 规则，验证通过后只暂存改动文件、写中文提交说明并推送至 `origin main`。
