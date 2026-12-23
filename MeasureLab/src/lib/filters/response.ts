/**
 * 频率响应、群延迟、相位展开与时域滤波（直接 II 型转置结构）。
 * 系数约定：b、a 为 z⁻¹ 的升幂系数，H(z) = Σ b_k z^{-k} / Σ a_k z^{-k}。
 */
import type { Sos } from './iir';

export interface FreqResponse {
  /** 频率 Hz */
  f: Float64Array;
  re: Float64Array;
  im: Float64Array;
  /** |H| */
  mag: Float64Array;
  /** 20log10|H|（下限 −300 dB） */
  db: Float64Array;
  /** 主值相位 (−π, π] */
  phase: Float64Array;
}

/** 在 ω 处求 Σ c_k e^{-jωk}（Horner 法） */
export function evalZinv(c: ArrayLike<number>, w: number): [number, number] {
  const zr = Math.cos(w);
  const zi = -Math.sin(w);
  let yr = 0;
  let yi = 0;
  for (let k = c.length - 1; k >= 0; k--) {
    const nr = yr * zr - yi * zi + c[k];
    yi = yr * zi + yi * zr;
    yr = nr;
  }
  return [yr, yi];
}

/** 在 ω 处求 Σ k·c_k e^{-jωk}（群延迟公式用） */
function evalZinvRamp(c: ArrayLike<number>, w: number): [number, number] {
  let yr = 0;
  let yi = 0;
  for (let k = 1; k < c.length; k++) {
    yr += k * c[k] * Math.cos(w * k);
    yi -= k * c[k] * Math.sin(w * k);
  }
  return [yr, yi];
}

/** 频率网格 0..fmax（含端点）共 n 点 */
export function freqGrid(fs: number, n: number, fmax = fs / 2): Float64Array {
  const f = new Float64Array(n);
  for (let i = 0; i < n; i++) f[i] = (fmax * i) / (n - 1);
  return f;
}

function finish(f: Float64Array, re: Float64Array, im: Float64Array): FreqResponse {
  const n = f.length;
  const mag = new Float64Array(n);
  const db = new Float64Array(n);
  const phase = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    mag[i] = Math.hypot(re[i], im[i]);
    db[i] = 20 * Math.log10(Math.max(mag[i], 1e-15));
    phase[i] = Math.atan2(im[i], re[i]);
  }
  return { f, re, im, mag, db, phase };
}

/** 直接型频率响应 H(e^{jω}) = B/A */
export function freqzTf(b: ArrayLike<number>, a: ArrayLike<number>, fs: number, f: Float64Array): FreqResponse {
  const n = f.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = (2 * Math.PI * f[i]) / fs;
    const [br, bi] = evalZinv(b, w);
    const [ar, ai] = evalZinv(a, w);
    const d = ar * ar + ai * ai;
    re[i] = (br * ar + bi * ai) / d;
    im[i] = (bi * ar - br * ai) / d;
  }
  return finish(f, re, im);
}

/** 二阶节级联频率响应 H = ∏ H_i */
export function freqzSos(sos: Sos[], fs: number, f: Float64Array): FreqResponse {
  const n = f.length;
  const re = new Float64Array(n).fill(1);
  const im = new Float64Array(n);
  for (const s of sos) {
    const b = [s[0], s[1], s[2]];
    const a = [s[3], s[4], s[5]];
    for (let i = 0; i < n; i++) {
      const w = (2 * Math.PI * f[i]) / fs;
      const [br, bi] = evalZinv(b, w);
      const [ar, ai] = evalZinv(a, w);
      const d = ar * ar + ai * ai;
      const hr = (br * ar + bi * ai) / d;
      const hi = (bi * ar - br * ai) / d;
      const nr = re[i] * hr - im[i] * hi;
      im[i] = re[i] * hi + im[i] * hr;
      re[i] = nr;
    }
  }
  return finish(f, re, im);
}

/** 相位展开：相邻点相位差超过 π 时加减 2π */
export function unwrapPhase(ph: ArrayLike<number>): Float64Array {
  const out = new Float64Array(ph.length);
  if (!ph.length) return out;
  out[0] = ph[0];
  let offset = 0;
  for (let i = 1; i < ph.length; i++) {
    const d = ph[i] - ph[i - 1];
    if (Math.abs(d) > Math.PI) offset -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    out[i] = ph[i] + offset;
  }
  return out;
}

/**
 * 群延迟 τ(ω) = −dφ/dω（单位：采样点），按解析导数公式数值计算：
 * τ = Re{ Σk·b_k e^{-jωk} / B } − Re{ Σk·a_k e^{-jωk} / A }。
 * 在单位圆零点处 |B|→0，群延迟无定义，返回 NaN。
 */
