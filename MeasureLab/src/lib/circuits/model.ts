/**
 * RC / RL / RLC 串联及 RLC 并联电路的物理模型（纯函数）。
 *
 * 统一状态向量 x = [vC, iL]（电容电压、电感电流），不存在的元件对应分量恒为 0。
 *  - RC 串联：  C·dvC/dt = (vs − vC)/R
 *  - RL 串联：  L·diL/dt = vs − R·iL
 *  - RLC 串联： C·dvC/dt = iL，L·diL/dt = vs − R·iL − vC
 *  - RLC 并联（电压源经 R 驱动 L∥C 谐振回路，等效诺顿电流源 vs/R 驱动 R∥L∥C）：
 *               C·dvC/dt = (vs − vC)/R − iL，L·diL/dt = vC
 */
import { type Complex, cx, cadd, cdiv, cmul, cscale, csub, cabs, carg, cconj, ONE, ZERO } from '../math/complex';

export type Topology = 'rc' | 'rl' | 'rlc' | 'rlcp';
export type OutputNode = 'R' | 'L' | 'C' | 'LC';
export type FilterKind = 'lowpass' | 'highpass' | 'bandpass' | 'bandstop';
export type Damping = 'first' | 'over' | 'critical' | 'under' | 'lossless';

export interface CircuitParams {
  topology: Topology;
  /** 电阻 Ω */
  R: number;
  /** 电感 H */
  L: number;
  /** 电容 F */
  C: number;
}

/** [vC (V), iL (A)] */
export type State = [number, number];

export const TOPOLOGY_LABELS: Record<Topology, string> = {
  rc: 'RC 串联',
  rl: 'RL 串联',
  rlc: 'RLC 串联',
  rlcp: 'RLC 并联',
};

export const FILTER_LABELS: Record<FilterKind, string> = {
  lowpass: '低通',
  highpass: '高通',
  bandpass: '带通',
  bandstop: '带阻',
};

export const DAMPING_LABELS: Record<Damping, string> = {
  first: '一阶系统',
  over: '过阻尼',
  critical: '临界阻尼',
  under: '欠阻尼',
  lossless: '无阻尼（等幅振荡）',
};

export interface OutputOption {
  value: OutputNode;
  label: string;
  /** 简写，如 v_C */
  short: string;
  kind: FilterKind;
}

export const OUTPUT_OPTIONS: Record<Topology, OutputOption[]> = {
  rc: [
    { value: 'C', label: '电容电压 vC（低通 / 积分）', short: 'vC', kind: 'lowpass' },
    { value: 'R', label: '电阻电压 vR（高通 / 微分）', short: 'vR', kind: 'highpass' },
  ],
  rl: [
    { value: 'R', label: '电阻电压 vR（低通）', short: 'vR', kind: 'lowpass' },
    { value: 'L', label: '电感电压 vL（高通）', short: 'vL', kind: 'highpass' },
  ],
  rlc: [
    { value: 'R', label: '电阻电压 vR（带通）', short: 'vR', kind: 'bandpass' },
    { value: 'C', label: '电容电压 vC（低通）', short: 'vC', kind: 'lowpass' },
    { value: 'L', label: '电感电压 vL（高通）', short: 'vL', kind: 'highpass' },
    { value: 'LC', label: 'L+C 串联电压 vL+vC（带阻）', short: 'vL+vC', kind: 'bandstop' },
  ],
  rlcp: [
    { value: 'C', label: '谐振回路电压 vLC（带通）', short: 'vLC', kind: 'bandpass' },
    { value: 'R', label: '电阻电压 vR（带阻）', short: 'vR', kind: 'bandstop' },
  ],
};

export function outputOption(topology: Topology, out: OutputNode): OutputOption {
  return OUTPUT_OPTIONS[topology].find((o) => o.value === out) ?? OUTPUT_OPTIONS[topology][0];
}

export const hasC = (t: Topology) => t !== 'rl';
export const hasL = (t: Topology) => t !== 'rc';
export const isSecondOrder = (t: Topology) => t === 'rlc' || t === 'rlcp';

/* --------------------------------- 状态方程 --------------------------------- */

/** dx/dt（供通用 ODE 求解器使用） */
export function deriv(p: CircuitParams, x: ArrayLike<number>, vs: number): State {
  const { R, L, C } = p;
  switch (p.topology) {
    case 'rc':
      return [(vs - x[0]) / (R * C), 0];
    case 'rl':
      return [0, (vs - R * x[1]) / L];
    case 'rlc':
      return [x[1] / C, (vs - R * x[1] - x[0]) / L];
    case 'rlcp':
      return [((vs - x[0]) / R - x[1]) / C, x[0] / L];
  }
}

