# Antigravity 与 Codex 协同工作指南

本工作室同时原生兼容 **Antigravity（Gemini）** 与 **Codex CLI（已安装 `0.180.0`）**，通过统一的规范文件与断点恢复机制实现无缝接力。

## 1. 配置文件职责划分

| 文件 / 目录 | 适用代理 | 作用 |
| :--- | :--- | :--- |
| `AGENTS.md` | Codex / 所有代理 | 架构铁律、命令规范、确定性动画契约、安全边界与测试标准 |
| `GEMINI.md` | Antigravity / Gemini | 会话启动检查流、多模态图像视觉审查闭环、Windows PowerShell 注意事项 |
| `.agents/rules/*.md` | Antigravity Rules | 4 份细粒度工程硬规则（架构、时间系统、Blender 管线、验收安全） |
| `.agents/skills/*/SKILL.md` | Antigravity / Codex Skills | 8 项按需触发的专业工作流技能手册 |
| `TASKS.md` / `PROGRESS.md` / `CHANGELOG.md` | 所有代理 | 跨会话断点恢复三件套 |

## 2. 推荐协作分工模式

- **Antigravity 擅长**：端到端任务规划、多模态视觉审查（直接查看 Blender Cycles 与 Remotion 渲染图找出构图/光照/字幕瑕疵并迭代优化）、复杂跨模块串联与验收报告生成。
- **Codex CLI 擅长**：批量 TypeScript/Python 代码重构、快速生成模板与单元测试、自动化脚本修复与代码评审。
- **交接方法**：任一代理完成阶段工作后更新 `PROGRESS.md` 与 `CHANGELOG.md`，另一代理接手时读取三件套即可精确恢复上下文，绝不重复造轮子。
