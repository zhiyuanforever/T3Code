/**
 * 小车–倒立摆（cart–pole）非线性动力学模型。
 *
 * 约定：
 *  - 小车位置 x（m，向右为正），摆角 θ（rad）从竖直向上量起，θ>0 表示摆杆向 +x 方向倾斜；
 *  - 摆杆为均匀细杆，全长 L、质量 m，质心到转轴距离 l = L/2；
 *    绕质心转动惯量 I = m L²/12 = m l²/3，绕转轴 J = I + m l² = 4 m l²/3；
 *  - 小车受粘性摩擦 −b ẋ，摆轴受粘性阻尼 −c θ̇；F 为作用在小车上的水平力。
 *
 * 拉格朗日函数 𝓛 = T − V：
 *   T = ½(M+m)ẋ² + m l ẋ θ̇ cosθ + ½ J θ̇²,   V = m g l cosθ
 * 运动方程：
 *   (M+m) ẍ + m l cosθ θ̈ − m l sinθ θ̇² = F − b ẋ + Q_x'
 *   m l cosθ ẍ + J θ̈ − m g l sinθ       = −c θ̇ + Q_θ'
 * 其中 Q' 为风力等外加扰动对应的广义力。
 */
import { rk4Step } from '@/lib/math/ode';
import type { Mat } from './linalg';

export interface CartPoleParams {
  /** 小车质量 kg */
  M: number;
  /** 摆杆质量 kg */
  m: number;
  /** 摆杆全长 m */
  L: number;
  /** 重力加速度 m/s² */
  g: number;
  /** 小车粘性摩擦系数 N·s/m */
  b: number;
  /** 摆轴粘性阻尼系数 N·m·s/rad */
  c: number;
  /** 轨道半长（限位位置 ±X）m；Infinity 表示无限长 */
  trackHalf: number;
  /** 撞击限位的恢复系数 0~1 */
  restitution: number;
  /** 锁定小车（ẍ ≡ 0），用于单摆周期实验 */
  cartLocked?: boolean;
}

/** 状态向量 [x, ẋ, θ, θ̇] */
export type CPState = number[];

export interface CPInput {
  /** 作用于小车的水平力 N */
  F: number;
  /** 作用于摆杆质心的水平风力 N（持续扰动） */
  wind?: number;
  /** 作用于摆杆顶端的水平力 N（冲击扰动） */
  tip?: number;
}

export const DEFAULT_PARAMS: CartPoleParams = {
  M: 1.0,
  m: 0.3,
  L: 0.6,
  g: 9.81,
  b: 0.2,
  c: 0.003,
  trackHalf: 1.0,
  restitution: 0.3,
};

export function geometry(p: CartPoleParams) {
  const l = p.L / 2;
  const Ic = (p.m * l * l) / 3;
  const J = Ic + p.m * l * l;
  return { l, Ic, J, ml: p.m * l };
}

export const wrapPi = (a: number) => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

/** 非线性状态导数 ṡ = f(s, u) */
export function derivatives(p: CartPoleParams, s: CPState, u: CPInput): number[] {
  const xd = s[1];
  const th = s[2];
  const thd = s[3];
  const { l, J, ml } = geometry(p);
  const sn = Math.sin(th);
  const cs = Math.cos(th);
  const wind = u.wind ?? 0;
  const tip = u.tip ?? 0;
  // 广义力：x_p = x + l sinθ ⇒ ∂x_p/∂θ = l cosθ；顶端 x_tip = x + 2l sinθ
  const Qx = u.F - p.b * xd + wind + tip;
  const Qth = -p.c * thd + wind * l * cs + tip * 2 * l * cs;
  if (p.cartLocked) {
    return [0, 0, thd, (ml * p.g * sn + Qth) / J];
  }
  const a11 = p.M + p.m;
  const a12 = ml * cs;
  const r1 = Qx + ml * sn * thd * thd;
  const r2 = ml * p.g * sn + Qth;
  const D = a11 * J - a12 * a12;
  return [xd, (J * r1 - a12 * r2) / D, thd, (a11 * r2 - a12 * r1) / D];
}