/** 全部支路电压、电流、储能与功率 */
export interface Outputs {
  vs: number;
  vR: number;
  vL: number;
  vC: number;
  /** 电源电流 */
  i: number;
  iR: number;
  iL: number;
  iC: number;
  /** 电容储能 ½CvC² (J) */
  wC: number;
  /** 电感储能 ½LiL² (J) */
  wL: number;
  /** 电源瞬时功率 vs·i (W) */
  pS: number;
  /** 电阻耗散功率 (W) */
  pR: number;
}

export function outputs(p: CircuitParams, x: ArrayLike<number>, vs: number): Outputs {
  const { R, L, C } = p;
  let vR = 0,
    vL = 0,
    vC = 0,
    i = 0,
    iR = 0,
    iL = 0,
    iC = 0;
  switch (p.topology) {
    case 'rc':
      vC = x[0];
      vR = vs - vC;
      i = iR = iC = vR / R;
      break;
    case 'rl':
      iL = i = iR = x[1];
      vR = R * iL;
      vL = vs - vR;
      break;
    case 'rlc':
      vC = x[0];
      iL = i = iR = iC = x[1];
      vR = R * i;
      vL = vs - vR - vC;
      break;
    case 'rlcp':
      vC = vL = x[0];
      iL = x[1];
      vR = vs - vC;
      iR = i = vR / R;
      iC = iR - iL;
      break;
  }
  return {
    vs,
    vR,
    vL,
    vC,
    i,
    iR,
    iL,
    iC,
    wC: hasC(p.topology) ? 0.5 * C * vC * vC : 0,
    wL: hasL(p.topology) ? 0.5 * L * iL * iL : 0,
    pS: vs * i,
    pR: vR * iR,
  };
}

/** 选定输出端电压 */
export function outputValue(o: Outputs, out: OutputNode): number {
  switch (out) {
    case 'R':
      return o.vR;
    case 'L':
      return o.vL;
    case 'C':
      return o.vC;
    case 'LC':
      return o.vL + o.vC;
  }
}

/** 直流稳态（开关长期闭合于 E） */
export function dcSteady(p: CircuitParams, E: number): State {
  switch (p.topology) {
    case 'rc':
      return [E, 0];
    case 'rl':
      return [0, E / p.R];
    case 'rlc':
      return [E, 0];
    case 'rlcp':
      return [0, E / p.R];
  }
}

/* --------------------------------- 特征参数 --------------------------------- */

export interface Characteristics {
  order: 1 | 2;
  /** 一阶时间常数 τ (s)；二阶为 NaN */
  tau: number;
  /** 一阶截止频率 1/(2πτ) (Hz) */
  fc: number;
  /** 衰减系数 α (1/s) */
  alpha: number;
  /** 无阻尼固有角频率 ω0 (rad/s) */
  w0: number;
  /** 谐振频率 f0 (Hz) */
  f0: number;
  zeta: number;
  Q: number;
  /** 带宽 ω0/Q (rad/s) */
  bwRad: number;
  /** 带宽 f0/Q (Hz) */
  bwHz: number;
  /** 阻尼振荡角频率 ωd (rad/s) */
  wd: number;
  /** 阶跃响应超调量（比例；串联取 vC，并联取 iL） */
  overshoot: number;
  /** 峰值时间 π/ωd */
  tPeak: number;
  /** 2% 调节时间 */
  tSettle: number;
  damping: Damping;
  /** 特征根 */
  poles: Complex[];
  /** 特征根最大模 |λ|max（决定数值刚性） */
  lambdaMax: number;
  /** 特征根最小模（决定最慢的暂态） */
  lambdaMin: number;
}

const LN50 = Math.log(50);

