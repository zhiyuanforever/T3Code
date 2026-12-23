/**
 * 时域响应仿真与性能指标计算
 * 采用可控标准型状态空间 + 矩阵指数 expm 精确零阶保持离散化，数值无条件稳定且精度极高。
 */
import { type LoopSystem, closedLoopTF, rationalLoop, dcGain } from './tf';
import { expm, zerosMat, matVec } from './linalg';
import { type Poly, trim, roots } from '@/lib/math/poly';

export interface TimeSeries {
  t: number[];
  y: number[];
}

export interface StepMetrics {
  /** 是否闭环稳定 */
  stable: boolean;
  /** 稳态值 y_ss（等于闭环直流增益） */
  yss: number;
  /** 单位阶跃稳态误差 e_ss = 1 - y_ss */
  ess: number;
  /** 上升时间 t_r (10% → 90%) (s) */
  tr: number;
  /** 峰值时间 t_p (s) */
  tp: number;
  /** 峰值 y_p */
  yp: number;
  /** 超调量 σ% (%) */
  overshootPct: number;
  /** 调节时间 t_s (2% 误差带) (s) */
  ts2: number;
  /** 调节时间 t_s (5% 误差带) (s) */
  ts5: number;
}

export interface TimeDomainResult {
  tEnd: number;
  closedStep: TimeSeries;
  closedImpulse: TimeSeries;
  openStep: TimeSeries;
  openImpulse: TimeSeries;
  metrics: StepMetrics;
}

/**
 * 仿真真有理传递函数 num(s)/den(s) 的单位阶跃和单位脉冲响应。
 * 使用精确 ZOH 矩阵指数离散化。
 */
export function simulateRational(
  numIn: Poly,
  denIn: Poly,
  tEnd: number,
  numSteps = 500,
  delayTau = 0,
): { step: TimeSeries; impulse: TimeSeries } {
  const den = trim(denIn);
  const num = trim(numIn);
  const n = den.length - 1;
  const dt = tEnd / numSteps;
  const t: number[] = new Array(numSteps + 1);
  for (let k = 0; k <= numSteps; k++) t[k] = k * dt;

  if (n <= 0) {
    const g = (num[0] ?? 0) / (den[0] || 1);
    const yStep = t.map((ti) => (ti >= delayTau ? g : 0));
    const yImp = new Array<number>(numSteps + 1).fill(0);
    return { step: { t, y: yStep }, impulse: { t, y: yImp } };
  }

  // 归一化分母首项系数为 1
  const a0 = den[0];
  const a = den.map((c) => c / a0); // length n+1, a[0] = 1
  const b = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < num.length; i++) {
    b[n + 1 - num.length + i] = num[i] / a0;
  }

  const Dfeed = b[0];
  const C = new Array<number>(n);
  for (let j = 0; j < n; j++) {
    C[j] = b[n - j] - a[n - j] * Dfeed;
  }

  // 构造增广矩阵 M = [[A*dt, B*dt], [0, 0]]
  const M = zerosMat(n + 1, n + 1);
  for (let i = 0; i < n - 1; i++) M[i][i + 1] = dt;
  for (let j = 0; j < n; j++) M[n - 1][j] = -a[n - j] * dt;
  M[n - 1][n] = dt;

  const E = expm(M);
  const Phi = Array.from({ length: n }, (_, i) => E[i].slice(0, n));
  const Gamma = Array.from({ length: n }, (_, i) => E[i][n]);

  const rawStep = new Array<number>(numSteps + 1).fill(0);
  const rawImp = new Array<number>(numSteps + 1).fill(0);

  let xStep = new Array<number>(n).fill(0);
  let xImp = new Array<number>(n).fill(0);
  xImp[n - 1] = 1; // B = [0, ..., 0, 1]^T

  const CLAMP = 1e6;
  let stepOverflow = false;
  let impOverflow = false;

  for (let k = 0; k <= numSteps; k++) {
    if (!stepOverflow) {
      let ys = Dfeed;
      for (let j = 0; j < n; j++) ys += C[j] * xStep[j];
      if (!Number.isFinite(ys) || Math.abs(ys) > CLAMP) {
        stepOverflow = true;
        rawStep[k] = Math.sign(ys || 1) * CLAMP;
      } else {
        rawStep[k] = ys;
        const nx = matVec(Phi, xStep);
        for (let j = 0; j < n; j++) nx[j] += Gamma[j];
        xStep = nx;
      }
    } else {
      rawStep[k] = NaN;
    }

    if (!impOverflow) {
      let yi = 0;
      for (let j = 0; j < n; j++) yi += C[j] * xImp[j];
      if (!Number.isFinite(yi) || Math.abs(yi) > CLAMP) {
        impOverflow = true;
        rawImp[k] = Math.sign(yi || 1) * CLAMP;
      } else {
        rawImp[k] = yi;
        xImp = matVec(Phi, xImp);
      }
    } else {
      rawImp[k] = NaN;
    }
  }

  // 若有纯滞后（用于开环精确延时），执行时间平移
  if (delayTau > 0) {
    const shift = Math.round(delayTau / dt);
    const yStep = new Array<number>(numSteps + 1).fill(0);
    const yImp = new Array<number>(numSteps + 1).fill(0);
    for (let k = shift; k <= numSteps; k++) {
      yStep[k] = rawStep[k - shift];
      yImp[k] = rawImp[k - shift];
    }
    return { step: { t, y: yStep }, impulse: { t, y: yImp } };
  }

  return { step: { t, y: rawStep }, impulse: { t, y: rawImp } };
}

