/**
 * 离散 PID 控制器、阶跃性能指标、继电反馈自整定与经验整定公式。
 * 全部为纯 TypeScript 数值内核，不依赖 React/DOM。
 */
import { PlantSim, substepFor, type PlantModel } from './plants';

/* ================================ PID 控制器 ================================ */

export type PidForm = 'parallel' | 'standard';
export type AntiWindup = 'none' | 'clamping' | 'backcalc';
export type PidType = 'P' | 'I' | 'PI' | 'PD' | 'PID';

export interface PidConfig {
  /** 并联形式（Kp、Ki、Kd）或标准形式（Kp、Ti、Td） */
  form: PidForm;
  /** 控制器结构（启用哪些环节） */
  type: PidType;
  Kp: number;
  /** 并联形式积分增益 Ki (1/s) */
  Ki: number;
  /** 并联形式微分增益 Kd (s) */
  Kd: number;
  /** 标准形式积分时间 Ti (s) */
  Ti: number;
  /** 标准形式微分时间 Td (s) */
  Td: number;
  /** 微分滤波系数 N：Tf = Td / N */
  N: number;
  /** 比例项设定值加权 b：P = Kp (b·r − y) */
  b: number;
  /** 微分先行：对测量值求微分（c = 0），否则对误差求微分（c = 1） */
  derivOnMeasurement: boolean;
  uMin: number;
  uMax: number;
  antiWindup: AntiWindup;
  /** 反算跟踪时间常数 Tt (s)，≤0 表示自动取 √(Ti·Td) 或 Ti */
  Tt: number;
  /** 采样周期 Ts (s) */
  Ts: number;
}

export const DEFAULT_PID: PidConfig = {
  form: 'standard',
  type: 'PID',
  Kp: 1,
  Ki: 0.5,
  Kd: 0.1,
  Ti: 2,
  Td: 0.1,
  N: 10,
  b: 1,
  derivOnMeasurement: true,
  uMin: -10,
  uMax: 10,
  antiWindup: 'backcalc',
  Tt: 0,
  Ts: 0.02,
};

export interface EffectiveGains {
  kp: number;
  ki: number;
  kd: number;
  /** 微分滤波时间常数 Tf (s) */
  Tf: number;
  /** 反算跟踪时间常数 Tt (s) */
  Tt: number;
  /** 等效积分时间、微分时间 */
  Ti: number;
  Td: number;
}

/** 将任一形式的参数换算为并联增益（已按控制器结构屏蔽未启用环节） */
export function effectiveGains(c: PidConfig): EffectiveGains {
  const useP = c.type.includes('P');
  const useI = c.type.includes('I');
  const useD = c.type.includes('D');
  let kp: number;
  let ki: number;
  let kd: number;
  if (c.form === 'standard') {
    kp = c.Kp;
    ki = c.Ti > 0 && Number.isFinite(c.Ti) ? c.Kp / c.Ti : 0;
    kd = c.Kp * c.Td;
  } else {
    kp = c.Kp;
    ki = c.Ki;
    kd = c.Kd;
  }
  const Td = kp > 0 ? kd / kp : kd;
  if (!useI) ki = 0;
  if (!useD) kd = 0;
  const Ti = ki > 0 && kp > 0 ? kp / ki : Infinity;
  const TdEff = useD ? Td : 0;
  const Tf = useD && c.N > 0 ? TdEff / c.N : 0;
  if (!useP) kp = 0;
  let Tt = c.Tt;
  if (!(Tt > 0)) {
    if (Number.isFinite(Ti)) Tt = TdEff > 0 ? Math.sqrt(Ti * TdEff) : Ti;
    else Tt = ki > 0 ? Math.max(c.Ts, 1 / Math.max(ki, 1e-12)) : 1;
  }
  return { kp, ki, kd, Tf, Tt, Ti, Td: TdEff };
}

export interface PidOutput {
  /** 限幅后的控制量 */
  u: number;
  /** 限幅前的控制量 */
  v: number;
  p: number;
  i: number;
  d: number;
  /** 饱和方向：1 上限，-1 下限，0 未饱和 */
  sat: number;
}

