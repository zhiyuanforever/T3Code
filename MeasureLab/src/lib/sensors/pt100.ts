/**
 * 铂热电阻 Pt100 / Pt1000 —— IEC 60751:2008 Callendar–Van Dusen 方程
 *   T ≥ 0 ℃: R(T) = R0·(1 + A·T + B·T²)
 *   T < 0 ℃: R(T) = R0·[1 + A·T + B·T² + C·(T − 100)·T³]
 * 适用范围 −200 ℃ ~ 850 ℃。
 */

export const CVD = { A: 3.9083e-3, B: -5.775e-7, C: -4.183e-12 } as const;

/** 平均温度系数 α = (R100 − R0)/(100·R0) = 0.00385055 /℃ */
export const PT_ALPHA = (CVD.A * 100 + CVD.B * 1e4) / 100;

export const PT_RANGE = { tmin: -200, tmax: 850 } as const;

/** 电阻值 (Ω)，t 单位 ℃ */
export function ptResistance(t: number, r0 = 100): number {
  const { A, B, C } = CVD;
  if (t >= 0) return r0 * (1 + A * t + B * t * t);
  return r0 * (1 + A * t + B * t * t + C * (t - 100) * t * t * t);
}

/** 灵敏度 dR/dT (Ω/℃) */
export function ptSensitivity(t: number, r0 = 100): number {
  const { A, B, C } = CVD;
  if (t >= 0) return r0 * (A + 2 * B * t);
  return r0 * (A + 2 * B * t + C * (4 * t * t * t - 300 * t * t));
}

/** 由电阻反求温度 (℃)：T ≥ 0 用解析解，T < 0 用牛顿迭代 */
export function ptTemperature(r: number, r0 = 100): number {
  const { A, B } = CVD;
  if (r >= r0) {
    return (-A + Math.sqrt(A * A - 4 * B * (1 - r / r0))) / (2 * B);
  }
  // 以二次式解作为初值
  let t = (-A + Math.sqrt(Math.max(0, A * A - 4 * B * (1 - r / r0)))) / (2 * B);
  for (let i = 0; i < 50; i++) {
    const dt = (ptResistance(t, r0) - r) / ptSensitivity(t, r0);
    t -= dt;
    if (Math.abs(dt) < 1e-10) break;
  }
  return t;
}

export type PtClass = 'AA' | 'A' | 'B' | 'C';

/** IEC 60751 允差（±℃） */
export function ptTolerance(t: number, cls: PtClass): number {
  const a = Math.abs(t);
  switch (cls) {
    case 'AA':
      return 0.1 + 0.0017 * a;
    case 'A':
      return 0.15 + 0.002 * a;
    case 'B':
      return 0.3 + 0.005 * a;
    default:
      return 0.6 + 0.01 * a;
  }
}
