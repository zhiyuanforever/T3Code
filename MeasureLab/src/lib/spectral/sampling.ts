/**
 * 采样定理与混叠内核：混叠频率折叠、镜像谱、巴特沃斯抗混叠滤波器、
 * 零阶保持 / 线性 / sinc（Whittaker–Shannon）重建、均匀量化与 SQNR。
 */

export interface SineComponent {
  /** 频率 Hz */
  freq: number;
  /** 峰值幅值 V */
  amp: number;
  /** 初相位 rad */
  phase?: number;
}

/** x(t) = Σ A·sin(2πft + φ) */
export function evalSignal(comps: SineComponent[], t: number): number {
  let y = 0;
  for (const c of comps) y += c.amp * Math.sin(2 * Math.PI * c.freq * t + (c.phase ?? 0));
  return y;
}

/** 混叠频率：f_alias = |f − k·fs|，k 取最接近 f/fs 的整数，结果折叠到 [0, fs/2] */
export function aliasFrequency(f: number, fs: number): number {
  const r = ((Math.abs(f) % fs) + fs) % fs;
  return Math.min(r, fs - r);
}

/** 使 |f − k·fs| 最小的整数 k */
export function aliasOrder(f: number, fs: number): number {
  return Math.round(Math.abs(f) / fs);
}

/** 奈奎斯特区序号（第 1 区为 [0, fs/2)） */
export function nyquistZone(f: number, fs: number): number {
  return Math.floor(Math.abs(f) / (fs / 2)) + 1;
}

/** 偶数奈奎斯特区内的信号混叠后频谱倒置（相位反转） */
export function isInvertedZone(f: number, fs: number): boolean {
  return nyquistZone(f, fs) % 2 === 0;
}

export interface ImageLine {
  freq: number;
  /** 所属采样频率倍数 k（镜像位于 k·fs ± f） */
  k: number;
  sign: 1 | -1;
}

/** 采样后频谱中的全部镜像 k·fs ± f（0 ≤ freq ≤ fmax） */
export function imageFrequencies(f: number, fs: number, fmax: number): ImageLine[] {
  const out: ImageLine[] = [];
  const kmax = Math.ceil((fmax + Math.abs(f)) / fs) + 1;
  for (let k = 0; k <= kmax; k++) {
    for (const sign of [1, -1] as const) {
      const v = k * fs + sign * Math.abs(f);
      if (v < -1e-9 || v > fmax + 1e-9) continue;
      if (out.some((o) => Math.abs(o.freq - v) < 1e-9)) continue;
      out.push({ freq: Math.abs(v), k, sign });
    }
  }
  return out.sort((a, b) => a.freq - b.freq);
}

/* ----------------------------- 抗混叠滤波器 ----------------------------- */

/** n 阶巴特沃斯低通幅频特性 |H(f)| = 1/√(1 + (f/fc)^{2n}) */
export function butterworthMag(f: number, fc: number, n: number): number {
  return 1 / Math.sqrt(1 + Math.pow(Math.abs(f) / fc, 2 * n));
}

/** 归一化巴特沃斯极点 p_k = exp(jπ(2k+n−1)/(2n))，k = 1..n（均位于左半平面） */
export function butterworthPoles(n: number): [number, number][] {
  const p: [number, number][] = [];
  for (let k = 1; k <= n; k++) {
    const th = (Math.PI * (2 * k + n - 1)) / (2 * n);
    p.push([Math.cos(th), Math.sin(th)]);
  }
  return p;
}

/** 由极点计算频率响应 H(jΩ) = Π 1/(jΩ − p_k)，Ω = f/fc；返回幅值与（连续）相位 rad */
export function butterworthResponse(f: number, fc: number, n: number): { mag: number; phase: number } {
  const w = f / fc;
  let mag = 1;
  let phase = 0;
  for (const [pr, pi] of butterworthPoles(n)) {
    const re = -pr;
    const im = w - pi;
    mag /= Math.hypot(re, im);
    phase -= Math.atan2(im, re);
  }
  return { mag, phase };
}

/** 将信号分量通过巴特沃斯低通（稳态正弦响应：幅值乘 |H|，相位加 ∠H） */
export function filterComponents(comps: SineComponent[], fc: number, n: number): SineComponent[] {
  return comps.map((c) => {
    const h = butterworthResponse(c.freq, fc, n);
    return { freq: c.freq, amp: c.amp * h.mag, phase: (c.phase ?? 0) + h.phase };
  });
}

