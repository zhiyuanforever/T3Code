# Rule 02: 统一确定性动画时间系统规范

1. 任何同时面向 Three.js 实时预览和 Remotion 离线视频渲染的场景，必须接收纯数值属性 `timeSeconds: number`（在 Remotion 中严格等于 `frameToTime(frame, fps)`）。
2. 禁止在离线可渲染动画中使用 `Math.random()`、`Date.now()` 或依赖帧间增量累加的物理状态。
3. 随机粒子、星空、地形噪声必须基于 `SeededRandom(seed)` 或纯 GLSL 哈希函数。
4. 相机运动必须通过 `DeterministicCameraPath` 或 `evaluateScalarTrack` / `evaluateCatmullRom` 求解，并在 `useEffect` 与 `useFrame` 中即时同步，防止 Remotion 首帧延迟。
5. 含历史状态的物理模拟必须通过 `SimulationFrameCache` 预计算，确保任意帧随机跳转结果 100% 确定一致。
