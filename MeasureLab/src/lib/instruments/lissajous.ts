/**
 * XY 模式（李萨如图形）分析。
 *
 * 两路同频正弦 x = X sin(ωt)，y = Y sin(ωt + φ) 合成椭圆：
 *   当 x = 0 时 y = ±Y sinφ  ⇒  sinφ = y0 / ymax
 * 其中 y0 为椭圆与 Y 轴交点的半距，ymax 为 y 的最大偏移。
 * 椭圆长轴位于一、三象限时 0° ≤ φ ≤ 90°，位于二、四象限时 90° ≤ φ ≤ 180°（由 x、y 协方差符号判断）。
 *
 * 不同频率时，图形与水平线、竖直线的切点数之比满足 f_y : f_x = N_x : N_y（N_x 为与水平线切点数）。
 */

export interface LissajousPhase {
  /** 相位差 °（0..180） */
  phaseDeg: number;
  sinPhi: number;
  /** Y 轴截距半距 */
  y0: number;
  /** y 最大偏移 */
  ymax: number;
  /** 是否找到足够的 x 过零点 */
  valid: boolean;
}

export function lissajousPhase(x: ArrayLike<number>, y: ArrayLike<number>): LissajousPhase {
  const n = Math.min(x.length, y.length);
  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = Infinity;
  let ymaxv = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i] < xmin) xmin = x[i];
    if (x[i] > xmax) xmax = x[i];
    if (y[i] < ymin) ymin = y[i];
    if (y[i] > ymaxv) ymaxv = y[i];
  }
  const xc = (xmax + xmin) / 2;
  const yc = (ymaxv + ymin) / 2;
  const ymax = (ymaxv - ymin) / 2;
  let lo = Infinity;
  let hi = -Infinity;
  let count = 0;
  let cov = 0;
  for (let i = 0; i < n; i++) {
    cov += (x[i] - xc) * (y[i] - yc);
    if (i === 0) continue;
    const a = x[i - 1] - xc;
    const b = x[i] - xc;
    if ((a < 0 && b >= 0) || (a >= 0 && b < 0)) {
      const f = a / (a - b);
      const yi = y[i - 1] + (y[i] - y[i - 1]) * f - yc;
      if (yi < lo) lo = yi;
      if (yi > hi) hi = yi;
      count++;
    }
  }
  if (count < 2 || !(ymax > 0)) return { phaseDeg: NaN, sinPhi: NaN, y0: NaN, ymax, valid: false };
  const y0 = (hi - lo) / 2;
  const sinPhi = Math.min(1, Math.max(0, y0 / ymax));
  let phi = (Math.asin(sinPhi) * 180) / Math.PI;
  if (cov < 0) phi = 180 - phi;
  return { phaseDeg: phi, sinPhi, y0, ymax, valid: true };
}

/** 用不超过 maxDen 的分母逼近比值 r，返回 [p, q] 与相对误差 */
export function approxRatio(r: number, maxDen = 10): { p: number; q: number; err: number } {
  if (!(r > 0) || !Number.isFinite(r)) return { p: NaN, q: NaN, err: NaN };
  let best = { p: 1, q: 1, err: Infinity };
  for (let q = 1; q <= maxDen; q++) {
    const p = Math.max(1, Math.round(r * q));
    const err = Math.abs(p / q - r) / r;
    if (err < best.err - 1e-9) best = { p, q, err };
  }
  return best;
}

/** 由时间差计算相位差：φ = 360°·f·Δt */
export function phaseFromDelay(dt: number, freq: number): number {
  return 360 * freq * dt;
}
