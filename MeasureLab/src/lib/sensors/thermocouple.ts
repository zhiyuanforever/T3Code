/**
 * K 型（镍铬–镍硅）热电偶 —— NIST ITS-90 Thermocouple Database（NIST Monograph 175）
 * 参考端 0 ℃ 时的热电势 E(t)，单位 mV，t 单位 ℃。
 *   −270 ~ 0 ℃:    E = Σ c_i·t^i (i = 0..10)
 *   0 ~ 1372 ℃:    E = Σ c_i·t^i (i = 0..9) + a0·exp[a1·(t − a2)²]
 * 反函数：NIST 逆多项式给初值，再用牛顿–二分混合法在正向函数上精确求解。
 */

const C_NEG = [
  0.0, 0.39450128025e-1, 0.236223735980e-4, -0.328589067840e-6, -0.499048287770e-8, -0.675090591730e-10,
  -0.574103274280e-12, -0.310888728940e-14, -0.104516093650e-16, -0.198892668780e-19, -0.163226974860e-22,
];
const C_POS = [
  -0.176004136860e-1, 0.389212049750e-1, 0.185587700320e-4, -0.994575928740e-7, 0.318409457190e-9,
  -0.560728448890e-12, 0.560750590590e-15, -0.320207200030e-18, 0.971511471520e-22, -0.121047212750e-25,
];
const A0 = 0.1185976;
const A1 = -0.1183432e-3;
const A2 = 0.1269686e3;

/** NIST 逆多项式系数（mV → ℃） */
const D_NEG = [0.0, 2.5173462e1, -1.1662878, -1.0833638, -8.977354e-1, -3.7342377e-1, -8.6632643e-2, -1.0450598e-2, -5.1920577e-4];
const D_MID = [0.0, 2.508355e1, 7.860106e-2, -2.503131e-1, 8.31527e-2, -1.228034e-2, 9.804036e-4, -4.41303e-5, 1.057734e-6, -1.052755e-8];
const D_HIGH = [-1.318058e2, 4.830222e1, -1.646031, 5.464731e-2, -9.650715e-4, 8.802193e-6, -3.11081e-8];

export const K_RANGE = { tmin: -270, tmax: 1372 } as const;

function horner(c: readonly number[], x: number): number {
  let s = 0;
  for (let i = c.length - 1; i >= 0; i--) s = s * x + c[i];
  return s;
}
function hornerDeriv(c: readonly number[], x: number): number {
  let s = 0;
  for (let i = c.length - 1; i >= 1; i--) s = s * x + i * c[i];
  return s;
}

/** 热电势 E(t)，mV（参考端 0 ℃） */
export function kEmf(t: number): number {
  if (t < 0) return horner(C_NEG, t);
  return horner(C_POS, t) + A0 * Math.exp(A1 * (t - A2) ** 2);
}

/** 塞贝克系数 dE/dt，mV/℃ */
export function kSeebeck(t: number): number {
  if (t < 0) return hornerDeriv(C_NEG, t);
  return hornerDeriv(C_POS, t) + A0 * Math.exp(A1 * (t - A2) ** 2) * 2 * A1 * (t - A2);
}

/** NIST 逆多项式（近似，误差 ±0.06 ℃ 以内，仅在 −200 ~ 1372 ℃ 有效） */
export function kInversePoly(e: number): number {
  if (e < 0) return horner(D_NEG, e);
  if (e <= 20.644) return horner(D_MID, e);
  return horner(D_HIGH, e);
}

/** 由热电势精确反求温度 ℃（牛顿–二分混合，收敛到 1e-9 ℃） */
export function kTemperature(e: number): number {
  let lo: number = K_RANGE.tmin;
  let hi: number = K_RANGE.tmax;
  if (e <= kEmf(lo)) return lo;
  if (e >= kEmf(hi)) return hi;
  let t = e >= -5.891 ? kInversePoly(e) : -200 + (e + 5.891) / 0.012;
  if (!(t > lo && t < hi)) t = (lo + hi) / 2;
  for (let i = 0; i < 100; i++) {
    const f = kEmf(t) - e;
    if (f > 0) hi = t;
    else lo = t;
    const d = kSeebeck(t);
    let next = d > 1e-9 ? t - f / d : NaN;
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    if (Math.abs(next - t) < 1e-10) return next;
    t = next;
  }
  return t;
}

/**
 * 冷端补偿：测量端温度 t、冷端温度 tcj 时仪表测得 E_meas = E(t) − E(tcj)。
 * 补偿后 E(t) = E_meas + E(tcj)，再反查温度。
 */
export function coldJunction(t: number, tcj: number) {
  const eHot = kEmf(t);
  const eCj = kEmf(tcj);
  const eMeas = eHot - eCj;
  const tNoComp = kTemperature(eMeas); // 未补偿：直接把 E_meas 当作对 0℃ 的热电势查表
  const tComp = kTemperature(eMeas + eCj); // 正确的热电势补偿
  const tNaive = tNoComp + tcj; // 错误做法：温度直接相加
  return { eHot, eCj, eMeas, tNoComp, tComp, tNaive };
}
