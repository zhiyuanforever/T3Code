---
name: studio-project-scaffolder
description: 从七套标准模板快速创建新项目并复用根目录 node_modules 依赖
---

# Skill: 工作室项目脚手架与模板选择

## 适用场景
用户要求新建三维交互项目、科普视频项目、模型展示页或全链路作品时使用。

## 模板选型对照
- `three-basic` (01)：纯 Three.js 实时交互三维网页
- `remotion-basic` (02)：纯 Remotion 动态文字/字幕/图表视频
- `three-remotion` (03)：Three.js 3D 场景 + Remotion 离线视频
- `model-viewer` (04)：独立 GLB/GLTF 交互模型展示页
- `blender-basic` (05)：纯 Blender Python 参数化建模与光追渲染
- `three-interactive` (06)：Blender 建模导出 GLB + Three.js 交互网页
- `full-pipeline` (07)：Blender → GLB → Three.js → Remotion → FFmpeg 完整工作流

## 执行命令
```powershell
npm run create-project -- --name "<英文或中文目录名>" --display-name "<中文标题>" --template <模板ID>
```
创建后无需运行 `npm install`，直接复用根目录依赖即可开发、构建或渲染。
