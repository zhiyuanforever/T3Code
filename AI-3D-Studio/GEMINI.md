# AI-3D-Studio Antigravity / Gemini 专属指导 (GEMINI.md)

> 本文件面向 Antigravity 与 Gemini 模型，补充多模态视觉审查、Rules 和 Skills 协作规范。

## 1. 会话启动检查顺序

1. 优先读取 `PROGRESS.md`、`TASKS.md` 与 `config/environment.json`，快速掌握当前硬件（RTX 4060 Laptop 8GB / Ryzen 9 7940HS）与项目状态。
2. 按需查阅 `.agents/rules/` 中的 4 份强制规则与 `.agents/skills/` 中的 8 项专业技能 `SKILL.md`。

## 2. 多模态视觉审查闭环（必须执行）

- 每次生成或调整 Blender 模型、Three.js 着色器、相机运镜或 Remotion 字幕排版后：
  1. 用 `scripts/blender-run.mjs` 或 `scripts/render-video.mjs --still <frame>` 输出 PNG 样张，或用 `ffmpeg` 从成品 MP4 抽取关键帧。
  2. 使用文件图像读取能力实际查看渲染图，逐项核查：主体构图是否裁切、金属/自发光材质是否过曝或死黑、星空/大气层是否存在锯齿或硬边、中文字幕是否清晰不重叠。
  3. 发现瑕疵立即微调代码并重新渲染确认，直至达到影院级呈现标准。

## 3. Windows 环境注意要点

- 默认 Shell 为 Windows PowerShell 5.1，禁止使用 bash 语法 `&&`/`||`，应使用 `;` 配合 `$LASTEXITCODE` 检查。
- 若系统环境存在未启动的本地代理变量导致 `npm` 访问 `registry.npmmirror.com` 报 `ECONNREFUSED`，请在当前命令中临时清空 `HTTP_PROXY`/`HTTPS_PROXY` 后执行。
- 所有 `.bat` 自动化测试请传入 `--check` 或设置 `AI3D_NONINTERACTIVE=1`，防止触发交互式 `pause`。

## 4. 可用项目级 Skills 目录

- `.agents/skills/three-scene-builder/SKILL.md`
- `.agents/skills/remotion-video-director/SKILL.md`
- `.agents/skills/blender-procedural-modeling/SKILL.md`
- `.agents/skills/glb-asset-pipeline/SKILL.md`
- `.agents/skills/deterministic-animation-system/SKILL.md`
- `.agents/skills/studio-project-scaffolder/SKILL.md`
- `.agents/skills/visual-qa-inspector/SKILL.md`
- `.agents/skills/studio-troubleshooting/SKILL.md`
