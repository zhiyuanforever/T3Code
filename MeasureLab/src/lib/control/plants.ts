/**
 * 被控对象（过程）模型 —— 以连续时间状态方程 ẋ = f(x, u, d) 描述，RK4 固定步长积分。
 *
 * 约定：
 *  - u 为执行器输入（各对象有各自的物理单位），d 为负载扰动，y = output(x) 为被控量。
 *  - 纯滞后 e^{-τs} 作用在执行器输入上，用环形缓冲实现（长度 n = round(τ/h)）。
 */
import { rk4Step } from '../math/ode';

export type PlantKind = 'fopdt' | 'second' | 'motor' | 'tank' | 'furnace';

export interface PlantModel {
  kind: string;
  /** 状态维数 */
  nx: number;
  /** 输入纯滞后 τ (s) */
  delay: number;
  /** 状态导数 ẋ = f(x, u, d)，u 为已经过滞后的执行器输入 */
  deriv(x: number[], u: number, d: number): number[];
  /** 被控量 y */
  output(x: number[]): number;
  /** 初始状态 */
  initialState(): number[];
  /** 物理约束（例如液位不能为负），积分后施加 */
  constrain?(x: number[]): number[];
  /** 推荐的最大积分步长 (s)，保证 RK4 稳定且精度足够 */
  maxStep: number;
}

export const G = 9.80665;

/* ------------------------------ 一阶惯性 + 纯滞后 ------------------------------ */

export interface FopdtParams {
  /** 静态增益 K */
  K: number;
  /** 时间常数 T (s) */
  T: number;
  /** 纯滞后 τ (s) */
  tau: number;
}

/** G(s) = K e^{-τs} / (Ts + 1)，扰动 d 叠加在对象输入端：T ẏ = −y + K (u(t−τ) + d) */
export function fopdtModel(p: FopdtParams): PlantModel {
  const T = Math.max(p.T, 1e-6);
  return {
    kind: 'fopdt',
    nx: 1,
    delay: Math.max(0, p.tau),
    deriv: (x, u, d) => [(p.K * (u + d) - x[0]) / T],
    output: (x) => x[0],
    initialState: () => [0],
    maxStep: Math.min(0.01, T / 50),
  };
}

/* ---------------------------------- 二阶系统 ---------------------------------- */

export interface SecondOrderParams {
  K: number;
  /** 无阻尼自然频率 ωn (rad/s) */
  wn: number;
  /** 阻尼比 ζ */
  zeta: number;
}

/** G(s) = K ωn² / (s² + 2ζωn s + ωn²)：ÿ = ωn²(K(u+d) − y) − 2ζωn ẏ */
export function secondOrderModel(p: SecondOrderParams): PlantModel {
  const wn = Math.max(p.wn, 1e-6);
  return {
    kind: 'second',
    nx: 2,
    delay: 0,
    deriv: (x, u, d) => [x[1], wn * wn * (p.K * (u + d) - x[0]) - 2 * p.zeta * wn * x[1]],
    output: (x) => x[0],
    initialState: () => [0, 0],
    maxStep: Math.min(0.005, 0.05 / wn),
  };
}

/* ---------------------------------- 直流电机 ---------------------------------- */

export interface MotorParams {
  /** 电枢电阻 R (Ω) */
  R: number;
  /** 电枢电感 L (H) */
  L: number;
  /** 转矩常数 Kt (N·m/A) */
  Kt: number;
  /** 反电动势常数 Ke (V·s/rad) */
  Ke: number;
  /** 转动惯量 J (kg·m²) */
  J: number;
  /** 粘滞摩擦系数 b (N·m·s/rad) */
  b: number;
  /** 被控量：转速 ω (rad/s) 或位置 θ (rad) */
  output: 'speed' | 'position';
}

/**
 * 电枢控制直流电机，状态 x = [i, ω, θ]：
 *   L di/dt = V − R i − Ke ω
 *   J dω/dt = Kt i − b ω − T_L      （扰动 d = 负载转矩 T_L）
 *   dθ/dt  = ω
 */
export function dcMotorModel(p: MotorParams): PlantModel {
  const tauE = p.L / p.R;
  const tauM = p.J / (p.b + (p.Kt * p.Ke) / p.R);
  return {
    kind: 'motor',
    nx: 3,
    delay: 0,
    deriv: (x, u, d) => [(u - p.R * x[0] - p.Ke * x[1]) / p.L, (p.Kt * x[0] - p.b * x[1] - d) / p.J, x[1]],
    output: p.output === 'position' ? (x) => x[2] : (x) => x[1],
    initialState: () => [0, 0, 0],
    maxStep: Math.min(0.002, Math.min(tauE, tauM) / 4),
  };
}

