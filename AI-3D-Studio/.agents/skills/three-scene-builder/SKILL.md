---
name: three-scene-builder
description: 构建基于 @ai3d/three-components 的高性能 WebGL 2 / R3F 实时三维场景与交互界面
---

# Skill: Three.js 三维场景构建

## 适用场景
需要新建或扩展实时三维交互网页、自定义 GLSL 着色器、星空/地球/产品展示或 GPU 实时监控界面时使用。

## 标准步骤
1. 从 `@ai3d/three-components` 引入 `SceneManager`、`LightingSystem`、`CameraController`、`ParticleSystem`、`ModelLoader`、`PerformanceMonitor`。
2. 将核心三维内容抽离到独立的纯函数组件 `src/scene/<Name>Scene.tsx`，统一接收 `timeSeconds` 参数以便后续直接复用到 Remotion。
3. 金属/玻璃等 PBR 资产务必保持 `SceneManager` 的 `useProceduralEnv={true}`（离线 PMREM 环境反射，无需外网 HDRI）。
4. 粒子系统使用 `ParticleSystem` 自带的径向渐变精灵纹理与 `SeededRandom`，杜绝方形像素点与随机闪烁。
5. 接入 `onRendererDetected` 展示真实 GPU 加速类型，接入 `downloadCanvasScreenshot` 提供一键高清 PNG 截图。
6. 在退出/切换时确保所有自定义 `BufferGeometry`、`ShaderMaterial`、`Texture` 在 `useEffect` cleanup 中 `dispose()`。
