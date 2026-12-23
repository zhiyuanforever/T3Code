# 故障排查与常见问题 FAQ

### Q1：`npm install` 卡死或报 `ECONNREFUSED 127.0.0.1:7890`？
**原因**：系统环境变量残留未启动的本地代理（`HTTP_PROXY` / `HTTPS_PROXY`），而 npm 镜像源 `registry.npmmirror.com` 无需代理。
**解决**：在当前 PowerShell 窗口执行 `$env:HTTP_PROXY=$null; $env:HTTPS_PROXY=$null` 后重新运行 `npm install`。

### Q2：Blender 找不到或未安装怎么办？
运行 `npm run setup:blender`，脚本将自动下载官方 Blender 4.5.0 LTS 便携版解压至 `tools/blender/` 并验证版本，全程不修改系统注册表。

### Q3：Three.js 中加载 Blender 导出的金属模型看起来偏暗甚至发黑？
金属度高的 PBR 材质依赖环境反射贴图（IBL）。请确保：
- 网页端使用 `<SceneManager useProceduralEnv={true}>`（默认开启）。
- Remotion 端在 `<ThreeCanvas>` 内挂载 `createProceduralSpaceEnvironment(gl)`（详见 `PlanetLabVideo.tsx`）。

### Q4：Remotion 渲染出的视频第 0 帧没有空间站模型，后面帧才有？
`useGLTF` 是异步加载的。必须在视频组件中调用 `delayRender()` 创建句柄，并在 `<ModelLoader onLoaded={...} />` 回调里调用 `continueRender(handle)`（`PlanetLabVideo.tsx` 已实现完整范例）。

### Q5：控制面板打开后提示“请先执行 npm run build”？
`scripts/run-dashboard.mjs` 托管的是 `apps/dashboard/dist` 生产构建产物。请先运行 `npm run build`（或双击 `15-构建检查Build.bat`）再启动控制面板。

### Q6：浏览器中显示“软件渲染 (CPU 模拟)”而不是 RTX 4060？
请检查 Windows「设置 → 系统 → 显示 → 图形设置」，将 Chrome / Edge 的图形首选项设为「高性能 (NVIDIA GeForce RTX 4060 Laptop GPU)」，并确认浏览器已开启「硬件加速」。

### Q7：如何彻底排查渲染报错？
所有错误均按类别自动归档在 `logs/install/`、`logs/build/`、`logs/render/`、`logs/test/` 中，也可以直接在控制面板「磁盘缓存与日志」页点选查看最新日志。
