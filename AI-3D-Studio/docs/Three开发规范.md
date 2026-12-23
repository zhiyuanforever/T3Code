# Three.js 三维开发规范

## 1. 统一使用 `@ai3d/three-components`

- **场景入口**：使用 `<SceneManager>`，内置 WebGL 2.0 高性能上下文、`ACESFilmicToneMapping` 色调映射、阴影贴图以及离线 PMREM 反射环境（`createProceduralSpaceEnvironment`），不依赖外网 HDRI CDN。
- **灯光系统**：使用 `<LightingSystem preset="space|studio|dramatic|daylight" />`，统一配置主光、半球光与轮廓补光。
- **相机控制**：交互预览用 `<CameraController cinematic={false} />`（封装 `OrbitControls`），电影运镜用 `cinematic={true}` 配合 `DeterministicCameraPath` 或自定义轨道求解器。
- **模型加载**：使用 `<ModelLoader url="..." normalizeSize={...} />`，内置自动克隆、阴影开启、材质覆写、动画播放与组件卸载时的 `ResourceManager.disposeAll()` 显存释放。

## 2. 自定义 GLSL 着色器规范

- 公共着色器统一放置于 `assets/shaders/` 并通过 `packages/three-components/src/shaders.ts` 导出。
- 大气层、星云等壳层特效使用 `THREE.BackSide` + `THREE.AdditiveBlending` + `depthWrite: false`，且外缘必须做平滑衰减避免球壳硬边。
- 粒子系统使用径向渐变精灵贴图（`ParticleSystem` 已内置），杜绝无贴图的方形像素点。

## 3. GPU 能力检测与性能监控

- 必须通过 `detectRendererCapability(gl)` 实时上报 WebGL 2 / WebGPU 支持情况，并将渲染器准确分类为：
  - 独立显卡硬件渲染（如 NVIDIA RTX 4060）
  - 集成显卡硬件渲染（如 Radeon 780M / Intel UHD）
  - 软件渲染（SwiftShader / llvmpipe / WARP）
  - 无法确定
- 实时场景建议挂载 `<PerformanceMonitor onSample={...} />` 监控 FPS、DrawCalls、三角面与显存对象计数。

## 4. 内存与资源释放原则

所有手动创建的 `BufferGeometry`、`Material`、`ShaderMaterial`、`Texture`、`WebGLRenderTarget` 必须在 React `useEffect` 清理函数或 `ResourceManager` 中显式调用 `.dispose()`，防止长时间创作或场景切换导致 WebGL 上下文丢失。
