/**
 * 快速傅里叶变换与窗函数。
 * 基 2 Cooley–Tukey 原位算法；非 2 的幂长度会自动补零。
 */

export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** 原位复数 FFT（re/im 长度必须为 2 的幂）。inverse=true 时计算 IFFT（含 1/N 归一化） */
export function fftInPlace(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  if (n !== im.length) throw new Error('re/im 长度不一致');
  if (n & (n - 1)) throw new Error('FFT 长度必须为 2 的幂');
  // 位反转重排
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function fft(input: ArrayLike<number>, size = nextPow2(input.length)) {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < Math.min(size, input.length); i++) re[i] = input[i];
  fftInPlace(re, im);
  return { re, im };
}

export function ifft(reIn: ArrayLike<number>, imIn: ArrayLike<number>) {
  const re = Float64Array.from(reIn);
  const im = Float64Array.from(imIn);
  fftInPlace(re, im, true);
  return { re, im };
}

/** 朴素 DFT，用于测试对照 */
export function dft(x: ArrayLike<number>) {
  const n = x.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < n; t++) {
      const a = (-2 * Math.PI * k * t) / n;
      re[k] += x[t] * Math.cos(a);
      im[k] += x[t] * Math.sin(a);
    }
  }
  return { re, im };
}

export type WindowType = 'rect' | 'hann' | 'hamming' | 'blackman' | 'flattop';

export const WINDOW_LABELS: Record<WindowType, string> = {
  rect: '矩形窗',
  hann: '汉宁窗',
  hamming: '汉明窗',
  blackman: '布莱克曼窗',
  flattop: '平顶窗',
};

/** 生成长度为 n 的窗函数（周期型，适合频谱分析） */
export function makeWindow(type: WindowType, n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = (2 * Math.PI * i) / n;
    switch (type) {
      case 'rect':
        w[i] = 1;
        break;
      case 'hann':
        w[i] = 0.5 - 0.5 * Math.cos(x);
        break;
      case 'hamming':
        w[i] = 0.54 - 0.46 * Math.cos(x);
        break;
      case 'blackman':
        w[i] = 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
        break;
      case 'flattop':
        w[i] =
          0.21557895 - 0.41663158 * Math.cos(x) + 0.277263158 * Math.cos(2 * x) - 0.083578947 * Math.cos(3 * x) +
          0.006947368 * Math.cos(4 * x);
        break;
    }
  }
  return w;
}

export interface Spectrum {
  /** 频率轴 Hz，长度 N/2+1 */
  freq: Float64Array;
  /** 单边幅值谱（已做窗函数相干增益修正），正弦幅值 A 对应峰值 A */
  amp: Float64Array;
  /** 相位 rad */
  phase: Float64Array;
  /** 幅值 dBV（相对 1） */
  db: Float64Array;
  /** 频率分辨率 Δf = fs/N */
  df: number;
  n: number;
}

/**
 * 计算实信号单边幅值谱。
 * 采用相干增益修正：A_k = 2|X_k| / Σw（直流与奈奎斯特分量不乘 2）。
 */
export function amplitudeSpectrum(signal: ArrayLike<number>, fs: number, window: WindowType = 'hann', size?: number): Spectrum {
  const len = signal.length;
  const n = size ?? nextPow2(len);
  const w = makeWindow(window, len);
  let sw = 0;
  const xw = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    xw[i] = signal[i] * w[i];
    sw += w[i];
  }
  const { re, im } = fft(xw, n);
  const half = n / 2;
  const freq = new Float64Array(half + 1);
  const amp = new Float64Array(half + 1);
  const phase = new Float64Array(half + 1);
  const db = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) {
    freq[k] = (k * fs) / n;
    const mag = Math.hypot(re[k], im[k]) / sw;
    amp[k] = k === 0 || k === half ? mag : 2 * mag;
    phase[k] = Math.atan2(im[k], re[k]);
    db[k] = 20 * Math.log10(Math.max(amp[k], 1e-12));
  }
  return { freq, amp, phase, db, df: fs / n, n };
}

/** 寻找幅值谱中的主峰（跳过直流），返回带抛物线插值的频率估计 */
export function findPeak(spec: Spectrum, skipDC = true): { freq: number; amp: number; index: number } {
  let idx = skipDC ? 1 : 0;
  for (let k = idx; k < spec.amp.length; k++) if (spec.amp[k] > spec.amp[idx]) idx = k;
  let f = spec.freq[idx];
  if (idx > 0 && idx < spec.amp.length - 1) {
    const a = Math.log(Math.max(spec.amp[idx - 1], 1e-15));
    const b = Math.log(Math.max(spec.amp[idx], 1e-15));
    const c = Math.log(Math.max(spec.amp[idx + 1], 1e-15));
    const denom = a - 2 * b + c;
    if (denom !== 0) f += (0.5 * (a - c)) / denom * spec.df;
  }
  return { freq: f, amp: spec.amp[idx], index: idx };
}
