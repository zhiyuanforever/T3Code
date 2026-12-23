/**
 * FFT 频谱分析内核：多分量信号合成、插值 DFT（IpDFT）基频估计、
 * 谐波分析与 THD / SNR / SINAD / ENOB / 噪声底计算（参照 IEEE Std 1241 的频域方法）。
 */
import { amplitudeSpectrum, type Spectrum, type WindowType } from '../dsp/fft';
import { gaussian, seededRandom } from '../math/stats';
import { enbwExact, MAINLOBE_HALF_WIDTH, windowKernel } from './window';

/* ------------------------------- 信号合成 ------------------------------- */

export interface Tone {
  enabled: boolean;
  /** 频率 Hz */
  freq: number;
  /** 峰值幅值 V */
  amp: number;
  /** 初相位（度，正弦参考：A·sin(2πft + φ)） */
  phaseDeg: number;
}

export type WaveKind = 'tones' | 'square' | 'triangle' | 'sawtooth';

/**
 * 周期波形的傅里叶级数分量（仅保留低于奈奎斯特频率的谐波，即带限信号，避免谐波混叠）。
 * 方波：4A/(πh)，h 为奇数；三角波：8A/(π²h²)·(−1)^((h−1)/2)，h 为奇数；锯齿波：2A/(πh)·(−1)^(h+1)。
 */
export function periodicTones(kind: Exclude<WaveKind, 'tones'>, f0: number, amp: number, fs: number, maxH: number): Tone[] {
  const out: Tone[] = [];
  for (let h = 1; h <= maxH; h++) {
    const f = h * f0;
    if (f >= fs / 2) break;
    let a: number;
    let ph = 0;
    if (kind === 'square') {
      if (h % 2 === 0) continue;
      a = (4 * amp) / (Math.PI * h);
    } else if (kind === 'triangle') {
      if (h % 2 === 0) continue;
      a = (8 * amp) / (Math.PI * Math.PI * h * h);
      ph = ((h - 1) / 2) % 2 ? 180 : 0;
    } else {
      a = (2 * amp) / (Math.PI * h);
      ph = h % 2 ? 0 : 180;
    }
    out.push({ enabled: true, freq: f, amp: a, phaseDeg: ph });
  }
  return out;
}

/** 理想（无限谐波）周期波形的 THD 理论值 */
export const IDEAL_THD: Record<Exclude<WaveKind, 'tones'>, number> = {
  square: Math.sqrt((Math.PI * Math.PI) / 8 - 1),
  triangle: Math.sqrt(Math.pow(Math.PI, 4) / 96 - 1),
  sawtooth: Math.sqrt((Math.PI * Math.PI) / 6 - 1),
};

export interface SynthOptions {
  tones: Tone[];
  /** 直流分量 V */
  dc: number;
  /** 高斯白噪声有效值 V */
  noiseRms: number;
  fs: number;
  n: number;
  /** 起始时刻 s（实时模式下推进） */
  t0?: number;
  /** 噪声随机种子 */
  seed?: number;
}

/** 以采样率 fs 合成 n 点信号：x[i] = DC + Σ A·sin(2πf(t0 + i/fs) + φ) + 噪声 */
export function synthesize(o: SynthOptions): Float64Array {
  const { fs, n } = o;
  const t0 = o.t0 ?? 0;
  const x = new Float64Array(n);
  x.fill(o.dc);
  const BLOCK = 1024;
  for (const t of o.tones) {
    if (!t.enabled || t.amp === 0) continue;
    const w = (2 * Math.PI * t.freq) / fs;
    const cyc = t.freq * t0;
    const th = 2 * Math.PI * (cyc - Math.floor(cyc)) + (t.phaseDeg * Math.PI) / 180;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    // 相量旋转递推，每 1024 点重新锚定以抑制舍入误差累积
    for (let i0 = 0; i0 < n; i0 += BLOCK) {
      let c = Math.cos(th + w * i0);
      let s = Math.sin(th + w * i0);
      const end = Math.min(n, i0 + BLOCK);
      for (let i = i0; i < end; i++) {
        x[i] += t.amp * s;
        const nc = c * cw - s * sw;
        s = s * cw + c * sw;
        c = nc;
      }
    }
  }
  if (o.noiseRms > 0) {
    const rand = seededRandom(o.seed ?? 1);
    for (let i = 0; i < n; i++) x[i] += o.noiseRms * gaussian(rand);
  }
  return x;
}

/* ------------------------------ 插值 DFT ------------------------------ */

export interface ToneEstimate {
  /** 估计频率 Hz */
  freq: number;
  /** 估计峰值幅值（已修正扇贝损失） */
  amp: number;
  /** 最大谱线序号 */
  bin: number;
  /** 相对最大谱线的偏移（bin，带符号，|δ| ≤ 0.5） */
  delta: number;
  /** 最大谱线处的幅值（未修正） */
  binAmp: number;
}