/**
 * 位置式离散 PID：
 *   P_k = Kp (b r_k − y_k)
 *   D_k = Tf/(Tf+Ts) D_{k−1} + Kd/(Tf+Ts) (e_d,k − e_d,k−1)      （后向差分，e_d = c·r − y）
 *   v_k = P_k + I_k + D_k，u_k = sat(v_k)
 *   I_{k+1} = I_k + Ki Ts e_k [+ (Ts/Tt)(u_k − v_k)]               （前向欧拉 + 抗饱和）
 */
export class PidController {
  cfg: PidConfig;
  I = 0;
  D = 0;
  private edPrev = NaN;
  private g: EffectiveGains;

  constructor(cfg: PidConfig) {
    this.cfg = { ...cfg };
    this.g = effectiveGains(this.cfg);
  }

  get gains() {
    return this.g;
  }

  /**
   * 更新参数。传入当前 r、y 时执行无扰切换：调整积分项使控制量不因比例增益或 b 改变而跳变。
   */
  setConfig(cfg: PidConfig, bumpless?: { r: number; y: number }) {
    const old = this.g;
    const oldB = this.cfg.b;
    this.cfg = { ...cfg };
    this.g = effectiveGains(this.cfg);
    if (this.g.ki === 0) this.I = 0;
    else if (bumpless && old.ki !== 0) {
      this.I += old.kp * (oldB * bumpless.r - bumpless.y) - this.g.kp * (this.cfg.b * bumpless.r - bumpless.y);
    }
    if (this.g.kd === 0) this.D = 0;
  }

  reset(I0 = 0) {
    this.I = I0;
    this.D = 0;
    this.edPrev = NaN;
  }

  /** 跟踪外部控制量（手动/继电 → 自动的无扰切换） */
  track(u: number, r: number, y: number) {
    const { kp } = this.g;
    this.D = 0;
    this.edPrev = this.cfg.derivOnMeasurement ? -y : r - y;
    this.I = this.g.ki !== 0 ? u - kp * (this.cfg.b * r - y) : 0;
  }

  update(r: number, y: number): PidOutput {
    const c = this.cfg;
    const { kp, ki, kd, Tf, Tt } = this.g;
    const Ts = c.Ts;
    const e = r - y;
    const P = kp * (c.b * r - y);
    const ed = c.derivOnMeasurement ? -y : e;
    if (Number.isNaN(this.edPrev)) this.edPrev = ed;
    if (kd !== 0) this.D = (Tf / (Tf + Ts)) * this.D + (kd / (Tf + Ts)) * (ed - this.edPrev);
    else this.D = 0;
    this.edPrev = ed;
    const Ik = this.I;
    const v = P + Ik + this.D;
    const u = Math.min(c.uMax, Math.max(c.uMin, v));
    const sat = v > c.uMax ? 1 : v < c.uMin ? -1 : 0;
    if (ki !== 0) {
      let dI = ki * Ts * e;
      if (c.antiWindup === 'clamping' && ((sat === 1 && dI > 0) || (sat === -1 && dI < 0))) dI = 0;
      if (c.antiWindup === 'backcalc') dI += Math.min(1, Ts / Tt) * (u - v);
      this.I += dI;
    }
    return { u, v, p: P, i: Ik, d: this.D, sat };
  }
}

/* ================================ 设定值发生器 ================================ */

export type SetpointMode = 'step' | 'square' | 'ramp';

export interface SetpointCfg {
  mode: SetpointMode;
  /** 阶跃模式下的设定值 */
  value: number;
  /** 方波/斜坡的低、高电平 */
  lo: number;
  hi: number;
  /** 方波/三角斜坡周期 (s) */
  period: number;
}

export function setpointAt(t: number, c: SetpointCfg): number {
  if (c.mode === 'step') return c.value;
  const P = Math.max(1e-9, c.period);
  const ph = ((t % P) + P) % P / P;
  if (c.mode === 'square') return ph < 0.5 ? c.hi : c.lo;
  return ph < 0.5 ? c.lo + (c.hi - c.lo) * 2 * ph : c.hi - (c.hi - c.lo) * (2 * ph - 1);
}