export function characteristics(p: CircuitParams): Characteristics {
  const { R, L, C } = p;
  if (p.topology === 'rc' || p.topology === 'rl') {
    const tau = p.topology === 'rc' ? R * C : L / R;
    return {
      order: 1,
      tau,
      fc: 1 / (2 * Math.PI * tau),
      alpha: 1 / tau,
      w0: NaN,
      f0: NaN,
      zeta: NaN,
      Q: NaN,
      bwRad: 1 / tau,
      bwHz: 1 / (2 * Math.PI * tau),
      wd: NaN,
      overshoot: 0,
      tPeak: NaN,
      tSettle: LN50 * tau,
      damping: 'first',
      poles: [cx(-1 / tau)],
      lambdaMax: 1 / tau,
      lambdaMin: 1 / tau,
    };
  }
  const w0 = 1 / Math.sqrt(L * C);
  const alpha = p.topology === 'rlc' ? R / (2 * L) : 1 / (2 * R * C);
  const zeta = alpha / w0;
  const Q = zeta === 0 ? Infinity : 1 / (2 * zeta);
  const d = alpha * alpha - w0 * w0;
  let poles: Complex[];
  let damping: Damping;
  let wd = 0;
  let tSettle: number;
  if (zeta === 0) {
    damping = 'lossless';
    wd = w0;
    poles = [cx(0, w0), cx(0, -w0)];
    tSettle = Infinity;
  } else if (Math.abs(zeta - 1) < 5e-3) {
    damping = 'critical';
    poles = [cx(-alpha), cx(-alpha)];
    // (1+ω0t)e^{−ω0t} = 0.02 的解约为 5.834/ω0
    tSettle = 5.834 / w0;
  } else if (d > 0) {
    damping = 'over';
    const b = Math.sqrt(d);
    poles = [cx(-alpha + b), cx(-alpha - b)];
    tSettle = LN50 / (alpha - b);
  } else {
    damping = 'under';
    wd = Math.sqrt(-d);
    poles = [cx(-alpha, wd), cx(-alpha, -wd)];
    tSettle = LN50 / alpha;
  }
  const mags = poles.map(cabs);
  const overshoot = zeta < 1 ? Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)) : 0;
  return {
    order: 2,
    tau: NaN,
    fc: w0 / (2 * Math.PI),
    alpha,
    w0,
    f0: w0 / (2 * Math.PI),
    zeta,
    Q,
    bwRad: 2 * alpha,
    bwHz: (2 * alpha) / (2 * Math.PI),
    wd: zeta < 1 ? wd : 0,
    overshoot,
    tPeak: zeta < 1 && wd > 0 ? Math.PI / wd : NaN,
    tSettle,
    damping,
    poles,
    lambdaMax: Math.max(...mags),
    lambdaMin: Math.min(...mags),
  };
}

/** 使系统临界阻尼的电阻：串联 R = 2√(L/C)，并联 R = ½√(L/C) */
export function criticalR(topology: Topology, L: number, C: number): number {
  return topology === 'rlcp' ? 0.5 * Math.sqrt(L / C) : 2 * Math.sqrt(L / C);
}

/* --------------------------------- 解析解 --------------------------------- */

/**
 * 二阶齐次方程 u'' + 2αu' + ω0²u = 0 的解及其导数（过/临界/欠阻尼统一处理，数值稳定）。
 */
export function hom2(alpha: number, w0: number, u0: number, du0: number, s: number): [number, number] {
  const k = du0 + alpha * u0;
  const d = alpha * alpha - w0 * w0;
  let eC: number;
  let eS: number;
  if (Math.abs(d) <= 1e-12 * w0 * w0) {
    // 临界阻尼：u = (u0 + k s) e^{−αs}
    const ea = Math.exp(-alpha * s);
    eC = ea;
    eS = ea * s;
  } else if (d > 0) {
    // 过阻尼：cosh / sinh 形式（以指数表示避免溢出）
    const b = Math.sqrt(d);
    const E1 = Math.exp((b - alpha) * s);
    const E2 = Math.exp(-(alpha + b) * s);
    eC = 0.5 * (E1 + E2);
    eS = b * s < 1e-5 ? Math.exp(-alpha * s) * s * (1 + (b * s) ** 2 / 6) : (0.5 * (E1 - E2)) / b;
  } else {
    // 欠阻尼
    const wd = Math.sqrt(-d);
    const ea = Math.exp(-alpha * s);
    eC = ea * Math.cos(wd * s);
    eS = (ea * Math.sin(wd * s)) / wd;
  }
  const lam = Math.abs(d) <= 1e-12 * w0 * w0 ? 0 : d;
  return [u0 * eC + k * eS, (k - alpha * u0) * eC + (lam * u0 - alpha * k) * eS];
}

/** 零输入响应（vs ≡ 0）：从初始状态 x0 经过时间 s 后的状态 */
export function zeroInput(p: CircuitParams, x0: ArrayLike<number>, s: number): State {
  const { R, L, C } = p;
  switch (p.topology) {
    case 'rc':
      return [x0[0] * Math.exp(-s / (R * C)), 0];
    case 'rl':
      return [0, x0[1] * Math.exp((-s * R) / L)];
    case 'rlc': {
      const [u, du] = hom2(R / (2 * L), 1 / Math.sqrt(L * C), x0[0], x0[1] / C, s);
      return [u, C * du];
    }
    case 'rlcp': {
      const dv0 = (-x0[0] / R - x0[1]) / C;
      const [v, dv] = hom2(1 / (2 * R * C), 1 / Math.sqrt(L * C), x0[0], dv0, s);
      return [v, -v / R - C * dv];
    }
  }
}

