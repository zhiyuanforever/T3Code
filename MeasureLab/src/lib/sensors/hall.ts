/**
 * 霍尔式位移传感器
 *   霍尔电压：U_H = K_H·I·B（K_H 为霍尔元件灵敏度，V/(A·T)）
 *   圆柱形永磁体轴线磁场（距极面 z）：
 *     B(z) = (Br/2)·[(z + L)/√(R² + (z + L)²) − z/√(R² + z²)]
 *   单磁铁正向接近式：x 为元件到极面距离（强非线性）
 *   差动（同极相对）梯度磁场：两磁铁间距 g，元件偏离中心 x，
 *     B(x) = B(g/2 − x) − B(g/2 + x)，中心附近近似线性
 */

export interface MagnetParams {
  /** 剩磁 T */
  Br: number;
  /** 磁体半径 m */
  R: number;
  /** 磁体长度 m */
  L: number;
}

export function magnetAxialB(z: number, m: MagnetParams): number {
  const { Br, R, L } = m;
  return (Br / 2) * ((z + L) / Math.sqrt(R * R + (z + L) ** 2) - z / Math.sqrt(R * R + z * z));
}

export function hallVoltage(KH: number, I: number, B: number): number {
  return KH * I * B;
}

/** 差动（同极相对）磁路中心偏移 x 处的磁感应强度 */
export function diffFieldB(x: number, gap: number, m: MagnetParams): number {
  return magnetAxialB(gap / 2 - x, m) - magnetAxialB(gap / 2 + x, m);
}