/** 电机稳态转速 ω = (Kt V − R T_L) / (R b + Kt Ke) */
export function motorSteadySpeed(p: Omit<MotorParams, 'output'>, V: number, TL = 0): number {
  return (p.Kt * V - p.R * TL) / (p.R * p.b + p.Kt * p.Ke);
}

/* ---------------------------------- 水箱液位 ---------------------------------- */

export interface TankParams {
  /** 水箱横截面积 A (m²) */
  A: number;
  /** 出水孔面积 a (m²) */
  a: number;
  /** 水箱高度 H (m)，超过即溢出 */
  Hmax: number;
  /** 初始液位 (m) */
  h0: number;
  /** 流量系数（理想孔口为 1） */
  cd?: number;
}

/** L/min → m³/s */
export const LPM = 1 / 60000;

/**
 * 重力出流水箱（Torricelli 定律）：
 *   A dh/dt = q_in − q_d − cd·a·√(2 g h)
 * u = q_in (L/min)，d = 额外泄漏/取水流量 (L/min)，y = h (cm)
 */
export function tankModel(p: TankParams): PlantModel {
  const cd = p.cd ?? 1;
  return {
    kind: 'tank',
    nx: 1,
    delay: 0,
    deriv: (x, u, d) => {
      const h = Math.max(0, x[0]);
      const qout = cd * p.a * Math.sqrt(2 * G * h);
      return [(Math.max(0, u) * LPM - d * LPM - qout) / p.A];
    },
    output: (x) => x[0] * 100,
    initialState: () => [Math.max(0, p.h0)],
    constrain: (x) => [Math.min(p.Hmax, Math.max(0, x[0]))],
    maxStep: 0.02,
  };
}

/** 水箱稳态液位 h = (q_in / (cd·a·√(2g)))²，q_in 单位 m³/s，返回 m */
export function tankSteadyLevel(qin: number, a: number, cd = 1): number {
  return (qin / (cd * a * Math.sqrt(2 * G))) ** 2;
}

/** 水箱在工作点 h0 处的线性化参数：K = dh/dq_in，T = A·dh/dq_out */
export function tankLinearized(p: TankParams, h0: number) {
  const cd = p.cd ?? 1;
  const qout = cd * p.a * Math.sqrt(2 * G * h0);
  // dq_out/dh = q_out / (2 h)
  const R = (2 * h0) / qout; // s/m²
  return { K: R, T: p.A * R };
}

/* --------------------------------- 加热炉温度 --------------------------------- */

export interface FurnaceParams {
  /** 热容 C (J/K) */
  C: number;
  /** 热阻 R (K/W) */
  Rth: number;
  /** 纯滞后 τ (s) */
  tau: number;
  /** 环境温度 Ta (°C) */
  Ta: number;
  /** 初始炉温 (°C)，默认等于环境温度 */
  T0?: number;
}

/**
 * 集总热容-热阻模型：C dT/dt = P(t−τ) − (T − Ta)/R − P_d
 * u = 加热功率 P (W)，d = 额外散热功率 (W)，y = T (°C)
 */
export function furnaceModel(p: FurnaceParams): PlantModel {
  const tauTh = p.C * p.Rth;
  return {
    kind: 'furnace',
    nx: 1,
    delay: Math.max(0, p.tau),
    deriv: (x, u, d) => [(Math.max(0, u) - d - (x[0] - p.Ta) / p.Rth) / p.C],
    output: (x) => x[0],
    initialState: () => [p.T0 ?? p.Ta],
    maxStep: Math.min(0.05, tauTh / 100),
  };
}

/* --------------------------------- 多容惯性对象 --------------------------------- */

/** n 个一阶惯性串联：G(s) = K / Π(T_i s + 1)，用于理论验证（如 1/(s+1)³） */
export function lagChainModel(K: number, Ts: number[], delay = 0): PlantModel {
  const n = Ts.length;
  return {
    kind: 'chain',
    nx: n,
    delay,
    deriv: (x, u, d) => {
      const dx = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        const inp = i === 0 ? K * (u + d) : x[i - 1];
        dx[i] = (inp - x[i]) / Ts[i];
      }
      return dx;
    },
    output: (x) => x[n - 1],
    initialState: () => new Array<number>(n).fill(0),
    maxStep: Math.min(0.01, Math.min(...Ts) / 50),
  };
}