/* ================================ 阶跃性能指标 ================================ */

export interface StepInfo {
  /** 10%→90% 上升时间 (s) */
  riseTime: number;
  /** 超调量 (%) */
  overshoot: number;
  /** 调节时间（进入并保持在 ±band 误差带内），相对阶跃时刻 (s) */
  settlingTime: number;
  /** 峰值 */
  peak: number;
  /** 峰值时间 (s) */
  peakTime: number;
  yFinal: number;
}

function crossTime(t: ArrayLike<number>, s: (i: number) => number, level: number, n: number): number {
  if (s(0) >= level) return t[0];
  for (let i = 1; i < n; i++) {
    const a = s(i - 1);
    const b = s(i);
    if (a < level && b >= level) return t[i - 1] + ((level - a) / (b - a)) * (t[i] - t[i - 1]);
  }
  return NaN;
}

/** 由响应数据计算阶跃性能指标（与 MATLAB stepinfo 定义一致：以终值为基准） */
export function stepInfo(
  t: ArrayLike<number>,
  y: ArrayLike<number>,
  opts: { t0?: number; y0?: number; yFinal?: number; band?: number } = {},
): StepInfo {
  const n = Math.min(t.length, y.length);
  const nan: StepInfo = { riseTime: NaN, overshoot: NaN, settlingTime: NaN, peak: NaN, peakTime: NaN, yFinal: NaN };
  if (n < 2) return nan;
  const t0 = opts.t0 ?? t[0];
  const y0 = opts.y0 ?? y[0];
  const yf = opts.yFinal ?? y[n - 1];
  const band = opts.band ?? 0.02;
  const dy = yf - y0;
  if (Math.abs(dy) < 1e-12) return { ...nan, yFinal: yf };
  const s = (i: number) => (y[i] - y0) / dy;
  const t10 = crossTime(t, s, 0.1, n);
  const t90 = crossTime(t, s, 0.9, n);
  let iMax = 0;
  for (let i = 1; i < n; i++) if (s(i) > s(iMax)) iMax = i;
  const tol = band * Math.abs(dy);
  let last = -1;
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(y[i] - yf) > tol) {
      last = i;
      break;
    }
  }
  let settling: number;
  if (last === -1) settling = Math.max(0, t[0] - t0);
  else if (last === n - 1) settling = NaN;
  else {
    // 在 last 与 last+1 之间插值求进入误差带的时刻
    const a = Math.abs(y[last] - yf) - tol;
    const b = Math.abs(y[last + 1] - yf) - tol;
    const w = a / (a - b);
    settling = t[last] + w * (t[last + 1] - t[last]) - t0;
  }
  return {
    riseTime: t90 - t10,
    overshoot: Math.max(0, (s(iMax) - 1) * 100),
    settlingTime: settling,
    peak: y[iMax],
    peakTime: t[iMax] - t0,
    yFinal: yf,
  };
}

export interface LoopMetrics extends StepInfo {
  /** 稳态误差 r − y∞ */
  ess: number;
  iae: number;
  ise: number;
  itae: number;
  /** 是否已稳定（进入误差带且保持足够时间） */
  settled: boolean;
  /** 是否为阶跃类设定值（斜坡跟踪时阶跃指标无意义） */
  isStep: boolean;
  /** 距最近一次设定值阶跃的时间 (s) */
  elapsed: number;
}

/**
 * 在线性能分析器：每次设定值阶跃后重新开始，精确累加 IAE/ISE/ITAE（控制周期矩形积分），
 * 同时保存抽稀后的响应用于 stepInfo（终值取最近 5% 时段的平均值）。
 */
export class StepAnalyzer {
  t0 = 0;
  y0 = 0;
  r = 0;
  isStep = true;
  iae = 0;
  ise = 0;
  itae = 0;
  private ts: number[] = [];
  private ys: number[] = [];
  private stride = 1;
  private count = 0;
  private lastT = 0;
  private readonly cap: number;

