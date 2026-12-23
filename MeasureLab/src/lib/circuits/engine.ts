/**
 * 时域仿真引擎：固定步长 RK4 积分（在激励断点处精确分段）+ 解析解跟踪 + 示波器滚动缓冲。
 */
import { cabs, carg } from '../math/complex';
import {
  type CircuitParams,
  type Outputs,
  type State,
  characteristics,
  dcSteady,
  outputs,
  phasors,
  rampFrom,
  zeroInput,
} from './model';
import { type SourceParams, type Segment, isPiecewiseLinear, segValue, segmentAt, segmentIndexAt, sourceValue } from './source';

export type Method = 'rk4' | 'exp';

/** 线性状态方程 dx/dt = A·x + B·vs 的系数 */
export interface LinearSystem {
  a00: number;
  a01: number;
  a10: number;
  a11: number;
  b0: number;
  b1: number;
}

export function linearSystem(p: CircuitParams): LinearSystem {
  const { R, L, C } = p;
  switch (p.topology) {
    case 'rc':
      return { a00: -1 / (R * C), a01: 0, a10: 0, a11: 0, b0: 1 / (R * C), b1: 0 };
    case 'rl':
      return { a00: 0, a01: 0, a10: 0, a11: -R / L, b0: 0, b1: 1 / L };
    case 'rlc':
      return { a00: 0, a01: 1 / C, a10: -1 / L, a11: -R / L, b0: 0, b1: 1 / L };
    case 'rlcp':
      return { a00: -1 / (R * C), a01: -1 / C, a10: 1 / L, a11: 0, b0: 1 / (R * C), b1: 0 };
  }
}

/** 经典四阶 Runge–Kutta 单步（原地更新，无内存分配） */
export function rk4Linear(S: LinearSystem, x: number[], t: number, h: number, vs: (t: number) => number): void {
  const v1 = vs(t);
  const v2 = vs(t + h / 2);
  const v4 = vs(t + h);
  const x0 = x[0];
  const x1 = x[1];
  const k10 = S.a00 * x0 + S.a01 * x1 + S.b0 * v1;
  const k11 = S.a10 * x0 + S.a11 * x1 + S.b1 * v1;
  let y0 = x0 + (h / 2) * k10;
  let y1 = x1 + (h / 2) * k11;
  const k20 = S.a00 * y0 + S.a01 * y1 + S.b0 * v2;
  const k21 = S.a10 * y0 + S.a11 * y1 + S.b1 * v2;
  y0 = x0 + (h / 2) * k20;
  y1 = x1 + (h / 2) * k21;
  const k30 = S.a00 * y0 + S.a01 * y1 + S.b0 * v2;
  const k31 = S.a10 * y0 + S.a11 * y1 + S.b1 * v2;
  y0 = x0 + h * k30;
  y1 = x1 + h * k31;
  const k40 = S.a00 * y0 + S.a01 * y1 + S.b0 * v4;
  const k41 = S.a10 * y0 + S.a11 * y1 + S.b1 * v4;
  x[0] = x0 + (h / 6) * (k10 + 2 * k20 + 2 * k30 + k40);
  x[1] = x1 + (h / 6) * (k11 + 2 * k21 + 2 * k31 + k41);
}

/** 指数积分单步（刚性回退）：步内把输入视为线性函数，使用精确解 */
function expStep(p: CircuitParams, x: number[], t: number, h: number, vs: (t: number) => number): void {
  const a = vs(t);
  const b = (vs(t + h) - a) / h;
  const r = rampFrom(p, a, b, x, h);
  x[0] = r[0];
  x[1] = r[1];
}

/**
 * 选择积分步长：h ≤ 采样间隔、h·|λ|max ≤ 0.02（精度）、正弦每周期 ≥ 200 步；
 * 若受步数上限约束导致 h·|λ|max 超过 RK4 稳定域，则回退为指数积分。
 */