/* ------------------------------ 理论临界增益 ------------------------------ */

/**
 * 一阶滞后对象 K e^{-Ls}/(Ts+1) 的临界增益与临界周期：
 * 相位条件 atan(ωT) + ωL = π，Ku = √(1+(ωT)²)/K，Pu = 2π/ω。L=0 时 Ku=∞。
 */
export function fopdtUltimate(K: number, T: number, L: number): { Ku: number; wu: number; Pu: number } {
  if (L <= 0) return { Ku: Infinity, wu: Infinity, Pu: 0 };
  let lo = 1e-9;
  let hi = Math.PI / L;
  for (let i = 0; i < 200; i++) {
    const m = 0.5 * (lo + hi);
    if (Math.atan(m * T) + m * L > Math.PI) hi = m;
    else lo = m;
  }
  const w = 0.5 * (lo + hi);
  return { Ku: Math.sqrt(1 + (w * T) ** 2) / Math.abs(K), wu: w, Pu: (2 * Math.PI) / w };
}

/* ------------------------------ 仿真器（含滞后缓冲） ------------------------------ */

/** 对象仿真器：固定步长 RK4 + 输入纯滞后环形缓冲；输入在每个子步内零阶保持 */
export class PlantSim {
  model: PlantModel;
  x: number[];
  h: number;
  t = 0;
  /** 当前实际作用在对象上的（滞后后的）输入 */
  uApplied = 0;
  private buf: Float64Array = new Float64Array(1);
  private n = 0;
  private idx = 0;

  constructor(model: PlantModel, h: number, u0 = 0) {
    this.model = model;
    this.h = h;
    this.x = model.initialState();
    this.reset(u0);
  }

  /** 恢复初始状态，滞后缓冲填充 u0 */
  reset(u0 = 0) {
    this.x = this.model.initialState();
    this.t = 0;
    this.n = Math.max(0, Math.round(this.model.delay / this.h));
    this.buf = new Float64Array(Math.max(1, this.n)).fill(u0);
    this.idx = 0;
    this.uApplied = u0;
  }

  get delaySamples() {
    return this.n;
  }

  /** 改变积分步长（滞后缓冲按时间重采样） */
  setStep(h: number) {
    if (Math.abs(h - this.h) < 1e-15) return;
    const oldH = this.h;
    this.h = h;
    this.resample(Math.max(0, Math.round(this.model.delay / h)), oldH);
  }

  /** 更换模型参数（状态维数相同则保留状态，实现参数在线调整） */
  setModel(model: PlantModel) {
    const keep = model.nx === this.model.nx;
    this.model = model;
    if (!keep) this.x = model.initialState();
    else if (model.constrain) this.x = model.constrain(this.x);
    this.resample(Math.max(0, Math.round(model.delay / this.h)), this.h);
  }

  private resample(newN: number, oldH: number) {
    const oldN = this.n;
    const old = this.buf;
    const nb = new Float64Array(Math.max(1, newN));
    for (let j = 0; j < newN; j++) {
      // 新缓冲第 j 个（j=0 最旧）对应 (newN − j)·h 之前写入的输入
      const ago = (newN - j) * this.h;
      if (oldN === 0) nb[j] = this.uApplied;
      else {
        const k = Math.min(oldN - 1, Math.max(0, Math.round(oldN - ago / oldH)));
        nb[j] = old[(this.idx + k) % oldN];
      }
    }
    if (newN === 0) nb[0] = this.uApplied;
    this.buf = nb;
    this.n = newN;
    this.idx = 0;
  }

  /** 前进一个积分步 h：u 为执行器指令，d 为扰动 */
  step(u: number, d = 0) {
    let ud = u;
    if (this.n > 0) {
      ud = this.buf[this.idx];
      this.buf[this.idx] = u;
      this.idx = (this.idx + 1) % this.n;
    }
    this.uApplied = ud;
    const m = this.model;
    let nx = rk4Step((_t, x) => m.deriv(x, ud, d), this.t, this.x, this.h);
    if (m.constrain) nx = m.constrain(nx);
    this.x = nx;
    this.t += this.h;
  }

