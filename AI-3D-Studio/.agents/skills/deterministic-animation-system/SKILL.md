---
name: deterministic-animation-system
description: 设计与实现基于 time = frame / fps 的可复现动画曲线、样条运镜与物理帧缓存
---

# Skill: 统一确定性动画时间系统

## 适用场景
需要编写镜头运镜轨迹、轨道力学运动、程序化粒子动画或保证实时预览与离线视频逐帧一致时使用。

## 标准步骤
1. 使用 `@ai3d/animation-engine` 提供的 `frameToTime(frame, fps)` 作为唯一时间输入源。
2. 标量参数（FOV、距焦、透明度、光照角）使用 `evaluateScalarTrack()` 配合 `Easing` 缓动曲线。
3. 三维空间相机位置与焦点路径使用 `DeterministicCameraPath` 或 `evaluateCatmullRom()`；若镜头跟踪移动主体，推荐在主体局部轨道坐标系下对偏移量插值，确保主体始终处于黄金构图内。
4. 任何伪随机元素使用 `new SeededRandom(seed)` 固定种子。
5. 含递推历史状态的模拟（如布料、引力 N 体、流体粒子）使用 `SimulationFrameCache` 预计算帧序列，支持任意帧跳转与断点续渲染。
