/**
 * 倒立摆控制器（按采样周期 Ts 执行，零阶保持）与仿真器。
 */
import { type CartPoleParams, type CPState, geometry, stepCartPole, swingEnergy, wrapPi } from './cartpole';

export type CtrlMode = 'lqr' | 'pid' | 'free' | 'swingup';

export interface PidGains {
  /** 摆角环比例 N/rad */
  kpTh: number;
  /** 摆角环积分 N/(rad·s) */
  kiTh: number;
  /** 摆角环微分 N·s/rad */
  kdTh: number;
  /** 位置环比例 rad/m（输出为摆角设定值） */
  kpX: number;
  /** 位置环微分 rad·s/m */
  kdX: number;
  /** 摆角设定值限幅 rad */
  thRefMax: number;
}

export interface SwingGains {
  /** 能量增益（无量纲，a = kE·g·E/(mgl)·sgn(θ̇cosθ)） */
  kE: number;
  /** 起摆阶段小车加速度上限 m/s² */
  aMax: number;
  /** 切换到 LQR 的角度阈值 rad */
  switchAngle: number;
  /** 小车回中比例 1/s² */
  kx: number;
  /** 小车回中阻尼 1/s */
  kv: number;
}

export interface CtrlConfig {
  mode: CtrlMode;
  /** LQR 增益（1×4），u = −K (s − s_ref) */
  K: number[];
  pid: PidGains;
  swing: SwingGains;
  /** 力饱和 N */
  Fmax: number;
  /** 小车位置设定值 m */
  xRef: number;
}

export interface CtrlState {
  integ: number;
  phase: 'swing' | 'balance';
}

export const DEFAULT_PID: PidGains = { kpTh: 60, kiTh: 20, kdTh: 8, kpX: 0.08, kdX: 0.15, thRefMax: (8 * Math.PI) / 180 };
export const DEFAULT_SWING: SwingGains = { kE: 1.2, aMax: 4, switchAngle: (25 * Math.PI) / 180, kx: 1.5, kv: 1.5 };

export const sat = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

/** 计算一次控制输出（未饱和的 Fraw 与饱和后的 F） */
export function controlLaw(p: CartPoleParams, s: CPState, cfg: CtrlConfig, st: CtrlState, Ts: number): { F: number; Fraw: number; st: CtrlState } {
  const [x, xd, thRaw, thd] = s;
  const th = wrapPi(thRaw);
  const lqr = () => -(cfg.K[0] * (x - cfg.xRef) + cfg.K[1] * xd + cfg.K[2] * th + cfg.K[3] * thd);
  let Fraw = 0;
  let next = st;
  switch (cfg.mode) {
    case 'free':
      Fraw = 0;
      break;
    case 'lqr':
      Fraw = lqr();
      break;
    case 'pid': {
      const g = cfg.pid;
      const thRef = sat(g.kpX * (cfg.xRef - x) - g.kdX * xd, g.thRefMax);
      const e = th - thRef;
      const uNoI = g.kpTh * e + g.kdTh * thd;
      let integ = st.integ + e * Ts;
      // 条件积分抗饱和：输出饱和且误差同向时不再积分
      const uTry = uNoI + g.kiTh * integ;
      if (Math.abs(uTry) > cfg.Fmax && Math.sign(uTry) === Math.sign(e)) integ = st.integ;
      Fraw = uNoI + g.kiTh * integ;
      next = { ...st, integ };
      break;
    }
    case 'swingup': {
      const sw = cfg.swing;
      let phase = st.phase;
      if (phase === 'balance' && Math.abs(th) > Math.max(sw.switchAngle * 1.6, (40 * Math.PI) / 180)) phase = 'swing';
      if (phase === 'swing' && Math.abs(th) < sw.switchAngle) phase = 'balance';
      if (phase === 'balance') Fraw = lqr();
      else Fraw = swingUpForce(p, s, cfg);
      next = { ...st, phase };
      break;
    }
  }
  return { F: sat(Fraw, cfg.Fmax), Fraw, st: next };
}

/**
 * Åström–Furuta 能量起摆：
 *   E = ½Jθ̇² + m g l (cosθ − 1),  dE/dt = −m l ẍ θ̇ cosθ（忽略阻尼）
 *   取 ẍ_d = k_E g (E/mgl) sgn(θ̇ cosθ) ⇒ dE/dt = −k_E g m l (E/mgl)|θ̇cosθ| ，E→0
 * 再用逆动力学把期望加速度换算为小车推力。
 */