export function chooseStep(p: CircuitParams, src: SourceParams, dtSample: number): { h: number; method: Method } {
  const ch = characteristics(p);
  let h = dtSample;
  if (ch.lambdaMax > 0 && Number.isFinite(ch.lambdaMax)) h = Math.min(h, 0.02 / ch.lambdaMax);
  if (src.type !== 'step') h = Math.min(h, 1 / (src.freq * 200));
  const hMin = dtSample / 4000;
  if (h < hMin) h = hMin;
  const method: Method = h * ch.lambdaMax > 2.0 ? 'exp' : 'rk4';
  return { h, method };
}

/** 从 t 积分到 tTarget（原地更新 x），返回终止时刻 */
export function integrateTo(
  p: CircuitParams,
  S: LinearSystem,
  src: SourceParams,
  x: number[],
  t: number,
  tTarget: number,
  h: number,
  method: Method,
): number {
  const piecewise = isPiecewiseLinear(src);
  const sine = (tt: number) => sourceValue(src, tt);
  let guard = 0;
  while (t < tTarget && guard++ < 1e7) {
    let tEnd = tTarget;
    let vs = sine;
    if (piecewise) {
      const seg: Segment = segmentAt(src, segmentIndexAt(src, t));
      if (seg.t1 < tEnd) tEnd = seg.t1;
      // 段内使用该段的线性表达式，避免在断点处取到下一段的值
      vs = (tt: number) => segValue(seg, tt);
    }
    const span = tEnd - t;
    if (span <= 0) {
      t = tEnd;
      continue;
    }
    const n = Math.max(1, Math.ceil(span / h - 1e-9));
    const hh = span / n;
    const t0 = t;
    for (let k = 0; k < n; k++) {
      const tk = t0 + k * hh;
      if (method === 'rk4') rk4Linear(S, x, tk, hh, vs);
      else expStep(p, x, tk, hh, vs);
    }
    t = tEnd;
  }
  return t;
}

/* ------------------------------- 解析解跟踪器 ------------------------------- */

/**
 * 按时间单调前进地计算解析解：
 *  - 分段线性激励：在每个断点用精确解拼接（阶跃、方波、脉冲、三角波均严格成立）
 *  - 正弦激励：正弦稳态（相量法）+ 零输入暂态
 */
export class AnalyticTracker {
  private t0 = 0;
  private x0: State = [0, 0];
  private m = 0;
  private ssC = { mag: 0, arg: 0 };
  private ssL = { mag: 0, arg: 0 };
  ok = true;

  constructor(
    private p: CircuitParams,
    private src: SourceParams,
  ) {}

  reset(t: number, x: ArrayLike<number>, p: CircuitParams = this.p, src: SourceParams = this.src) {
    this.p = p;
    this.src = src;
    this.t0 = t;
    this.x0 = [x[0], x[1]];
    this.ok = true;
    if (isPiecewiseLinear(src)) this.m = segmentIndexAt(src, t);
    else {
      const ph = phasors(p, 2 * Math.PI * src.freq);
      this.ssC = { mag: cabs(ph.VC) * src.amp, arg: carg(ph.VC) };
      this.ssL = { mag: cabs(ph.IL) * src.amp, arg: carg(ph.IL) };
      this.ok = Number.isFinite(this.ssC.mag) && Number.isFinite(this.ssL.mag);
    }
  }

  private sineSS(t: number): State {
    const w = 2 * Math.PI * this.src.freq;
    return [this.ssC.mag * Math.sin(w * t + this.ssC.arg), this.ssL.mag * Math.sin(w * t + this.ssL.arg)];
  }