  constructor(cap = 6000) {
    this.cap = cap;
  }

  start(t0: number, y0: number, r: number, isStep = true) {
    this.t0 = t0;
    this.y0 = y0;
    this.r = r;
    this.isStep = isStep;
    this.iae = this.ise = this.itae = 0;
    this.ts = [t0];
    this.ys = [y0];
    this.stride = 1;
    this.count = 0;
    this.lastT = t0;
  }

  push(t: number, y: number, r: number) {
    const dt = t - this.lastT;
    this.lastT = t;
    this.r = r;
    const e = r - y;
    const ae = Math.abs(e);
    this.iae += ae * dt;
    this.ise += e * e * dt;
    this.itae += (t - this.t0) * ae * dt;
    if (++this.count % this.stride === 0) {
      this.ts.push(t);
      this.ys.push(y);
      if (this.ts.length > this.cap) {
        this.ts = this.ts.filter((_, i) => i % 2 === 0);
        this.ys = this.ys.filter((_, i) => i % 2 === 0);
        this.stride *= 2;
      }
    }
  }

  /** 最近一次阶跃以来的响应（抽稀后），时间相对阶跃时刻 */
  response(): { t: number[]; y: number[] } {
    return { t: this.ts.map((v) => v - this.t0), y: this.ys.slice() };
  }

  metrics(band = 0.02): LoopMetrics {
    const n = this.ts.length;
    const elapsed = this.lastT - this.t0;
    const base = { iae: this.iae, ise: this.ise, itae: this.itae, isStep: this.isStep, elapsed };
    const empty: LoopMetrics = {
      riseTime: NaN, overshoot: NaN, settlingTime: NaN, peak: NaN, peakTime: NaN, yFinal: NaN, ess: NaN, settled: false, ...base,
    };
    if (n < 4 || elapsed <= 0) return empty;
    const tCut = this.lastT - Math.max(0.05 * elapsed, 0);
    let s = 0;
    let k = 0;
    for (let i = n - 1; i >= 0 && (this.ts[i] >= tCut || k < 3); i--) {
      s += this.ys[i];
      k++;
    }
    const yFinal = s / k;
    const ess = this.r - yFinal;
    if (!this.isStep) return { ...empty, yFinal, ess };
    const info = stepInfo(this.ts, this.ys, { t0: this.t0, y0: this.y0, yFinal, band });
    const settled = Number.isFinite(info.settlingTime) && elapsed - info.settlingTime >= 0.15 * elapsed && Math.abs(yFinal - this.y0) > 1e-9;
    return { ...info, ess, settled, ...base };
  }
}

/* ================================ 继电反馈自整定 ================================ */

export interface RelayConfig {
  /** 继电幅值 d */
  d: number;
  /** 滞环宽度 ε（防止噪声引起抖动） */
  hysteresis: number;
  /** 继电中心偏置 u0（工作点控制量） */
  bias: number;
  uMin: number;
  uMax: number;
  /** 忽略的起始周期数 */
  skip?: number;
  /** 用于平均的周期数 */
  cycles?: number;
  /** 最多周期数 */
  maxCycles?: number;
}

export interface RelayResult {
  /** 临界增益 Ku = 4d / (π a) */
  Ku: number;
  /** 临界周期 Pu (s) */
  Pu: number;
  /** 输出振荡（基波）幅值 a */
  a: number;
  /** 实际有效继电幅值 */
  d: number;
  periods: number[];
}

/**
 * Åström–Hägglund 继电反馈实验：u = u0 ± d（带滞环），对象进入极限环振荡，
 * 由描述函数法：Ku ≈ 4d / (π a)，Pu = 振荡周期。a 取输出在一个完整周期内的基波幅值。
 */
export class RelayTuner {
  cfg: Required<RelayConfig>;
  high = true;
  done = false;
  result: RelayResult | null = null;
  periods: number[] = [];
  private lastRise = NaN;
  private buf: { t: number[]; y: number[] } = { t: [], y: [] };
  private amps: number[] = [];
  private started = false;