/** 机械能：T 动能、V 势能（以转轴高度为零势面）、E = T + V */
export function energy(p: CartPoleParams, s: CPState) {
  const [, xd, th, thd] = s;
  const { J, ml } = geometry(p);
  const vx = p.cartLocked ? 0 : xd;
  const T = 0.5 * (p.M + p.m) * vx * vx + ml * vx * thd * Math.cos(th) + 0.5 * J * thd * thd;
  const V = ml * p.g * Math.cos(th);
  return { T, V, E: T + V };
}

/** 摆杆相对转轴的“摆动能量”（竖直静止时为 0，下垂静止时为 −2mgl），能量起摆使用 */
export function swingEnergy(p: CartPoleParams, th: number, thd: number) {
  const { J, ml } = geometry(p);
  return 0.5 * J * thd * thd + ml * p.g * (Math.cos(th) - 1);
}

/**
 * 单步积分（RK4）+ 轨道限位处理。
 * 撞击限位时在小车上施加瞬时冲量 P，使 ẋ⁺ = −e ẋ⁻；
 * 由于冲量不作用于 θ 坐标，广义动量 p_θ = m l cosθ ẋ + J θ̇ 守恒 ⇒ Δθ̇ = −m l cosθ Δẋ / J。
 */
export function stepCartPole(p: CartPoleParams, s: CPState, u: CPInput, h: number): { s: CPState; hit: boolean } {
  const n = rk4Step((_t, y) => derivatives(p, y, u), 0, s, h);
  let hit = false;
  const X = p.trackHalf;
  if (!p.cartLocked && Number.isFinite(X)) {
    if ((n[0] > X && n[1] > 0) || (n[0] < -X && n[1] < 0)) {
      n[0] = Math.max(-X, Math.min(X, n[0]));
      const { J, ml } = geometry(p);
      const dxd = -(1 + p.restitution) * n[1];
      n[1] += dxd;
      n[3] += (-ml * Math.cos(n[2]) * dxd) / J;
      hit = true;
    } else if (n[0] > X || n[0] < -X) {
      n[0] = Math.max(-X, Math.min(X, n[0]));
    }
  }
  return { s: n, hit };
}

/**
 * 在竖直平衡点 (x, ẋ, θ, θ̇) = 0 线性化：ṡ = A s + B F
 *   Δ = (M+m)J − m²l²
 */
export function linearize(p: CartPoleParams): { A: Mat; B: Mat } {
  const { J, ml } = geometry(p);
  const Mt = p.M + p.m;
  const D = Mt * J - ml * ml;
  const A: Mat = [
    [0, 1, 0, 0],
    [0, (-J * p.b) / D, (-ml * ml * p.g) / D, (ml * p.c) / D],
    [0, 0, 0, 1],
    [0, (ml * p.b) / D, (Mt * ml * p.g) / D, (-Mt * p.c) / D],
  ];
  const B: Mat = [[0], [J / D], [0], [-ml / D]];
  return { A, B };
}

/** 小角度自由摆（倒挂向下、小车固定）理论周期 T = 2π√(J/(m g l)) */
export function smallAnglePeriodLocked(p: CartPoleParams) {
  const { J, ml } = geometry(p);
  return 2 * Math.PI * Math.sqrt(J / (ml * p.g));
}

/** 小车自由（F=0、无摩擦）时下垂小幅振荡周期：ω² = (M+m) m g l / Δ */
export function smallAnglePeriodFree(p: CartPoleParams) {
  const { J, ml } = geometry(p);
  const Mt = p.M + p.m;
  const D = Mt * J - ml * ml;
  return 2 * Math.PI / Math.sqrt((Mt * ml * p.g) / D);
}
