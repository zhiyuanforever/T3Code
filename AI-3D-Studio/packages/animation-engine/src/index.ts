/**
 * AI-3D-Studio 统一确定性动画时间系统
 * 核心公式：time = frame / fps
 * 保证实时预览与离线渲染逐帧一致、支持任意帧跳转、支持分段渲染与无缝循环。
 */

export type Vec3Tuple = [number, number, number];

export function frameToTime(frame: number, fps: number): number {
  if (fps <= 0) return 0;
  return frame / fps;
}

export function timeToFrame(timeSeconds: number, fps: number): number {
  return Math.round(timeSeconds * fps);
}

export function normalizedProgress(frame: number, durationInFrames: number): number {
  if (durationInFrames <= 1) return 0;
  return Math.min(1, Math.max(0, frame / (durationInFrames - 1)));
}

export function loopTime(timeSeconds: number, loopDurationSeconds: number): number {
  if (loopDurationSeconds <= 0) return 0;
  const mod = timeSeconds % loopDurationSeconds;
  return mod < 0 ? mod + loopDurationSeconds : mod;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * 确定性缓动函数集合
 */
export const Easing = {
  linear: (t: number) => clamp01(t),
  easeInOutSine: (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2,
  easeInCubic: (t: number) => {
    const x = clamp01(t);
    return x * x * x;
  },
  easeOutCubic: (t: number) => 1 - Math.pow(1 - clamp01(t), 3),
  easeInOutCubic: (t: number) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  easeOutQuart: (t: number) => 1 - Math.pow(1 - clamp01(t), 4),
  smootherStep: (t: number) => {
    const x = clamp01(t);
    return x * x * x * (x * (x * 6 - 15) + 10);
  },
  /** 无缝循环正弦波形 [0, 1] -> [0, 1] */
  seamlessWave: (t: number) => 0.5 - 0.5 * Math.cos(t * Math.PI * 2),
};

export type EasingName = keyof typeof Easing;

/**
 * Mulberry32 确定性伪随机数生成器（替代不受控的 Math.random()）
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number = 42) {
    this.state = (seed >>> 0) || 1;
  }

  /** 返回 [0, 1) 之间的确定性浮点数 */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(minInclusive: number, maxInclusive: number): number {
    return Math.floor(this.range(minInclusive, maxInclusive + 1));
  }

  vec3OnSphere(radius: number): Vec3Tuple {
    const u = this.next();
    const v = this.next();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const sinPhi = Math.sin(phi);
    return [
      radius * sinPhi * Math.cos(theta),
      radius * Math.cos(phi),
      radius * sinPhi * Math.sin(theta),
    ];
  }

  vec3InShell(minRadius: number, maxRadius: number): Vec3Tuple {
    const r = this.range(minRadius, maxRadius);
    return this.vec3OnSphere(r);
  }
}

export interface ScalarKeyframe {
  time: number;
  value: number;
  easing?: EasingName;
}

export interface Vec3Keyframe {
  time: number;
  value: Vec3Tuple;
  easing?: EasingName;
}

export function evaluateScalarTrack(keyframes: ScalarKeyframe[], timeSeconds: number): number {
  if (keyframes.length === 0) return 0;
  if (timeSeconds <= keyframes[0].time) return keyframes[0].value;
  const last = keyframes[keyframes.length - 1];
  if (timeSeconds >= last.time) return last.value;

  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    if (timeSeconds >= k0.time && timeSeconds <= k1.time) {
      const span = k1.time - k0.time;
      const rawT = span > 0 ? (timeSeconds - k0.time) / span : 0;
      const easeFn = Easing[k1.easing ?? 'easeInOutCubic'];
      return lerp(k0.value, k1.value, easeFn(rawT));
    }
  }
  return last.value;
}