  get y(): number {
    return this.model.output(this.x);
  }
}

/** 选择不超过 maxStep 且整除控制周期 Ts 的积分步长 */
export function substepFor(Ts: number, maxStep: number): number {
  const k = Math.max(1, Math.ceil(Ts / maxStep - 1e-9));
  return Ts / k;
}

/* ------------------------------ 阶跃响应辨识 ------------------------------ */

export interface StepTestResult {
  ok: boolean;
  reason?: string;
  K: number;
  T: number;
  L: number;
  y0: number;
  y1: number;
  t: number[];
  y: number[];
}

/**
 * 两点法（Smith 法）由阶跃响应辨识一阶滞后模型：
 *   t₁ = t(28.3%)，t₂ = t(63.2%)，T = 1.5 (t₂ − t₁)，L = t₂ − T，K = Δy/Δu
 * t 从阶跃时刻起算。
 */
export function identifyFopdt(t: ArrayLike<number>, y: ArrayLike<number>, du: number, y0 = y[0], y1 = y[y.length - 1]) {
  const dy = y1 - y0;
  const cross = (frac: number) => {
    const target = y0 + frac * dy;
    for (let i = 1; i < y.length; i++) {
      const a = (y[i - 1] - target) * Math.sign(dy);
      const b = (y[i] - target) * Math.sign(dy);
      if (a < 0 && b >= 0) {
        const w = a / (a - b);
        return t[i - 1] + w * (t[i] - t[i - 1]);
      }
    }
    return NaN;
  };
  const t1 = cross(0.283);
  const t2 = cross(0.632);
  const T = 1.5 * (t2 - t1);
  const L = Math.max(0, t2 - T);
  return { K: dy / du, T, L, t1, t2 };
}

/**
 * 离线开环阶跃试验：先以 u0 运行至稳态，再阶跃 Δu，记录响应直到重新稳定，并辨识 K、T、L。
 */
export function stepTest(model: PlantModel, u0: number, du: number, opts: { tMax?: number; h?: number } = {}): StepTestResult {
  const h = opts.h ?? model.maxStep;
  const tMax = opts.tMax ?? 20000;
  const sim = new PlantSim(model, h, u0);
  const minT = 2 * model.delay + 50 * h;
  // 1) 稳定阶段
  const ys: number[] = [sim.y];
  const runUntilSteady = (u: number, needChange: boolean, rec?: { t: number[]; y: number[] }) => {
    const start = sim.y;
    ys.length = 0;
    ys.push(start);
    let steps = 0;
    const maxSteps = Math.min(Math.ceil(tMax / h), 400000);
    while (steps < maxSteps) {
      sim.step(u, 0);
      steps++;
      const y = sim.y;
      ys.push(y);
      if (rec && (steps % 4 === 0 || steps < 4)) {
        rec.t.push(steps * h);
        rec.y.push(y);
      }
      if (steps % 50 === 0 && steps * h > minT) {
        const back = ys[Math.floor(steps * 0.8)];
        const total = Math.abs(y - start);
        const recent = Math.abs(y - back);
        const scale = Math.max(Math.abs(y), Math.abs(start), 1e-9);
        if (needChange) {
          if (total > 1e-9 * scale && recent < 0.002 * total) return true;
        } else if (recent <= 0.002 * total + 1e-9 * scale) return true;
      }
    }
    return false;
  };
  const settled0 = runUntilSteady(u0, false);
  if (!settled0) return { ok: false, reason: '初始工作点未能稳定（积分型或不稳定对象）', K: NaN, T: NaN, L: NaN, y0: sim.y, y1: NaN, t: [], y: [] };
  const y0 = sim.y;
  const rec = { t: [0], y: [y0] };
  const settled1 = runUntilSteady(u0 + du, true, rec);
  const y1 = sim.y;
  if (!settled1) return { ok: false, reason: '阶跃响应未能稳定（积分型或不稳定对象，不适用阶跃响应法）', K: NaN, T: NaN, L: NaN, y0, y1, t: rec.t, y: rec.y };
  const id = identifyFopdt(rec.t, rec.y, du, y0, y1);
  const ok = Number.isFinite(id.T) && id.T > 0;
  return { ok, reason: ok ? undefined : '无法从响应中确定 28.3% / 63.2% 时刻', K: id.K, T: id.T, L: id.L, y0, y1, t: rec.t, y: rec.y };
}