  /** t 必须单调不减 */
  at(t: number): State {
    const { p, src } = this;
    if (!this.ok) return [NaN, NaN];
    if (!isPiecewiseLinear(src)) {
      const s0 = this.sineSS(this.t0);
      const z = zeroInput(p, [this.x0[0] - s0[0], this.x0[1] - s0[1]], t - this.t0);
      const s = this.sineSS(t);
      return [s[0] + z[0], s[1] + z[1]];
    }
    let seg = segmentAt(src, this.m);
    let guard = 0;
    while (seg.t1 <= t && guard++ < 1e7) {
      this.x0 = rampFrom(p, segValue(seg, this.t0), seg.b, this.x0, seg.t1 - this.t0);
      this.t0 = seg.t1;
      this.m++;
      seg = segmentAt(src, this.m);
    }
    return rampFrom(p, segValue(seg, this.t0), seg.b, this.x0, t - this.t0);
  }
}

/* ------------------------------- 示波器引擎 ------------------------------- */

export const CHANNELS = ['t', 'vs', 'vR', 'vL', 'vC', 'i', 'iL', 'iC', 'iR', 'wC', 'wL', 'pS', 'pR', 'avR', 'avL', 'avC', 'ai', 'aiL'] as const;
export type Channel = (typeof CHANNELS)[number];
export type SeriesData = Record<Channel, Float64Array>;

/**
 * 实时仿真引擎：数值状态 x 以固定采样间隔 dtS = Tw/N 输出到环形缓冲区，
 * 每个采样点同时记录解析解，用于误差对照。
 */
export class CircuitEngine {
  p: CircuitParams;
  src: SourceParams;
  /** 当前数值状态所在时刻 */
  t = 0;
  /** 虚拟时钟（可超前 t 不足一个采样间隔） */
  clock = 0;
  x: number[] = [0, 0];
  Tw: number;
  readonly N: number;
  dtS: number;
  h = 0;
  method: Method = 'rk4';
  last: Outputs;
  lastA: Outputs | null = null;
  private k = 0;
  private sys: LinearSystem;
  private tracker: AnalyticTracker;
  private buf: SeriesData;
  private head = 0;
  private count = 0;
  private readonly cap: number;

  constructor(p: CircuitParams, src: SourceParams, Tw: number, N = 600, x0: ArrayLike<number> = [0, 0]) {
    this.p = p;
    this.src = src;
    this.Tw = Tw;
    this.N = N;
    this.dtS = Tw / N;
    this.cap = N + 1;
    this.sys = linearSystem(p);
    this.tracker = new AnalyticTracker(p, src);
    this.buf = Object.fromEntries(CHANNELS.map((c) => [c, new Float64Array(this.cap)])) as SeriesData;
    this.last = outputs(p, [0, 0], 0);
    this.reset(x0);
  }

  get analyticOk() {
    return this.tracker.ok;
  }

  private updateStep() {
    const r = chooseStep(this.p, this.src, this.dtS);
    this.h = r.h;
    this.method = r.method;
    this.sys = linearSystem(this.p);
  }

  private clear() {
    this.head = 0;
    this.count = 0;
  }

  /** 参数变化：保持状态连续（vC、iL 不能突变），解析解在当前时刻重新锚定 */
  configure(p: CircuitParams, src: SourceParams, Tw: number) {
    this.p = p;
    this.src = src;
    if (Tw !== this.Tw) {
      this.Tw = Tw;
      this.dtS = Tw / this.N;
      this.clear();
      this.k = Math.ceil(this.t / this.dtS - 1e-9);
      this.clock = this.t;
    }
    this.updateStep();
    this.tracker.reset(this.t, this.x, p, src);
    this.last = outputs(p, this.x, sourceValue(src, this.t));
  }

  reset(x0: ArrayLike<number> = [0, 0]) {
    this.t = 0;
    this.clock = 0;
    this.x = [x0[0], x0[1]];
    this.clear();
    this.updateStep();
    this.tracker.reset(0, this.x, this.p, this.src);
    this.k = 0;
    this.push(0);
    this.k = 1;
  }