export function swingUpForce(p: CartPoleParams, s: CPState, cfg: CtrlConfig): number {
  const [x, xd, th, thd] = s;
  const sw = cfg.swing;
  const { J, ml } = geometry(p);
  const E = swingEnergy(p, th, thd);
  const En = E / (ml * p.g);
  const cs = Math.cos(th);
  const sn = Math.sin(th);
  let dir = Math.sign(thd * cs);
  if (dir === 0) dir = 1; // 静止于下垂位置时给一个初始方向
  let a = sat(sw.kE * p.g * En * dir, sw.aMax);
  a += -sw.kx * (x - cfg.xRef) - sw.kv * xd;
  a = sat(a, sw.aMax * 1.3);
  const thdd = (ml * p.g * sn - p.c * thd - ml * cs * a) / J;
  return (p.M + p.m) * a + ml * cs * thdd - ml * sn * thd * thd + p.b * xd;
}

/* ------------------------------------------------------------------ */
/*                               仿真器                                 */
/* ------------------------------------------------------------------ */

export interface SimState {
  t: number;
  s: CPState;
  /** 控制器输出（饱和后，零阶保持） */
  u: number;
  /** 未饱和控制量 */
  uRaw: number;
  ctrl: CtrlState;
  steps: number;
  /** 累计撞击限位次数 */
  hits: number;
  /** 最近一次撞击时刻 */
  lastHit: number;
}

export interface SimExtras {
  /** 键盘施加在小车上的力 N */
  manual?: number;
  /** 风力（作用于摆杆质心）N */
  wind?: number;
  /** 摆杆顶端冲击力 N */
  tip?: number;
}

export function createSim(s0: CPState): SimState {
  return { t: 0, s: s0.slice(), u: 0, uRaw: 0, ctrl: { integ: 0, phase: 'swing' }, steps: 0, hits: 0, lastHit: -1 };
}

/**
 * 推进一个积分步 h；每 round(Ts/h) 步执行一次控制器。
 * 返回新的仿真状态（原地修改以避免实时动画的分配开销）。
 */
export function simStep(sim: SimState, p: CartPoleParams, cfg: CtrlConfig, h: number, Ts: number, ex: SimExtras = {}): SimState {
  const nCtrl = Math.max(1, Math.round(Ts / h));
  if (sim.steps % nCtrl === 0) {
    const r = controlLaw(p, sim.s, cfg, sim.ctrl, nCtrl * h);
    sim.u = r.F;
    sim.uRaw = r.Fraw;
    sim.ctrl = r.st;
  }
  const F = sim.u + (ex.manual ?? 0);
  const r = stepCartPole(p, sim.s, { F, wind: ex.wind, tip: ex.tip }, h);
  sim.s = r.s;
  if (r.hit) {
    sim.hits++;
    sim.lastHit = sim.t;
  }
  sim.steps++;
  sim.t = sim.steps * h;
  return sim;
}

/** 离线仿真（测试用），返回采样序列 */
export function simulate(p: CartPoleParams, cfg: CtrlConfig, s0: CPState, T: number, h = 1e-3, Ts = 5e-3, ex: SimExtras = {}, every = 10) {
  const sim = createSim(s0);
  const t: number[] = [];
  const S: number[][] = [];
  const U: number[] = [];
  const n = Math.round(T / h);
  for (let i = 0; i < n; i++) {
    if (i % every === 0) {
      t.push(sim.t);
      S.push(sim.s.slice());
      U.push(sim.u);
    }
    simStep(sim, p, cfg, h, Ts, ex);
  }
  t.push(sim.t);
  S.push(sim.s.slice());
  U.push(sim.u);
  return { t, S, U, sim };
}

/** 线性化闭环矩阵（双环 PID，含积分状态 z，状态 [x, ẋ, θ, θ̇, z]，x_ref = 0，忽略限幅与采样） */
export function pidClosedLoop(A: number[][], B: number[][], g: PidGains): number[][] {
  // θ_ref = kpX(−x) − kdX ẋ ;  e = θ − θ_ref = θ + kpX x + kdX ẋ
  // F = kpTh e + kdTh θ̇ + kiTh z ;  ż = e
  const e = [g.kpX, g.kdX, 1, 0, 0];
  const Fg = [g.kpTh * e[0], g.kpTh * e[1], g.kpTh * e[2], g.kdTh, g.kiTh];
  const Acl: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const row = [...A[i], 0];
    for (let j = 0; j < 5; j++) row[j] += B[i][0] * Fg[j];
    Acl.push(row);
  }
  Acl.push(e);
  return Acl;
}