/** 自动估算合适的时域仿真总时长 tEnd */
export function autoHorizon(clDen: Poly): number {
  const ps = roots(clDen);
  if (!ps.length) return 10;
  const stable = ps.every((p) => p.re < -1e-5);
  if (stable) {
    const minAbsRe = Math.min(...ps.map((p) => Math.abs(p.re)));
    const tauDom = 1 / Math.max(minAbsRe, 1e-3);
    return Math.max(2, Math.min(60, Math.ceil(tauDom * 7.5)));
  }
  const maxFreq = Math.max(...ps.map((p) => Math.hypot(p.re, p.im)), 0.5);
  return Math.max(4, Math.min(20, Math.ceil(12 / maxFreq)));
}

/** 根据阶跃响应序列计算时域性能指标 */
export function computeStepMetrics(t: number[], y: number[], yss: number, stable: boolean): StepMetrics {
  if (!stable || !Number.isFinite(yss) || Math.abs(yss) < 1e-9) {
    return {
      stable,
      yss: stable ? yss : NaN,
      ess: stable ? 1 - yss : NaN,
      tr: NaN,
      tp: NaN,
      yp: NaN,
      overshootPct: NaN,
      ts2: NaN,
      ts5: NaN,
    };
  }

  const sgn = yss >= 0 ? 1 : -1;
  const target = Math.abs(yss);

  // 峰值与峰值时间（含三点抛物线插值精修）
  let maxIdx = 0;
  let maxVal = -Infinity;
  for (let i = 0; i < y.length; i++) {
    const v = sgn * y[i];
    if (v > maxVal) {
      maxVal = v;
      maxIdx = i;
    }
  }
  let tp = t[maxIdx];
  let yp = sgn * maxVal;
  if (maxIdx > 0 && maxIdx < y.length - 1) {
    const yL = sgn * y[maxIdx - 1];
    const yC = sgn * y[maxIdx];
    const yR = sgn * y[maxIdx + 1];
    const denom = yL - 2 * yC + yR;
    if (Math.abs(denom) > 1e-14) {
      const delta = 0.5 * (yL - yR) / denom;
      if (Math.abs(delta) <= 1) {
        const dt = t[maxIdx] - t[maxIdx - 1];
        tp = t[maxIdx] + delta * dt;
        const peakRefined = yC - 0.25 * (yL - yR) * delta;
        yp = sgn * peakRefined;
        maxVal = peakRefined;
      }
    }
  }

  const overshootPct = maxVal > target ? ((maxVal - target) / target) * 100 : 0;

  // 上升时间 tr (10% → 90%)
  const findCrossing = (level: number): number => {
    for (let i = 1; i < y.length; i++) {
      const v0 = sgn * y[i - 1];
      const v1 = sgn * y[i];
      if (v0 < level && v1 >= level) {
        const frac = (level - v0) / Math.max(v1 - v0, 1e-15);
        return t[i - 1] + frac * (t[i] - t[i - 1]);
      }
    }
    return NaN;
  };
  const t10 = findCrossing(0.1 * target);
  const t90 = findCrossing(0.9 * target);
  const tr = Number.isFinite(t10) && Number.isFinite(t90) ? t90 - t10 : NaN;

  // 调节时间 ts (2% 和 5% 误差带)：从末尾向前找最后一次越界点
  const findSettling = (band: number): number => {
    const tol = band * target;
    let lastOut = -1;
    for (let i = y.length - 1; i >= 0; i--) {
      if (Math.abs(y[i] - yss) > tol) {
        lastOut = i;
        break;
      }
    }
    if (lastOut < 0) return 0;
    if (lastOut >= y.length - 1) return NaN; // 在仿真时长内尚未进入误差带
    const e0 = Math.abs(y[lastOut] - yss);
    const e1 = Math.abs(y[lastOut + 1] - yss);
    const frac = (e0 - tol) / Math.max(e0 - e1, 1e-15);
    return t[lastOut] + frac * (t[lastOut + 1] - t[lastOut]);
  };

  return {
    stable: true,
    yss,
    ess: 1 - yss,
    tr,
    tp: overshootPct > 0.05 ? tp : NaN,
    yp,
    overshootPct,
    ts2: findSettling(0.02),
    ts5: findSettling(0.05),
  };
}

/** 计算系统闭环与开环的阶跃/脉冲响应及闭环时域指标 */
export function computeTimeDomain(
  sys: LoopSystem,
  opts: { tEnd?: number; padeOrder?: number; numSteps?: number } = {},
): TimeDomainResult {
  const padeOrder = opts.padeOrder ?? 3;
  const numSteps = opts.numSteps ?? 500;
  const cl = closedLoopTF(sys, padeOrder);
  const clRoots = roots(cl.den);
  const stable = clRoots.every((r) => r.re < -1e-5 * Math.max(1, Math.hypot(r.re, r.im)));

  const tEnd = opts.tEnd ?? autoHorizon(cl.den);
  const clSim = simulateRational(cl.num, cl.den, tEnd, numSteps, 0);

  // 开环响应：无滞后时直接仿真，有滞后时用精确时间平移
  const olNoDelay = rationalLoop({ ...sys, tau: 0 }, 0);
  const olSim = simulateRational(olNoDelay.num, olNoDelay.den, tEnd, numSteps, sys.tau);

  const yss = stable ? dcGain(cl.num, cl.den) : NaN;
  const metrics = computeStepMetrics(clSim.step.t, clSim.step.y, yss, stable);

  return {
    tEnd,
    closedStep: clSim.step,
    closedImpulse: clSim.impulse,
    openStep: olSim.step,
    openImpulse: olSim.impulse,
    metrics,
  };
}
