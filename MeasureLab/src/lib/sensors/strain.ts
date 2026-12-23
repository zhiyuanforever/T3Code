/**
 * 金属应变片与惠斯通电桥
 *   应变效应：ΔR/R = K·ε
 *   电桥输出：U_o = U·(R1·R3 − R2·R4) / [(R1 + R2)(R3 + R4)]
 *   R1、R3 为相对臂（同号相加），R1、R2 为相邻臂（异号相减）。
 */

export type BridgeType = 'quarter' | 'half' | 'full';

export function bridgeOutput(U: number, R1: number, R2: number, R3: number, R4: number): number {
  return (U * (R1 * R3 - R2 * R4)) / ((R1 + R2) * (R3 + R4));
}

/** 温度引起的视应变 ε_T = (α_R/K + β_s − β_g)·ΔT */
export function apparentStrain(dT: number, alphaR: number, K: number, dBeta: number): number {
  return (alphaR / K + dBeta) * dT;
}

export interface StrainParams {
  bridge: BridgeType;
  /** 灵敏系数 */
  K: number;
  /** 应变（无量纲，1 με = 1e-6） */
  eps: number;
  /** 桥路激励电压 V */
  U: number;
  /** 应变片名义电阻 Ω */
  Rg: number;
  /** 温度变化 ℃ */
  dT?: number;
  /** 敏感栅电阻温度系数 1/℃ */
  alphaR?: number;
  /** 试件与敏感栅线膨胀系数之差 β_s − β_g（1/℃） */
  dBeta?: number;
}

/** 各桥臂电阻：1/4 桥仅 R1 为工作片；半桥 R1(+ε)、R2(−ε)；全桥 R1、R3(+ε)，R2、R4(−ε) */
export function bridgeArms(p: StrainParams): [number, number, number, number] {
  const x = p.K * p.eps;
  const t = p.K * apparentStrain(p.dT ?? 0, p.alphaR ?? 0, p.K, p.dBeta ?? 0);
  const R = p.Rg;
  const up = R * (1 + x + t);
  const dn = R * (1 - x + t);
  switch (p.bridge) {
    case 'quarter':
      return [up, R, R, R];
    case 'half':
      return [up, dn, R, R];
    default:
      return [up, dn, up, dn];
  }
}

/** 电桥输出电压 V（精确值，含非线性与温度影响） */
export function strainBridgeOutput(p: StrainParams): number {
  const [R1, R2, R3, R4] = bridgeArms(p);
  return bridgeOutput(p.U, R1, R2, R3, R4);
}

/** 理想线性输出：1/4 桥 U·Kε/4，半桥 U·Kε/2，全桥 U·Kε */
export function strainBridgeLinear(bridge: BridgeType, K: number, eps: number, U: number): number {
  const n = bridge === 'quarter' ? 0.25 : bridge === 'half' ? 0.5 : 1;
  return n * U * K * eps;
}

/** 1/4 桥相对非线性误差 γ = (U_lin − U_o)/U_lin = (Kε/2)/(1 + Kε/2) */
export function quarterNonlinearity(K: number, eps: number): number {
  const x = K * eps;
  return x / 2 / (1 + x / 2);
}