/** 斜坡输入 vs = a + b·s 的一个特解（含阶跃 b = 0） */
export function particularRamp(p: CircuitParams, a: number, b: number, s: number): State {
  const { R, L, C } = p;
  const v = a + b * s;
  switch (p.topology) {
    case 'rc':
      return [v - b * R * C, 0];
    case 'rl':
      return [0, v / R - (b * L) / (R * R)];
    case 'rlc':
      return [v - b * R * C, C * b];
    case 'rlcp':
      return [(b * L) / R, (v - (b * L) / R) / R];
  }
}

/** 分段线性激励下的精确解：x(s) = xp(s) + 零输入(x0 − xp(0), s) */
export function rampFrom(p: CircuitParams, a: number, b: number, x0: ArrayLike<number>, s: number): State {
  const xp0 = particularRamp(p, a, b, 0);
  const z = zeroInput(p, [x0[0] - xp0[0], x0[1] - xp0[1]], s);
  const xp = particularRamp(p, a, b, s);
  return [xp[0] + z[0], xp[1] + z[1]];
}

/** 阶跃响应解析式（从 x0 出发，常值输入 E） */
export function stepFrom(p: CircuitParams, E: number, x0: ArrayLike<number>, t: number): State {
  return rampFrom(p, E, 0, x0, t);
}

/* --------------------------------- 相量法 --------------------------------- */

export interface Phasors {
  /** 输入阻抗 */
  Z: Complex;
  I: Complex;
  VR: Complex;
  VL: Complex;
  VC: Complex;
  IR: Complex;
  IL: Complex;
  IC: Complex;
}

/** 电源相量为 1∠0° 时各元件电压电流相量（角频率 ω） */
export function phasors(p: CircuitParams, w: number): Phasors {
  const { R, L, C } = p;
  switch (p.topology) {
    case 'rc': {
      const Zc = cx(0, -1 / (w * C));
      const Z = cadd(cx(R), Zc);
      const I = cdiv(ONE, Z);
      return { Z, I, VR: cscale(I, R), VL: ZERO, VC: cmul(I, Zc), IR: I, IL: ZERO, IC: I };
    }
    case 'rl': {
      const Zl = cx(0, w * L);
      const Z = cadd(cx(R), Zl);
      const I = cdiv(ONE, Z);
      return { Z, I, VR: cscale(I, R), VL: cmul(I, Zl), VC: ZERO, IR: I, IL: I, IC: ZERO };
    }
    case 'rlc': {
      const Z = cx(R, w * L - 1 / (w * C));
      const I = cdiv(ONE, Z);
      return {
        Z,
        I,
        VR: cscale(I, R),
        VL: cmul(I, cx(0, w * L)),
        VC: cmul(I, cx(0, -1 / (w * C))),
        IR: I,
        IL: I,
        IC: I,
      };
    }
    case 'rlcp': {
      const Yt = cx(0, w * C - 1 / (w * L));
      const Vt = cdiv(ONE, cadd(ONE, cscale(Yt, R)));
      const VR = csub(ONE, Vt);
      const IR = cscale(VR, 1 / R);
      const Z = Yt.im === 0 ? cx(Infinity) : cadd(cx(R), cdiv(ONE, Yt));
      return { Z, I: IR, VR, VL: Vt, VC: Vt, IR, IL: cdiv(Vt, cx(0, w * L)), IC: cmul(Vt, cx(0, w * C)) };
    }
  }
}

/** 传递函数 H(jω) = V_out / V_s */
export function transfer(p: CircuitParams, out: OutputNode, w: number): Complex {
  const ph = phasors(p, w);
  switch (out) {
    case 'R':
      return ph.VR;
    case 'L':
      return ph.VL;
    case 'C':
      return ph.VC;
    case 'LC':
      return cadd(ph.VL, ph.VC);
  }
}

export interface SinePower {
  /** 有功功率 W */
  P: number;
  /** 无功功率 var（感性为正） */
  Q: number;
  /** 视在功率 VA */
  S: number;
  /** 功率因数 */
  pf: number;
  /** 阻抗角 φ（rad，电压超前电流为正） */
  phi: number;
}

/** 正弦稳态功率（电源峰值 A） */
export function sinePower(p: CircuitParams, A: number, w: number): SinePower {
  const I = phasors(p, w).I;
  const Sc = cscale(cconj(I), (A * A) / 2);
  const S = cabs(Sc);
  return { P: Sc.re, Q: Sc.im, S, pf: S > 0 ? Sc.re / S : 1, phi: -carg(I) };
}