  constructor(cfg: RelayConfig) {
    this.cfg = { skip: 3, cycles: 3, maxCycles: 16, ...cfg };
  }

  get uHigh() {
    return Math.min(this.cfg.uMax, this.cfg.bias + this.cfg.d);
  }
  get uLow() {
    return Math.max(this.cfg.uMin, this.cfg.bias - this.cfg.d);
  }

  get cycleCount() {
    return this.periods.length;
  }

  /** 输入采样时刻 t、设定值 r 和测量值 y，返回继电输出 */
  update(t: number, r: number, y: number): number {
    const e = r - y;
    const eps = this.cfg.hysteresis;
    if (!this.started) {
      this.started = true;
      this.high = e >= 0;
    }
    if (!this.done) {
      this.buf.t.push(t);
      this.buf.y.push(y);
      if (this.high && e < -eps) this.high = false;
      else if (!this.high && e > eps) {
        this.high = true;
        // 上升切换：一个完整周期结束
        if (!Number.isNaN(this.lastRise)) {
          const P = t - this.lastRise;
          this.periods.push(P);
          this.amps.push(fundamentalAmp(this.buf.t, this.buf.y, this.lastRise, P));
        }
        this.lastRise = t;
        this.buf = { t: [t], y: [y] };
        this.checkDone();
      }
    }
    return this.high ? this.uHigh : this.uLow;
  }

  private checkDone() {
    const { skip, cycles, maxCycles } = this.cfg;
    const n = this.periods.length;
    if (n < skip + cycles) return;
    const ps = this.periods.slice(n - cycles);
    const as = this.amps.slice(n - cycles);
    const pm = ps.reduce((a, b) => a + b, 0) / cycles;
    const am = as.reduce((a, b) => a + b, 0) / cycles;
    const consistent = ps.every((p) => Math.abs(p - pm) < 0.01 * pm) && as.every((a) => Math.abs(a - am) < 0.015 * am);
    if (consistent || n >= maxCycles) {
      const dEff = (this.uHigh - this.uLow) / 2;
      const eps = this.cfg.hysteresis;
      const aEff = Math.sqrt(Math.max(am * am - eps * eps, 1e-30));
      this.done = true;
      this.result = { Ku: (4 * dEff) / (Math.PI * aEff), Pu: pm, a: am, d: dEff, periods: this.periods.slice() };
    }
  }
}

/** 一个周期内信号的基波幅值：a₁ = (2/P)|∫ y e^{−jωt} dt|（梯形积分） */
export function fundamentalAmp(t: number[], y: number[], tStart: number, P: number): number {
  const w = (2 * Math.PI) / P;
  let c = 0;
  let s = 0;
  for (let i = 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1];
    const ta = t[i - 1] - tStart;
    const tb = t[i] - tStart;
    c += 0.5 * dt * (y[i - 1] * Math.cos(w * ta) + y[i] * Math.cos(w * tb));
    s += 0.5 * dt * (y[i - 1] * Math.sin(w * ta) + y[i] * Math.sin(w * tb));
  }
  return (2 / P) * Math.hypot(c, s);
}

/* ================================ 经验整定公式 ================================ */

export interface TuningResult {
  Kp: number;
  /** 积分时间 (s)，Infinity 表示无积分 */
  Ti: number;
  /** 微分时间 (s) */
  Td: number;
}

export type TuneType = 'P' | 'PI' | 'PID';

/** Ziegler–Nichols 临界比例度法 */
export function znUltimate(Ku: number, Pu: number, type: TuneType = 'PID'): TuningResult {
  if (type === 'P') return { Kp: 0.5 * Ku, Ti: Infinity, Td: 0 };
  if (type === 'PI') return { Kp: 0.45 * Ku, Ti: Pu / 1.2, Td: 0 };
  return { Kp: 0.6 * Ku, Ti: Pu / 2, Td: Pu / 8 };
}