export function groupDelayTf(b: ArrayLike<number>, a: ArrayLike<number>, fs: number, f: Float64Array): Float64Array {
  const out = new Float64Array(f.length);
  let bn = 0;
  for (let k = 0; k < b.length; k++) bn += Math.abs(b[k]);
  for (let i = 0; i < f.length; i++) {
    const w = (2 * Math.PI * f[i]) / fs;
    const [br, bi] = evalZinv(b, w);
    const [ar, ai] = evalZinv(a, w);
    const [cr, ci] = evalZinvRamp(b, w);
    const [dr, di] = evalZinvRamp(a, w);
    const bb = br * br + bi * bi;
    const aa = ar * ar + ai * ai;
    if (bb < 1e-18 * bn * bn || aa === 0) {
      out[i] = NaN;
      continue;
    }
    out[i] = (cr * br + ci * bi) / bb - (dr * ar + di * ai) / aa;
  }
  return out;
}

/** SOS 级联群延迟 = 各节群延迟之和 */
export function groupDelaySos(sos: Sos[], fs: number, f: Float64Array): Float64Array {
  const out = new Float64Array(f.length);
  for (const s of sos) {
    const g = groupDelayTf([s[0], s[1], s[2]], [s[3], s[4], s[5]], fs, f);
    for (let i = 0; i < f.length; i++) out[i] += g[i];
  }
  return out;
}

/** 由展开相位数值微分（中心差分）得到群延迟（采样点），用于交叉验证 */
export function groupDelayNumeric(phaseUnwrapped: ArrayLike<number>, f: ArrayLike<number>, fs: number): Float64Array {
  const n = f.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(n - 1, i + 1);
    const dw = (2 * Math.PI * (f[i1] - f[i0])) / fs;
    out[i] = -(phaseUnwrapped[i1] - phaseUnwrapped[i0]) / dw;
  }
  return out;
}

/* ------------------------------- 时域滤波 ------------------------------- */

/** 直接 II 型转置结构的流式滤波器（逐点处理） */
export class TfStream {
  private b: number[];
  private a: number[];
  private z: Float64Array;
  constructor(b: ArrayLike<number>, a: ArrayLike<number>) {
    const n = Math.max(b.length, a.length);
    const a0 = a[0];
    this.b = Array.from({ length: n }, (_, i) => (i < b.length ? b[i] : 0) / a0);
    this.a = Array.from({ length: n }, (_, i) => (i < a.length ? a[i] : 0) / a0);
    this.z = new Float64Array(Math.max(1, n - 1));
  }
  process(x: number): number {
    const { b, a, z } = this;
    const n = b.length;
    const y = b[0] * x + (n > 1 ? z[0] : 0);
    for (let i = 1; i < n - 1; i++) z[i - 1] = b[i] * x - a[i] * y + z[i];
    if (n > 1) z[n - 2] = b[n - 1] * x - a[n - 1] * y;
    return y;
  }
  reset() {
    this.z.fill(0);
  }
}

/** 二阶节级联流式滤波器 */
export class SosStream {
  private s: Float64Array;
  private z: Float64Array;
  constructor(sos: Sos[]) {
    this.s = new Float64Array(sos.length * 6);
    sos.forEach((sec, i) => {
      const a0 = sec[3];
      for (let k = 0; k < 6; k++) this.s[i * 6 + k] = sec[k] / a0;
    });
    this.z = new Float64Array(sos.length * 2);
  }
  process(x: number): number {
    const { s, z } = this;
    let v = x;
    for (let i = 0, m = s.length / 6; i < m; i++) {
      const o = i * 6;
      const y = s[o] * v + z[2 * i];
      z[2 * i] = s[o + 1] * v - s[o + 4] * y + z[2 * i + 1];
      z[2 * i + 1] = s[o + 2] * v - s[o + 5] * y;
      v = y;
    }
    return v;
  }
  reset() {
    this.z.fill(0);
  }
}

export interface Streamable {
  process(x: number): number;
}

/** 对整段序列滤波（零初始状态） */
export function lfilter(b: ArrayLike<number>, a: ArrayLike<number>, x: ArrayLike<number>): Float64Array {
  const st = new TfStream(b, a);
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = st.process(x[i]);
  return y;
}

export function sosfilt(sos: Sos[], x: ArrayLike<number>): Float64Array {
  const st = new SosStream(sos);
  const y = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = st.process(x[i]);
  return y;
}

/** 冲激响应 h[n] 与阶跃响应 s[n] = Σ h[k] */
export function impulseStep(makeStream: () => Streamable, L: number): { h: Float64Array; s: Float64Array } {
  const st = makeStream();
  const h = new Float64Array(L);
  const s = new Float64Array(L);
  let acc = 0;
  for (let n = 0; n < L; n++) {
    h[n] = st.process(n === 0 ? 1 : 0);
    acc += h[n];
    s[n] = acc;
  }
  return { h, s };
}