export function evaluateVec3Track(keyframes: Vec3Keyframe[], timeSeconds: number): Vec3Tuple {
  if (keyframes.length === 0) return [0, 0, 0];
  if (timeSeconds <= keyframes[0].time) return [...keyframes[0].value];
  const last = keyframes[keyframes.length - 1];
  if (timeSeconds >= last.time) return [...last.value];

  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const k0 = keyframes[i];
    const k1 = keyframes[i + 1];
    if (timeSeconds >= k0.time && timeSeconds <= k1.time) {
      const span = k1.time - k0.time;
      const rawT = span > 0 ? (timeSeconds - k0.time) / span : 0;
      const easeFn = Easing[k1.easing ?? 'easeInOutCubic'];
      return lerpVec3(k0.value, k1.value, easeFn(rawT));
    }
  }
  return [...last.value];
}

/**
 * Catmull-Rom 确定性三维样条轨道（适合电影级平滑摄影机运动与飞船轨迹）
 */
export function evaluateCatmullRom(points: Vec3Tuple[], t: number, closed = false): Vec3Tuple {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return [...points[0]];

  const u = closed ? ((t % 1) + 1) % 1 : clamp01(t);
  const segments = closed ? n : n - 1;
  const scaled = u * segments;
  const segIdx = Math.min(Math.floor(scaled), segments - 1);
  const localT = scaled - segIdx;

  const getPt = (idx: number): Vec3Tuple => {
    if (closed) return points[((idx % n) + n) % n];
    return points[Math.min(n - 1, Math.max(0, idx))];
  };

  const p0 = getPt(segIdx - 1);
  const p1 = getPt(segIdx);
  const p2 = getPt(segIdx + 1);
  const p3 = getPt(segIdx + 2);

  const t2 = localT * localT;
  const t3 = t2 * localT;

  const calc = (c0: number, c1: number, c2: number, c3: number) =>
    0.5 *
    (2 * c1 +
      (-c0 + c2) * localT +
      (2 * c0 - 5 * c1 + 4 * c2 - c3) * t2 +
      (-c0 + 3 * c1 - 3 * c2 + c3) * t3);

  return [
    calc(p0[0], p1[0], p2[0], p3[0]),
    calc(p0[1], p1[1], p2[1], p3[1]),
    calc(p0[2], p1[2], p2[2], p3[2]),
  ];
}

export interface CameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
}

/**
 * 确定性相机轨道求解器
 */
export class DeterministicCameraPath {
  constructor(
    private readonly positionPoints: Vec3Tuple[],
    private readonly targetPoints: Vec3Tuple[],
    private readonly fovKeyframes: ScalarKeyframe[] = [{ time: 0, value: 42 }],
    private readonly totalDuration: number = 10,
  ) {}

  sampleAtTime(timeSeconds: number): CameraPose {
    const progress = clamp01(this.totalDuration > 0 ? timeSeconds / this.totalDuration : 0);
    return {
      position: evaluateCatmullRom(this.positionPoints, progress, false),
      target: evaluateCatmullRom(this.targetPoints, progress, false),
      fov: evaluateScalarTrack(this.fovKeyframes, timeSeconds),
    };
  }

  sampleAtFrame(frame: number, fps: number): CameraPose {
    return this.sampleAtTime(frameToTime(frame, fps));
  }
}

/**
 * 历史状态物理模拟预计算缓存（确保跳转任意帧/断点续渲染结果一致）
 */
export class SimulationFrameCache<TState> {
  private readonly frames: TState[] = [];

  constructor(
    private readonly initialState: TState,
    private readonly stepFn: (prev: TState, dt: number, frame: number) => TState,
    private readonly fps: number = 30,
  ) {
    this.frames[0] = initialState;
  }

  precompute(totalFrames: number): void {
    const dt = 1 / this.fps;
    for (let f = this.frames.length; f <= totalFrames; f += 1) {
      this.frames[f] = this.stepFn(this.frames[f - 1], dt, f);
    }
  }

  getFrame(frame: number): TState {
    const clamped = Math.max(0, Math.floor(frame));
    if (clamped >= this.frames.length) {
      this.precompute(clamped);
    }
    return this.frames[clamped];
  }
}