  /** 推进虚拟时间 dtSim；tLimit 为单次模式的终止时刻。返回新增采样数 */
  advance(dtSim: number, tLimit = Infinity, maxSamples = 100000): number {
    this.clock = Math.min(this.clock + dtSim, tLimit);
    let n = 0;
    const tol = this.dtS * 1e-9;
    while (this.k * this.dtS <= this.clock + tol && n < maxSamples) {
      const ts = this.k * this.dtS;
      integrateTo(this.p, this.sys, this.src, this.x, this.t, ts, this.h, this.method);
      this.t = ts;
      this.push(ts);
      this.k++;
      n++;
    }
    if (n >= maxSamples) this.clock = this.t;
    return n;
  }

  private push(ts: number) {
    const vs = sourceValue(this.src, ts);
    const o = outputs(this.p, this.x, vs);
    const xa = this.tracker.at(ts);
    const oa = this.tracker.ok ? outputs(this.p, xa, vs) : null;
    const b = this.buf;
    const j = this.head;
    b.t[j] = ts;
    b.vs[j] = vs;
    b.vR[j] = o.vR;
    b.vL[j] = o.vL;
    b.vC[j] = o.vC;
    b.i[j] = o.i;
    b.iL[j] = o.iL;
    b.iC[j] = o.iC;
    b.iR[j] = o.iR;
    b.wC[j] = o.wC;
    b.wL[j] = o.wL;
    b.pS[j] = o.pS;
    b.pR[j] = o.pR;
    b.avR[j] = oa ? oa.vR : NaN;
    b.avL[j] = oa ? oa.vL : NaN;
    b.avC[j] = oa ? oa.vC : NaN;
    b.ai[j] = oa ? oa.i : NaN;
    b.aiL[j] = oa ? oa.iL : NaN;
    this.head = (j + 1) % this.cap;
    this.count = Math.min(this.count + 1, this.cap);
    this.last = o;
    this.lastA = oa;
  }

  get length() {
    return this.count;
  }

  /** 按时间顺序拷贝缓冲区 */
  series(): SeriesData {
    const n = this.count;
    const start = (this.head - n + this.cap) % this.cap;
    const out = {} as SeriesData;
    for (const c of CHANNELS) {
      const src = this.buf[c];
      const dst = new Float64Array(n);
      for (let i = 0; i < n; i++) dst[i] = src[(start + i) % this.cap];
      out[c] = dst;
    }
    return out;
  }
}

/** 离线仿真：从 x0 出发仿真到 tEnd，返回 n+1 个等间隔采样（含解析解） */
export function simulate(p: CircuitParams, src: SourceParams, x0: ArrayLike<number>, tEnd: number, n = 1000): SeriesData & { method: Method; h: number } {
  const e = new CircuitEngine(p, src, tEnd, n, x0);
  e.advance(tEnd, tEnd, Infinity);
  return Object.assign(e.series(), { method: e.method, h: e.h });
}

/* ------------------------------- 测量工具 ------------------------------- */

/** 归一化最大误差 max|a − b| / max|b| */
export function maxNormError(num: ArrayLike<number>, ana: ArrayLike<number>): number {
  let e = 0;
  let m = 0;
  for (let i = 0; i < num.length; i++) {
    if (!Number.isFinite(ana[i])) continue;
    e = Math.max(e, Math.abs(num[i] - ana[i]));
    m = Math.max(m, Math.abs(ana[i]));
  }
  return m > 0 ? e / m : e;
}

export function rmsOf(a: ArrayLike<number>, i0 = 0, i1 = a.length): number {
  let s = 0;
  const n = i1 - i0;
  if (n <= 0) return 0;
  for (let i = i0; i < i1; i++) s += a[i] * a[i];
  return Math.sqrt(s / n);
}

export function meanOf(a: ArrayLike<number>, i0 = 0, i1 = a.length): number {
  let s = 0;
  const n = i1 - i0;
  if (n <= 0) return 0;
  for (let i = i0; i < i1; i++) s += a[i];
  return s / n;
}

