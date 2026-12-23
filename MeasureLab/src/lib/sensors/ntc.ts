/**
 * NTC 热敏电阻
 *   B 值方程：R(T) = R25·exp[B·(1/T − 1/T25)]，T 为热力学温度 (K)
 *   Steinhart–Hart 方程：1/T = a + b·ln R + c·(ln R)³（R 单位 Ω）
 */

export const T0K = 273.15;
export const T25 = 298.15;

/** B 值方程求电阻 (Ω)，t 单位 ℃ */
export function ntcBetaR(t: number, r25: number, beta: number): number {
  return r25 * Math.exp(beta * (1 / (t + T0K) - 1 / T25));
}

/** B 值方程反求温度 (℃) */
export function ntcBetaT(r: number, r25: number, beta: number): number {
  return 1 / (1 / T25 + Math.log(r / r25) / beta) - T0K;
}

/** 电阻温度系数 α_T = (1/R)·dR/dT = −B/T²（1/K） */
export function ntcAlpha(t: number, beta: number): number {
  const T = t + T0K;
  return -beta / (T * T);
}

export interface SHCoef {
  a: number;
  b: number;
  c: number;
}

/** Steinhart–Hart：由电阻求温度 (℃) */
export function shT(r: number, k: SHCoef): number {
  const L = Math.log(r);
  return 1 / (k.a + k.b * L + k.c * L * L * L) - T0K;
}

/** Steinhart–Hart 反函数：由温度求电阻 (Ω)（解关于 ln R 的三次方程，卡丹公式） */
export function shR(t: number, k: SHCoef): number {
  const invT = 1 / (t + T0K);
  if (Math.abs(k.c) < 1e-30) return Math.exp((invT - k.a) / k.b);
  const x = (k.a - invT) / k.c;
  const y = Math.sqrt((k.b / (3 * k.c)) ** 3 + (x * x) / 4);
  return Math.exp(Math.cbrt(y - x / 2) - Math.cbrt(y + x / 2));
}

/** 3×3 线性方程组（部分主元高斯消去） */
export function solve3(M: number[][], v: number[]): number[] {
  const a = M.map((r, i) => [...r, v[i]]);
  for (let col = 0; col < 3; col++) {
    let p = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(a[r][col]) > Math.abs(a[p][col])) p = r;
    [a[col], a[p]] = [a[p], a[col]];
    for (let r = col + 1; r < 3; r++) {
      const f = a[r][col] / a[col][col];
      for (let c = col; c < 4; c++) a[r][c] -= f * a[col][c];
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = a[r][3];
    for (let c = r + 1; c < 3; c++) s -= a[r][c] * x[c];
    x[r] = s / a[r][r];
  }
  return x;
}

/** 三点标定求 Steinhart–Hart 系数：points 为 [温度 ℃, 电阻 Ω] */
export function shFit3(points: [number, number][]): SHCoef {
  const M = points.map(([, r]) => {
    const L = Math.log(r);
    return [1, L, L * L * L];
  });
  const v = points.map(([t]) => 1 / (t + T0K));
  const [a, b, c] = solve3(M, v);
  return { a, b, c };
}

/** 典型 NTC 的 SH 三次项系数（10 kΩ 级器件约 0.8e-7 ~ 2e-7） */
export const NTC_C_TYPICAL = 8.6e-8;

/**
 * 构造“真实”热敏电阻的 SH 系数：取典型三次项 c，
 * 使其 R(25℃) = R25 且 B25/50 = beta（与器件手册中 B 值的定义一致）。
 */
export function ntcTrueCoef(r25: number, beta: number, c = NTC_C_TYPICAL): SHCoef {
  const T1 = T25;
  const T2 = 50 + T0K;
  const L1 = Math.log(r25);
  const L2 = L1 + beta * (1 / T2 - 1 / T1);
  const y1 = 1 / T1 - c * L1 ** 3;
  const y2 = 1 / T2 - c * L2 ** 3;
  const b = (y1 - y2) / (L1 - L2);
  const a = y1 - b * L1;
  return { a, b, c };
}