/* --------------------------------- 频率响应 --------------------------------- */

/** 频率响应图的建议扫描范围（Hz） */
export function freqRange(p: CircuitParams): [number, number] {
  const ch = characteristics(p);
  const lo = (ch.lambdaMin || ch.w0) / (2 * Math.PI);
  const hi = (ch.lambdaMax || ch.w0) / (2 * Math.PI);
  const fmin = lo / 300;
  const fmax = Math.min(hi * 300, fmin * 1e10);
  return [fmin, fmax];
}

export interface Bode {
  f: Float64Array;
  /** 20log10|H| (dB) */
  mag: Float64Array;
  /** ∠H (°) */
  phase: Float64Array;
  /** |Z| (Ω) */
  zMag: Float64Array;
  /** ∠Z (°) */
  zPhase: Float64Array;
}

export function bode(p: CircuitParams, out: OutputNode, fmin: number, fmax: number, n = 500): Bode {
  const f = new Float64Array(n);
  const mag = new Float64Array(n);
  const phase = new Float64Array(n);
  const zMag = new Float64Array(n);
  const zPhase = new Float64Array(n);
  const r = Math.log(fmax / fmin);
  for (let k = 0; k < n; k++) {
    const fk = fmin * Math.exp((r * k) / (n - 1));
    const w = 2 * Math.PI * fk;
    const ph = phasors(p, w);
    const H = transfer(p, out, w);
    f[k] = fk;
    mag[k] = Math.max(-200, 20 * Math.log10(cabs(H)));
    phase[k] = (carg(H) * 180) / Math.PI;
    zMag[k] = cabs(ph.Z);
    zPhase[k] = Number.isFinite(ph.Z.re) ? (carg(ph.Z) * 180) / Math.PI : 0;
  }
  return { f, mag, phase, zMag, zPhase };
}

/** |H| 穿越给定电平的频率（对数网格 + 二分细化） */
export function crossings(g: (f: number) => number, level: number, fmin: number, fmax: number, n = 1500): number[] {
  const out: number[] = [];
  const r = Math.log(fmax / fmin);
  let fPrev = fmin;
  let gPrev = g(fmin) - level;
  for (let k = 1; k < n; k++) {
    const fk = fmin * Math.exp((r * k) / (n - 1));
    const gk = g(fk) - level;
    if (gPrev === 0) out.push(fPrev);
    else if (gPrev * gk < 0) {
      let a = Math.log(fPrev);
      let b = Math.log(fk);
      let ga = gPrev;
      for (let it = 0; it < 80; it++) {
        const m = 0.5 * (a + b);
        const gm = g(Math.exp(m)) - level;
        if (ga * gm <= 0) b = m;
        else {
          a = m;
          ga = gm;
        }
      }
      out.push(Math.exp(0.5 * (a + b)));
    }
    fPrev = fk;
    gPrev = gk;
  }
  return out;
}

/** |H| 的峰值（谐振峰）：返回频率与幅值 */
export function peakResponse(p: CircuitParams, out: OutputNode, fmin: number, fmax: number, n = 1200): { f: number; mag: number } {
  const g = (f: number) => cabs(transfer(p, out, 2 * Math.PI * f));
  const r = Math.log(fmax / fmin);
  let best = 0;
  let bestV = -Infinity;
  for (let k = 0; k < n; k++) {
    const v = g(fmin * Math.exp((r * k) / (n - 1)));
    if (v > bestV) {
      bestV = v;
      best = k;
    }
  }
  // 黄金分割细化
  let a = Math.log(fmin) + (r * Math.max(0, best - 1)) / (n - 1);
  let b = Math.log(fmin) + (r * Math.min(n - 1, best + 1)) / (n - 1);
  const gr = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 100; it++) {
    const c = b - gr * (b - a);
    const d = a + gr * (b - a);
    if (g(Math.exp(c)) > g(Math.exp(d))) b = d;
    else a = c;
  }
  const f = Math.exp(0.5 * (a + b));
  return { f, mag: g(f) };
}

/** −3 dB 截止频率（低/高/带阻以通带增益 1 为基准，带通以谐振峰为基准） */
export function cutoffFrequencies(p: CircuitParams, out: OutputNode, fmin: number, fmax: number): number[] {
  const kind = outputOption(p.topology, out).kind;
  const g = (f: number) => cabs(transfer(p, out, 2 * Math.PI * f));
  const ref = kind === 'bandpass' ? peakResponse(p, out, fmin, fmax).mag : 1;
  return crossings(g, ref / Math.SQRT2, fmin, fmax);
}