/** 窗口内最后若干个完整周期对应的下标区间（用于有效值、平均功率） */
export function wholePeriodRange(t: ArrayLike<number>, freq: number | null): [number, number] {
  const n = t.length;
  if (n < 2 || !freq) return [0, n];
  const span = t[n - 1] - t[0];
  const periods = Math.floor(span * freq + 1e-9);
  if (periods < 1) return [0, n];
  const dt = (t[n - 1] - t[0]) / (n - 1);
  const m = Math.round(periods / freq / dt);
  return [Math.max(0, n - 1 - m), n - 1];
}

/** 阶跃响应基准测量（零初始状态，E 阶跃） */
export interface StepMeasure {
  /** 关键状态名：一阶 RC/串联 RLC 为 vC，RL/并联 RLC 为 iL */
  key: 'vC' | 'iL';
  final: number;
  /** 实测超调量（比例） */
  overshoot: number;
  /** 实测峰值时间 */
  tPeak: number;
  /** 首次达到 63.2% 稳态值的时刻（一阶即 τ） */
  t632: number;
  /** 10%→90% 上升时间 */
  tRise: number;
  /** RK4 与解析解归一化最大误差 */
  maxErr: number;
  method: Method;
  h: number;
}

function firstCross(t: ArrayLike<number>, y: ArrayLike<number>, level: number): number {
  for (let i = 1; i < y.length; i++) {
    if ((y[i - 1] - level) * (y[i] - level) <= 0 && y[i] !== y[i - 1]) {
      return t[i - 1] + ((level - y[i - 1]) / (y[i] - y[i - 1])) * (t[i] - t[i - 1]);
    }
  }
  return NaN;
}

export function stepMeasure(p: CircuitParams, E: number, Tw: number, n = 2000): StepMeasure {
  const r = simulate(p, { type: 'step', amp: E, freq: 1, duty: 0.5, on: true }, [0, 0], Tw, n);
  const key: 'vC' | 'iL' = p.topology === 'rc' || p.topology === 'rlc' ? 'vC' : 'iL';
  const final = dcSteady(p, E)[key === 'vC' ? 0 : 1];
  const y = key === 'vC' ? r.vC : r.iL;
  const ya = key === 'vC' ? r.avC : r.aiL;
  let pk = -Infinity;
  let ipk = 0;
  for (let i = 0; i < y.length; i++)
    if (y[i] > pk) {
      pk = y[i];
      ipk = i;
    }
  // 抛物线插值细化峰值
  let tPeak = r.t[ipk];
  let peak = pk;
  if (ipk > 0 && ipk < y.length - 1) {
    const a = y[ipk - 1];
    const c = y[ipk + 1];
    const den = a - 2 * pk + c;
    if (den < 0) {
      const d = (0.5 * (a - c)) / den;
      tPeak = r.t[ipk] + d * (r.t[1] - r.t[0]);
      peak = pk - 0.25 * (a - c) * d;
    }
  }
  const os = final !== 0 ? (peak - final) / final : 0;
  return {
    key,
    final,
    overshoot: os > 1e-9 ? os : 0,
    tPeak: os > 1e-9 ? tPeak : NaN,
    t632: firstCross(r.t, y, (1 - Math.exp(-1)) * final),
    tRise: firstCross(r.t, y, 0.9 * final) - firstCross(r.t, y, 0.1 * final),
    maxErr: maxNormError(y, ya),
    method: r.method,
    h: r.h,
  };
}

/** 自动时间窗：阶跃覆盖完整暂态；周期激励显示约 4 个周期 */
export function autoWindow(p: CircuitParams, src: SourceParams): number {
  const ch = characteristics(p);
  let tr: number;
  if (ch.order === 1) tr = 6 * ch.tau;
  else if (ch.damping === 'lossless') tr = (6 * 2 * Math.PI) / ch.w0;
  else if (ch.damping === 'under') {
    const Td = (2 * Math.PI) / ch.wd;
    tr = Math.max(2.5 * Td, Math.min(1.25 * ch.tSettle, 15 * Td));
  } else tr = 1.25 * ch.tSettle;
  if (src.type === 'step') return tr;
  return 4 / src.freq;
}
