/**
 * 窗函数的频域特性：精确 DTFT 核、等效噪声带宽、扇贝损失、最高旁瓣、-3 dB 带宽。
 * 所有窗函数均为“余弦和”形式，与 dsp/fft.ts 中 makeWindow 的周期型定义完全一致：
 *   w[n] = Σ_m (−1)^m · b_m · cos(2π m n / N)
 */
import { makeWindow, type WindowType } from '../dsp/fft';

export const WINDOW_TYPES: WindowType[] = ['rect', 'hann', 'hamming', 'blackman', 'flattop'];

/** 余弦和窗系数 b_m（取正值，符号按 (−1)^m 交替） */
export const WINDOW_COEFFS: Record<WindowType, number[]> = {
  rect: [1],
  hann: [0.5, 0.5],
  hamming: [0.54, 0.46],
  blackman: [0.42, 0.5, 0.08],
  flattop: [0.21557895, 0.41663158, 0.277263158, 0.083578947, 0.006947368],
};

/** 等效噪声带宽理论值（单位：bin） */
export const ENBW_THEORY: Record<WindowType, number> = {
  rect: 1,
  hann: 1.5,
  hamming: 1.363,
  blackman: 1.727,
  flattop: 3.77,
};

/** 主瓣半宽（到第一个零点，单位 bin） */
export const MAINLOBE_HALF_WIDTH: Record<WindowType, number> = {
  rect: 1,
  hann: 2,
  hamming: 2,
  blackman: 3,
  flattop: 5,
};

/** 由余弦和系数解析计算的 ENBW = (b0² + Σ b_m²/2) / b0² */
export function enbwExact(type: WindowType): number {
  const b = WINDOW_COEFFS[type];
  let s = b[0] * b[0];
  for (let m = 1; m < b.length; m++) s += (b[m] * b[m]) / 2;
  return s / (b[0] * b[0]);
}

/** 由窗序列数值计算 ENBW = N Σw² / (Σw)² */
export function enbwNumeric(w: ArrayLike<number>): number {
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < w.length; i++) {
    s1 += w[i];
    s2 += w[i] * w[i];
  }
  return (w.length * s2) / (s1 * s1);
}

/** 狄利克雷核 D(ν) = Σ_{n=0}^{N-1} e^{−j2πνn/N}（复数） */
function dirichlet(nu: number, N: number): [number, number] {
  const s = Math.sin((Math.PI * nu) / N);
  const mag = Math.abs(s) < 1e-15 ? N : Math.sin(Math.PI * nu) / s;
  const ph = (-Math.PI * nu * (N - 1)) / N;
  return [mag * Math.cos(ph), mag * Math.sin(ph)];
}

/**
 * 窗函数的 DTFT 幅值 |W(ν)|，ν 为偏离中心的 bin 数（可为小数），N 为窗长。
 * 由余弦和展开精确计算：W(ν) = b0·D(ν) + Σ (−1)^m (b_m/2)[D(ν−m) + D(ν+m)]
 */
export function windowKernel(type: WindowType, nu: number, N: number): number {
  const b = WINDOW_COEFFS[type];
  let [re, im] = dirichlet(nu, N);
  re *= b[0];
  im *= b[0];
  for (let m = 1; m < b.length; m++) {
    const c = ((m % 2 ? -1 : 1) * b[m]) / 2;
    const [r1, i1] = dirichlet(nu - m, N);
    const [r2, i2] = dirichlet(nu + m, N);
    re += c * (r1 + r2);
    im += c * (i1 + i2);
  }
  return Math.hypot(re, im);
}

/** 归一化窗谱 |W(ν)|/W(0) */
export function windowKernelNorm(type: WindowType, nu: number, N = 1024): number {
  return windowKernel(type, nu, N) / windowKernel(type, 0, N);
}

export interface WindowMetrics {
  type: WindowType;
  /** 相干增益 Σw/N */
  coherentGain: number;
  /** 等效噪声带宽（数值计算，bin） */
  enbw: number;
  /** 等效噪声带宽理论值（bin） */
  enbwTheory: number;
  /** 扇贝（栅栏）损失 dB（半 bin 偏移时的最大幅值误差，正值表示衰减） */
  scallopDb: number;
  /** 最高旁瓣电平 dB（相对主瓣） */
  sidelobeDb: number;
  /** 最高旁瓣所在位置（bin） */
  sidelobeAt: number;
  /** -3 dB 主瓣带宽（bin） */
  bw3dB: number;
  /** 主瓣零点半宽（bin） */
  nullHalfWidth: number;
  /** 最坏情况处理损失 = 扇贝损失 + 10lg(ENBW) dB */
  worstProcessingLossDb: number;
}

/** 计算窗函数的主要频域指标 */
export function windowMetrics(type: WindowType, N = 4096): WindowMetrics {
  const w = makeWindow(type, N);
  let sw = 0;
  for (let i = 0; i < N; i++) sw += w[i];
  const enbw = enbwNumeric(w);
  const W0 = windowKernel(type, 0, N);
  const norm = (nu: number) => windowKernel(type, nu, N) / W0;
  const scallopDb = -20 * Math.log10(norm(0.5));
  const nullHalf = MAINLOBE_HALF_WIDTH[type];
  // 最高旁瓣：在主瓣零点之外扫描
  let sl = 0;
  let slAt = nullHalf;
  for (let nu = nullHalf + 0.002; nu < nullHalf + 40; nu += 0.004) {
    const v = norm(nu);
    if (v > sl) {
      sl = v;
      slAt = nu;
    }
  }
  // -3 dB 带宽：二分求解 norm(ν) = 10^(−3/20)
  const target = Math.pow(10, -3 / 20);
  let lo = 0;
  let hi = nullHalf;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    if (norm(mid) > target) lo = mid;
    else hi = mid;
  }
  return {
    type,
    coherentGain: sw / N,
    enbw,
    enbwTheory: ENBW_THEORY[type],
    scallopDb,
    sidelobeDb: 20 * Math.log10(sl),
    sidelobeAt: slAt,
    bw3dB: 2 * lo,
    nullHalfWidth: nullHalf,
    worstProcessingLossDb: scallopDb + 10 * Math.log10(enbw),
  };
}

/** 窗谱曲线 [[ν(bin), dB], ...]，用于主瓣 / 旁瓣对比图 */
export function windowResponseDb(type: WindowType, span = 10, step = 0.02, N = 1024, floorDb = -160): number[][] {
  const W0 = windowKernel(type, 0, N);
  const out: number[][] = [];
  const steps = Math.round((2 * span) / step);
  for (let i = 0; i <= steps; i++) {
    const nu = -span + i * step;
    const v = windowKernel(type, nu, N) / W0;
    out.push([Number(nu.toFixed(6)), Math.max(floorDb, 20 * Math.log10(Math.max(v, 1e-20)))]);
  }
  return out;
}

/** 窗函数时域形状 [[n/N, w], ...] */
export function windowShape(type: WindowType, points = 257): number[][] {
  const n = points - 1;
  const w = makeWindow(type, n);
  const out: number[][] = [];
  for (let i = 0; i <= n; i++) out.push([i / n, i < n ? w[i] : w[0]]);
  return out;
}
