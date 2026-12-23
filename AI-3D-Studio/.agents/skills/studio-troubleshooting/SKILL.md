---
name: studio-troubleshooting
description: 快速诊断和修复 Windows 中文路径、npm 代理、GPU WebGL/OptiX、Remotion 打包与 Blender 渲染故障
---

# Skill: AI-3D-Studio 常见故障定位与修复

## 高频问题速查
1. **npm install 报 `ECONNREFUSED 127.0.0.1:7890`**：
   - 系统环境残留未开启的本地代理变量；清空 `HTTP_PROXY`/`HTTPS_PROXY` 后直连 `registry.npmmirror.com`。
2. **Three.js 金属模型发黑**：
   - 场景缺少 `scene.environment` 环境贴图；在 `SceneManager` 中开启 `useProceduralEnv` 或在 Remotion `<ThreeCanvas>` 中挂载 `createProceduralSpaceEnvironment(gl)`。
3. **Remotion 渲染首帧缺失 GLB 模型**：
   - 未等待 `useGLTF` 异步加载完成；使用 `delayRender()` / `continueRender()` 绑定 `ModelLoader` 的 `onLoaded` 回调。
4. **Remotion 渲染速度慢或黑屏**：
   - 确认 `scripts/render-video.mjs` 使用 `--gl angle` 并复用系统 Chrome；若无硬件 GPU 环境，可临时回退 `--gl swiftshader`。
5. **Blender 报 Python Traceback 或 GPU 未启用**：
   - 查看 `logs/render/` 最新日志，运行 `npm run doctor` 重新检测 OptiX/CUDA 设备；驱动过旧时自动回退至 CPU。
6. **PowerShell 路径中文乱码**：
   - `.bat` 开头加 `chcp 65001 >nul`，PowerShell 脚本设置 `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`。