/**
 * 比值法插值 DFT：利用最大谱线与次大相邻谱线的幅值比 r = |W(1−δ)|/|W(δ)|，
 * 以窗函数精确 DTFT 核二分求解 δ，再用 A = A_k · W(0)/|W(δ)| 修正栅栏效应。
 */
export function ipdft(spec: Spectrum, window: WindowType, k0: number): ToneEstimate {
  const { amp, df, n: N } = spec;
  const a0 = amp[k0];
  const am = k0 > 0 ? amp[k0 - 1] : 0;
  const ap = k0 < amp.length - 1 ? amp[k0 + 1] : 0;
  if (!(a0 > 0) || k0 <= 0 || k0 >= amp.length - 1) {
    return { freq: k0 * df, amp: a0, bin: k0, delta: 0, binAmp: a0 };
  }
  const s = ap >= am ? 1 : -1;
  const r = (s > 0 ? ap : am) / a0;
  const W = (nu: number) => windowKernel(window, nu, N);
  const g = (d: number) => W(1 - d) / W(d);
  let delta: number;
  if (r >= g(0.5)) delta = 0.5;
  else if (r <= g(0)) delta = 0;
  else {
    let lo = 0;
    let hi = 0.5;
    for (let i = 0; i < 50; i++) {
      const mid = 0.5 * (lo + hi);
      if (g(mid) < r) lo = mid;
      else hi = mid;
    }
    delta = 0.5 * (lo + hi);
  }
  return {
    freq: (k0 + s * delta) * df,
    amp: (a0 * W(0)) / W(delta),
    bin: k0,
    delta: s * delta,
    binAmp: a0,
  };
}

/* ------------------------------ 指标计算 ------------------------------ */

export interface HarmonicInfo {
  /** 谐波次数（1 为基波） */
  order: number;
  freq: number;
  amp: number;
  /** 相对基波 dBc */
  dbc: number;
  bin: number;
}

export interface SpectrumAnalysis {
  spec: Spectrum;
  window: WindowType;
  /** 频率分辨率 Δf = fs/N */
  df: number;
  /** 等效噪声带宽（bin） */
  enbw: number;
  /** 等效噪声带宽 Hz */
  enbwHz: number;
  /** 单音能量所占谱线半宽（bin） */
  bandHalf: number;
  fundamental: ToneEstimate | null;
  /** 含基波在内的各次谐波 */
  harmonics: HarmonicInfo[];
  dc: number;
  /** 基波功率（均方值 V²） */
  signalPower: number;
  harmonicPower: number;
  noisePower: number;
  /** 总谐波失真（比值，非百分数） */
  thd: number;
  thdDb: number;
  snr: number;
  sinad: number;
  enob: number;
  /** 噪声底：噪声谱线的平均电平（与幅值谱同单位，dB） */
  noiseFloorDb: number;
  /** 噪声谱密度 V/√Hz */
  noiseDensity: number;
  /** 基波采样周期数 f1·N/fs */
  cycles: number;
  /** 当前栅栏损失 dB（最大谱线相对真实幅值） */
  scallopNowDb: number;
  /** 被视为噪声的谱线掩码（1 = 噪声） */
  noiseMask: Uint8Array;
  /** 基波泄漏排除带半宽（bin，自适应） */
  fundBand: number;
}

/** 自适应排除带的最大半宽（bin） */
export const MAX_EXCLUDE_BINS = 64;

/**
 * 对实信号做加窗 FFT 并计算动态指标。
 * 功率谱 P_k = A_k²/(2·ENBW)（A_k 为相干增益修正后的单边幅值谱），对单音在主瓣内求和即得 A²/2。
 * 噪声功率 = 噪声谱线平均功率 × 全部有效谱线数（排除直流带、基波带与谐波带后外推）。
 */
