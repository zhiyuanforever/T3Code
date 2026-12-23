/**
 * 变极距型电容式位移传感器
 *   单极板：C = ε0·εr·A/(d0 − x)（x 为极板靠近的位移）
 *   差动结构：C1 = εA/(d0 − x)，C2 = εA/(d0 + x)
 *     ΔC = C1 − C2 = 2C0·(x/d0)/[1 − (x/d0)²]
 *     比率式电路输出 (C1 − C2)/(C1 + C2) = x/d0（严格线性）
 */

export const EPS0 = 8.8541878128e-12;

export interface CapParams {
  /** 相对介电常数 */
  er: number;
  /** 极板面积 m² */
  area: number;
  /** 初始极距 m */
  d0: number;
}

export function plateCapacitance(er: number, area: number, d: number): number {
  return (EPS0 * er * area) / d;
}

export function capSingle(x: number, p: CapParams): number {
  return plateCapacitance(p.er, p.area, p.d0 - x);
}

export function capDifferential(x: number, p: CapParams) {
  const C1 = plateCapacitance(p.er, p.area, p.d0 - x);
  const C2 = plateCapacitance(p.er, p.area, p.d0 + x);
  return { C1, C2, dC: C1 - C2, ratio: (C1 - C2) / (C1 + C2) };
}
