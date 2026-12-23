/**
 * FIR 滤波器设计：窗函数法（理想冲激响应 × 窗）与滑动平均。
 * 频率单位均为 Hz，fs 为采样率。系数 h[n]，n = 0..N（N 为阶数，长度 M = N+1）。
 */
import { firWindow, type FirWindow } from './windows';

export type BandType = 'lowpass' | 'highpass' | 'bandpass' | 'bandstop';

export const BAND_LABELS: Record<BandType, string> = {
  lowpass: '低通',
  highpass: '高通',
  bandpass: '带通',
  bandstop: '带阻',
};

export interface FirSpec {
  band: BandType;
  /** 阶数 N（系数个数 N+1） */
  order: number;
  fs: number;
  /** 截止频率（低通/高通），或下边界（带通/带阻），Hz */
  f1: number;
  /** 上边界（带通/带阻），Hz */
  f2?: number;
  window: FirWindow;
  /** 凯泽窗 β */
  beta?: number;
}

export interface FirResult {
  h: number[];
  order: number;
  /** 高通/带阻要求偶数阶（I 型），若输入奇数阶则自动 +1 */
  adjusted: boolean;
}

const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/** 理想低通（归一化截止 fcn = fc/fs）的冲激响应，中心 α */
function idealLowpass(n: number, alpha: number, fcn: number): number {
  return 2 * fcn * sinc(2 * fcn * (n - alpha));
}

/** 频率 f 处的幅值 |H(e^{jω})| */
export function firGainAt(h: ArrayLike<number>, f: number, fs: number): number {
  const w = (2 * Math.PI * f) / fs;
  let re = 0;
  let im = 0;
  for (let n = 0; n < h.length; n++) {
    re += h[n] * Math.cos(w * n);
    im -= h[n] * Math.sin(w * n);
  }
  return Math.hypot(re, im);
}

/** 窗函数法 FIR 设计（与 scipy.signal.firwin(scale=True) 等价） */
export function firWindowDesign(spec: FirSpec): FirResult {
  const { band, fs, window, beta = 5 } = spec;
  let order = Math.max(1, Math.round(spec.order));
  let adjusted = false;
  if ((band === 'highpass' || band === 'bandstop') && order % 2 === 1) {
    order += 1;
    adjusted = true;
  }
  const M = order + 1;
  const alpha = order / 2;
  const nyq = fs / 2;
  const f1 = Math.min(Math.max(spec.f1, 1e-6 * fs), nyq * (1 - 1e-6));
  const f2 = Math.min(Math.max(spec.f2 ?? f1, f1), nyq * (1 - 1e-6));
  const w = firWindow(window, M, beta);
  const h = new Array<number>(M);
  for (let n = 0; n < M; n++) {
    const delta = n === alpha ? 1 : 0;
    let hd: number;
    switch (band) {
      case 'lowpass':
        hd = idealLowpass(n, alpha, f1 / fs);
        break;
      case 'highpass':
        hd = delta - idealLowpass(n, alpha, f1 / fs);
        break;
      case 'bandpass':
        hd = idealLowpass(n, alpha, f2 / fs) - idealLowpass(n, alpha, f1 / fs);
        break;
      case 'bandstop':
        hd = delta - (idealLowpass(n, alpha, f2 / fs) - idealLowpass(n, alpha, f1 / fs));
        break;
    }
    h[n] = hd * w[n];
  }
  // 增益归一化：低通/带阻在 DC，高通在奈奎斯特频率，带通在通带中心处幅值为 1
  const fRef = band === 'lowpass' || band === 'bandstop' ? 0 : band === 'highpass' ? nyq : (f1 + f2) / 2;
  const g = firGainAt(h, fRef, fs);
  if (g > 0) for (let n = 0; n < M; n++) h[n] /= g;
  return { h, order, adjusted };
}

/** M 点滑动平均滤波器 h[n] = 1/M */
export function movingAverage(M: number): number[] {
  const m = Math.max(1, Math.round(M));
  return new Array<number>(m).fill(1 / m);
}