/** Ziegler–Nichols 阶跃响应法（一阶滞后模型 K、T、L） */
export function znStep(K: number, T: number, L: number, type: TuneType = 'PID'): TuningResult {
  const a = T / (K * L);
  if (type === 'P') return { Kp: a, Ti: Infinity, Td: 0 };
  if (type === 'PI') return { Kp: 0.9 * a, Ti: L / 0.3, Td: 0 };
  return { Kp: 1.2 * a, Ti: 2 * L, Td: 0.5 * L };
}

/** Cohen–Coon 整定公式（一阶滞后模型 K、T、L） */
export function cohenCoon(K: number, T: number, L: number, type: TuneType = 'PID'): TuningResult {
  const r = L / T;
  const a = T / (K * L);
  if (type === 'P') return { Kp: a * (1 + r / 3), Ti: Infinity, Td: 0 };
  if (type === 'PI') return { Kp: a * (0.9 + r / 12), Ti: (L * (30 + 3 * r)) / (9 + 20 * r), Td: 0 };
  return { Kp: a * (4 / 3 + r / 4), Ti: (L * (32 + 6 * r)) / (13 + 8 * r), Td: (4 * L) / (11 + 2 * r) };
}

/* ================================ 闭环仿真（离线） ================================ */

export interface LoopTrace {
  t: number[];
  r: number[];
  y: number[];
  u: number[];
  e: number[];
  p: number[];
  i: number[];
  d: number[];
}

/**
 * 离线闭环仿真：控制器每 Ts 执行一次（零阶保持），对象以整除 Ts 的子步 RK4 积分。
 * 记录每个采样时刻的数据。
 */
export function simulateLoop(opts: {
  model: PlantModel;
  pid: PidConfig;
  r: number | ((t: number) => number);
  tEnd: number;
  d?: (t: number) => number;
  h?: number;
  u0?: number;
}): LoopTrace {
  const { model, pid, tEnd } = opts;
  const Ts = pid.Ts;
  const h = opts.h ?? substepFor(Ts, model.maxStep);
  const sub = Math.round(Ts / h);
  const sim = new PlantSim(model, h, opts.u0 ?? 0);
  const ctl = new PidController(pid);
  const rf = typeof opts.r === 'number' ? () => opts.r as number : opts.r;
  const df = opts.d ?? (() => 0);
  const out: LoopTrace = { t: [], r: [], y: [], u: [], e: [], p: [], i: [], d: [] };
  const N = Math.round(tEnd / Ts);
  for (let k = 0; k <= N; k++) {
    const t = k * Ts;
    const r = rf(t);
    const y = sim.y;
    const o = ctl.update(r, y);
    out.t.push(t);
    out.r.push(r);
    out.y.push(y);
    out.u.push(o.u);
    out.e.push(r - y);
    out.p.push(o.p);
    out.i.push(o.i);
    out.d.push(o.d);
    if (k === N) break;
    for (let j = 0; j < sub; j++) sim.step(o.u, df(t + j * h));
  }
  return out;
}

/** 离线继电反馈实验，返回 Ku、Pu */
export function relayAutotune(opts: {
  model: PlantModel;
  r: number;
  d: number;
  hysteresis?: number;
  bias?: number;
  Ts: number;
  tMax: number;
  uMin?: number;
  uMax?: number;
}): RelayResult | null {
  const h = substepFor(opts.Ts, opts.model.maxStep);
  const sub = Math.round(opts.Ts / h);
  const sim = new PlantSim(opts.model, h, opts.bias ?? 0);
  const tuner = new RelayTuner({
    d: opts.d,
    hysteresis: opts.hysteresis ?? 0,
    bias: opts.bias ?? 0,
    uMin: opts.uMin ?? -Infinity,
    uMax: opts.uMax ?? Infinity,
  });
  const N = Math.round(opts.tMax / opts.Ts);
  for (let k = 0; k < N && !tuner.done; k++) {
    const u = tuner.update(k * opts.Ts, opts.r, sim.y);
    for (let j = 0; j < sub; j++) sim.step(u, 0);
  }
  return tuner.result;
}