/* --------------------------------- 重建 --------------------------------- */

export type ReconMethod = 'zoh' | 'linear' | 'sinc';

export const RECON_LABELS: Record<ReconMethod, string> = {
  zoh: '零阶保持 ZOH',
  linear: '线性插值',
  sinc: 'sinc 理想插值',
};

export function sinc(x: number): number {
  if (Math.abs(x) < 1e-12) return 1;
  const a = Math.PI * x;
  return Math.sin(a) / a;
}

/**
 * 由采样序列重建连续信号。samples[k] 对应时刻 tStart + k·Ts。
 * - zoh：x̂(t) = x[⌊(t−t0)/Ts⌋]
 * - linear：相邻两点线性插值
 * - sinc：x̂(t) = Σ x[k]·sinc((t − t_k)/Ts)（Whittaker–Shannon 内插公式，有限项截断）
 */
export function reconstruct(samples: ArrayLike<number>, tStart: number, Ts: number, t: ArrayLike<number>, method: ReconMethod): Float64Array {
  const M = samples.length;
  const out = new Float64Array(t.length);
  if (!M) return out;
  for (let i = 0; i < t.length; i++) {
    const u = (t[i] - tStart) / Ts;
    if (method === 'zoh') {
      const k = Math.min(M - 1, Math.max(0, Math.floor(u + 1e-9)));
      out[i] = samples[k];
    } else if (method === 'linear') {
      const k = Math.min(M - 2, Math.max(0, Math.floor(u)));
      if (M === 1) {
        out[i] = samples[0];
        continue;
      }
      const fr = Math.min(1, Math.max(0, u - k));
      out[i] = samples[k] * (1 - fr) + samples[k + 1] * fr;
    } else {
      let y = 0;
      // sin(π(u−k)) = (−1)^k sin(πu)，避免逐项计算正弦
      const su = Math.sin(Math.PI * u);
      for (let k = 0; k < M; k++) {
        const d = u - k;
        if (Math.abs(d) < 1e-9) y += samples[k];
        else y += (samples[k] * (k % 2 ? -su : su)) / (Math.PI * d);
      }
      out[i] = y;
    }
  }
  return out;
}

/** 均方根误差 √(mean((a−b)²)) */
export function rmsDiff(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  if (!n) return 0;
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s / n);
}

/* --------------------------------- 量化 --------------------------------- */

/** 量化间隔（LSB）Δ = 2·Vref / 2^N（双极性量程 ±Vref） */
export function lsb(bits: number, vref: number): number {
  return (2 * vref) / Math.pow(2, bits);
}

/** 中升型（mid-rise）均匀量化器，超出量程时饱和截断 */
export function quantizeValue(x: number, bits: number, vref: number): number {
  const d = lsb(bits, vref);
  const half = Math.pow(2, bits - 1);
  const code = Math.min(half - 1, Math.max(-half, Math.floor(x / d)));
  return (code + 0.5) * d;
}

export function quantizeArray(x: ArrayLike<number>, bits: number, vref: number): Float64Array {
  const out = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = quantizeValue(x[i], bits, vref);
  return out;
}

/** 满量程正弦的理论 SQNR = 6.02N + 1.76 dB */
export function sqnrTheory(bits: number): number {
  return 6.02 * bits + 1.76;
}

/** 按实际信号功率修正的理论 SQNR = 10lg(P_s / (Δ²/12)) */
export function sqnrTheoryForPower(signalPower: number, bits: number, vref: number): number {
  const d = lsb(bits, vref);
  return 10 * Math.log10(signalPower / ((d * d) / 12));
}

export interface SqnrResult {
  /** 实测 SQNR dB */
  sqnr: number;
  signalPower: number;
  noisePower: number;
  /** 是否有采样值超出量程 */
  clipped: boolean;
}

/** 实测 SQNR = 10lg(Σx² / Σ(Q(x)−x)²) */
export function sqnrMeasured(x: ArrayLike<number>, bits: number, vref: number): SqnrResult {
  let ps = 0;
  let pe = 0;
  let clipped = false;
  for (let i = 0; i < x.length; i++) {
    const q = quantizeValue(x[i], bits, vref);
    ps += x[i] * x[i];
    pe += (q - x[i]) ** 2;
    if (Math.abs(x[i]) > vref) clipped = true;
  }
  const n = Math.max(1, x.length);
  return { sqnr: 10 * Math.log10(ps / Math.max(pe, 1e-300)), signalPower: ps / n, noisePower: pe / n, clipped };
}