export function analyzeSpectrum(signal: ArrayLike<number>, fs: number, window: WindowType, opts: { harmonics?: number } = {}): SpectrumAnalysis {
  const maxH = opts.harmonics ?? 9;
  const spec = amplitudeSpectrum(signal, fs, window);
  const half = spec.n / 2;
  const N = spec.n;
  const df = spec.df;
  const enbw = enbwExact(window);
  const L = MAINLOBE_HALF_WIDTH[window] + 1;
  const amp = spec.amp;
  const mask = new Uint8Array(half + 1);
  for (let k = L + 1; k < half; k++) mask[k] = 1;

  // 噪声电平粗估：噪声谱线 |X|² 服从指数分布，均值 = 中位数 / ln2
  const a2 = new Float64Array(Math.max(1, half - 1 - L));
  for (let k = L + 1; k < half; k++) a2[k - L - 1] = amp[k] * amp[k];
  a2.sort();
  const noiseEst = Math.max(a2[a2.length >> 1] / Math.LN2, 1e-300);
  const W0 = windowKernel(window, 0, N);
  /**
   * 自适应排除带：从单音所在位置向两侧扩展，直到由窗函数核预测的泄漏电平
   * A·|W(Δν)|/W(0) 低于噪声电平 10 dB（至少 L、至多 MAX_EXCLUDE_BINS）。
   */
  const excludeTone = (nu0: number, a: number): number => {
    const kc = Math.round(nu0);
    let width = 0;
    for (const dir of [1, -1]) {
      for (let d = 0; d <= MAX_EXCLUDE_BINS; d++) {
        const k = kc + dir * d;
        if (k < 0 || k > half) break;
        if (d > L) {
          const leak = (a * windowKernel(window, k - nu0, N)) / W0;
          if (leak * leak < 0.1 * noiseEst) break;
        }
        mask[k] = 0;
        width = Math.max(width, d);
      }
    }
    return width;
  };
  // 直流泄漏（单边幅值谱中直流泄漏到第 k 条谱线的幅值为 2·DC·|W(k)|/W(0)）
  excludeTone(0, 2 * Math.abs(amp[0]));

  // 基波：跳过直流带的最大谱线
  let k1 = -1;
  let best = 0;
  for (let k = L + 1; k < half - 1; k++) {
    if (amp[k] > best) {
      best = amp[k];
      k1 = k;
    }
  }
  const fundamental = k1 > 0 && best > 1e-12 ? ipdft(spec, window, k1) : null;
  const harmonics: HarmonicInfo[] = [];
  let fundBand = L;
  if (fundamental) {
    fundBand = excludeTone(fundamental.freq / df, fundamental.amp);
    harmonics.push({ order: 1, freq: fundamental.freq, amp: fundamental.amp, dbc: 0, bin: k1 });
    for (let h = 2; h <= maxH; h++) {
      const fh = h * fundamental.freq;
      if (fh > fs / 2 - (L + 1) * df) break;
      const kc = Math.round(fh / df);
      if (Math.abs(kc - k1) <= 2 * L) continue;
      let kh = kc;
      for (let k = Math.max(1, kc - 2); k <= Math.min(half - 1, kc + 2); k++) if (amp[k] > amp[kh]) kh = k;
      const est = ipdft(spec, window, kh);
      harmonics.push({ order: h, freq: est.freq, amp: est.amp, dbc: 20 * Math.log10(Math.max(est.amp, 1e-15) / fundamental.amp), bin: kh });
      excludeTone(est.freq / df, est.amp);
    }
  }

  let noiseSum = 0;
  let noiseAmp2 = 0;
  let count = 0;
  for (let k = 1; k < half; k++) {
    if (!mask[k]) continue;
    noiseSum += (amp[k] * amp[k]) / (2 * enbw);
    noiseAmp2 += amp[k] * amp[k];
    count++;
  }
  const meanNoise = count ? noiseSum / count : 0;
  const totalBins = half - 1 - L;
  const noisePower = meanNoise * totalBins;
  const signalPower = fundamental ? (fundamental.amp * fundamental.amp) / 2 : 0;
  let harmonicPower = 0;
  for (const h of harmonics) if (h.order > 1) harmonicPower += (h.amp * h.amp) / 2;
  const thd = signalPower > 0 ? Math.sqrt(harmonicPower / signalPower) : NaN;
  const snr = signalPower > 0 ? 10 * Math.log10(signalPower / noisePower) : NaN;
  const sinad = signalPower > 0 ? 10 * Math.log10(signalPower / (noisePower + harmonicPower)) : NaN;
  return {
    spec,
    window,
    df,
    enbw,
    enbwHz: enbw * df,
    bandHalf: L,
    fundamental,
    harmonics,
    dc: amp[0],
    signalPower,
    harmonicPower,
    noisePower,
    thd,
    thdDb: signalPower > 0 ? 10 * Math.log10(harmonicPower / signalPower) : NaN,
    snr,
    sinad,
    enob: (sinad - 1.76) / 6.02,
    noiseFloorDb: count ? 10 * Math.log10(Math.max(noiseAmp2 / count, 1e-30)) : NaN,
    noiseDensity: Math.sqrt(noisePower / (fs / 2)),
    cycles: fundamental ? (fundamental.freq * spec.n) / fs : NaN,
    scallopNowDb: fundamental ? 20 * Math.log10(fundamental.amp / fundamental.binAmp) : NaN,
    noiseMask: mask,
    fundBand,
  };
}
