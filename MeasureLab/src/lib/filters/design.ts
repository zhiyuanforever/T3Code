/**
 * 统一的滤波器设计入口、设计指标测量与实时演示信号模型。
 */
import { type Complex, cx, cabs } from '../math/complex';
import { gaussian } from '../math/stats';
import { firWindowDesign, movingAverage, type BandType } from './fir';
import { iirDesign, zpk2sos, zpk2tf, type IirType, type Sos } from './iir';
import { freqGrid, freqzSos, freqzTf, groupDelaySos, groupDelayTf, impulseStep, SosStream, TfStream, type FreqResponse, type Streamable } from './response';
import type { FirWindow } from './windows';
import { polyRoots } from './roots';

export type Family = 'fir' | 'iir';
export type FirMethod = 'window' | 'movavg';

export interface DesignSpec {
  family: Family;
  firMethod: FirMethod;
  window: FirWindow;
  /** 凯泽窗 β */
  beta: number;
  /** FIR 阶数 N */
  firOrder: number;
  /** 滑动平均点数 M */
  maLen: number;
  iirType: IirType;
  /** IIR 原型阶数 n（1..10） */
  iirOrder: number;
  /** 切比雪夫通带纹波 dB */
  rp: number;
  band: BandType;
  fs: number;
  f1: number;
  f2: number;
}

export interface DesignedFilter {
  spec: DesignSpec;
  family: Family;
  band: BandType;
  /** 直接型系数 */
  b: number[];
  a: number[];
  /** IIR 的二阶节级联（FIR 为 null） */
  sos: Sos[] | null;
  zeros: Complex[];
  poles: Complex[];
  gain: number;
  /** 系统实际阶数（差分方程最高延迟） */
  order: number;
  /** 系数个数（直接型 b、a 中非平凡系数） */
  nCoeffs: number;
  stable: boolean;
  maxPoleRadius: number;
  notes: string[];
}

/** 设计滤波器（纯函数） */
export function designFilter(spec: DesignSpec): DesignedFilter {
  const notes: string[] = [];
  if (spec.family === 'fir') {
    let h: number[];
    let band = spec.band;
    if (spec.firMethod === 'movavg') {
      h = movingAverage(spec.maLen);
      band = 'lowpass';
    } else {
      const r = firWindowDesign({ band, order: spec.firOrder, fs: spec.fs, f1: spec.f1, f2: spec.f2, window: spec.window, beta: spec.beta });
      h = r.h;
      if (r.adjusted) notes.push(`高通/带阻 FIR 须为偶数阶（I 型线性相位），阶数已自动调整为 ${r.order}`);
    }
    const order = h.length - 1;
    // H(z) = z^{-N}·(h0 z^N + … + hN)：零点为多项式根，N 个极点位于原点；
    // 首尾系数为 0（如汉宁窗端点）时，原点处的零极点相消
    const zr = order > 0 ? polyRoots(h) : [];
    const zeros = zr.filter((z) => z.re !== 0 || z.im !== 0);
    // 末尾 T 个零系数对应原点零点，与原点极点相消：极点数 = N − T
    const poles = Array.from({ length: order - (zr.length - zeros.length) }, () => cx(0));
    return {
      spec,
      family: 'fir',
      band,
      b: h,
      a: [1],
      sos: null,
      zeros,
      poles,
      gain: h[0],
      order,
      nCoeffs: h.length,
      stable: true,
      maxPoleRadius: 0,
      notes,
    };
  }
  const zpk = iirDesign({ type: spec.iirType, band: spec.band, order: spec.iirOrder, fs: spec.fs, f1: spec.f1, f2: spec.f2, rp: spec.rp });
  const { b, a } = zpk2tf(zpk);
  const sos = zpk2sos(zpk);
  const maxPoleRadius = Math.max(0, ...zpk.p.map(cabs));
  if (spec.band === 'bandpass' || spec.band === 'bandstop') notes.push(`带通/带阻由 ${spec.iirOrder} 阶原型变换得到，实际阶数为 ${2 * spec.iirOrder}`);
  return {
    spec,
    family: 'iir',
    band: spec.band,
    b,
    a,
    sos,
    zeros: zpk.z,
    poles: zpk.p,
    gain: zpk.k,
    order: a.length - 1,
    nCoeffs: b.length + a.length - 1,
    stable: maxPoleRadius < 1,
    maxPoleRadius,
    notes,
  };
}


/** 频率响应（IIR 采用 SOS 级联计算以保证数值精度） */
export function filterFreqz(d: DesignedFilter, f: Float64Array): FreqResponse {
  return d.sos ? freqzSos(d.sos, d.spec.fs, f) : freqzTf(d.b, d.a, d.spec.fs, f);
}

export function filterGroupDelay(d: DesignedFilter, f: Float64Array): Float64Array {
  return d.sos ? groupDelaySos(d.sos, d.spec.fs, f) : groupDelayTf(d.b, d.a, d.spec.fs, f);
}

/** 创建流式滤波器（IIR 用 SOS 级联，FIR 用直接 II 型转置） */
export function createStream(d: DesignedFilter): Streamable {
  return d.sos ? new SosStream(d.sos) : new TfStream(d.b, d.a);
}

/** 建议的冲激响应显示长度：FIR 为 N+1+若干点，IIR 按最大极点半径衰减到 1e-4 */
export function responseLength(d: DesignedFilter): number {
  if (d.family === 'fir') return Math.max(16, d.order + 1 + Math.ceil((d.order + 1) * 0.25));
  const r = d.maxPoleRadius;
  if (r <= 0) return 32;
  if (r >= 1) return 400;
  return Math.min(600, Math.max(32, Math.ceil(Math.log(1e-4) / Math.log(r))));
}

export function filterImpulseStep(d: DesignedFilter, L = responseLength(d)) {
  return impulseStep(() => createStream(d), L);
}

/* -------------------------------- 指标测量 -------------------------------- */

export interface Band {
  lo: number;
  hi: number;
}

/**
 * 根据带型与评估过渡带宽 Δf 划分通带 / 阻带：
 * IIR 的截止频率即通带边缘（巴特沃斯 −3 dB，切比雪夫纹波边缘），阻带从 f ± Δf 起；
 * 窗函数 FIR 的截止频率位于过渡带中点（约 −6 dB），通带、阻带各让出 Δf/2。
 */
export function specBands(band: BandType, f1: number, f2: number, fs: number, df: number, family: Family): { pass: Band[]; stop: Band[] } {
  const nyq = fs / 2;
  const dp = family === 'fir' ? df / 2 : 0;
  const ds = family === 'fir' ? df / 2 : df;
  const mk = (lo: number, hi: number): Band[] => (hi > lo ? [{ lo: Math.max(0, lo), hi: Math.min(nyq, hi) }] : []);
  switch (band) {
    case 'lowpass':
      return { pass: mk(0, f1 - dp), stop: mk(f1 + ds, nyq) };
    case 'highpass':
      return { pass: mk(f1 + dp, nyq), stop: mk(0, f1 - ds) };
    case 'bandpass':
      return { pass: mk(f1 + dp, f2 - dp), stop: [...mk(0, f1 - ds), ...mk(f2 + ds, nyq)] };
    case 'bandstop':
      return { pass: [...mk(0, f1 - dp), ...mk(f2 + dp, nyq)], stop: mk(f1 + ds, f2 - ds) };
  }
}

export interface FilterMetrics {
  /** −3 dB 交越频率（相对 0 dB，线性插值），Hz */
  cutoffs: number[];
  /** 通带纹波（通带内 dB 最大 − 最小） */
  passRipple: number;
  /** 通带最大增益 dB */
  passMaxDb: number;
  /** 阻带最小衰减（通带最大增益 − 阻带最大增益），dB */
  stopAtten: number;
  bands: { pass: Band[]; stop: Band[] };
}

export function measureFilter(resp: FreqResponse, d: DesignedFilter, df: number): FilterMetrics {
  const { f, db } = resp;
  const level = -10 * Math.log10(2); // −3.0103 dB
  const cutoffs: number[] = [];
  for (let i = 1; i < f.length; i++) {
    const a = db[i - 1] - level;
    const b = db[i] - level;
    if ((a < 0 && b >= 0) || (a >= 0 && b < 0)) {
      const t = a / (a - b);
      cutoffs.push(f[i - 1] + t * (f[i] - f[i - 1]));
    }
  }
  const bands = specBands(d.band, d.spec.f1, d.spec.f2, d.spec.fs, df, d.family);
  const inBands = (x: number, bs: Band[]) => bs.some((b) => x >= b.lo && x <= b.hi);
  let pMax = -Infinity;
  let pMin = Infinity;
  let sMax = -Infinity;
  for (let i = 0; i < f.length; i++) {
    if (inBands(f[i], bands.pass)) {
      pMax = Math.max(pMax, db[i]);
      pMin = Math.min(pMin, db[i]);
    }
    if (inBands(f[i], bands.stop)) sMax = Math.max(sMax, db[i]);
  }
  const passRipple = Number.isFinite(pMax) ? pMax - pMin : NaN;
  const ref = Number.isFinite(pMax) ? pMax : 0;
  return { cutoffs, passRipple, passMaxDb: Number.isFinite(pMax) ? pMax : NaN, stopAtten: Number.isFinite(sMax) ? ref - sMax : NaN, bands };
}

/** 标准指标网格（4097 点） */
export function metricsGrid(fs: number): Float64Array {
  return freqGrid(fs, 4097);
}

/* ------------------------------ 实时演示信号 ------------------------------ */

export interface DemoSignal {
  /** 有用信号频率 Hz 与幅值 */
  sigFreq: number;
  sigAmp: number;
  humOn: boolean;
  humFreq: number;
  humAmp: number;
  hfOn: boolean;
  hfFreq: number;
  hfAmp: number;
  noiseOn: boolean;
  /** 白噪声标准差 */
  noiseStd: number;
}

/** t 时刻的有用信号 s 与干扰 v（输入 x = s + v） */
export function demoSample(p: DemoSignal, t: number, rand: () => number = Math.random): { s: number; v: number } {
  const s = p.sigAmp * Math.sin(2 * Math.PI * p.sigFreq * t);
  let v = 0;
  if (p.humOn) v += p.humAmp * Math.sin(2 * Math.PI * p.humFreq * t + 0.7);
  if (p.hfOn) v += p.hfAmp * Math.sin(2 * Math.PI * p.hfFreq * t + 1.3);
  if (p.noiseOn) v += p.noiseStd * gaussian(rand);
  return { s, v };
}

/** 单频分量幅值增益 |H(e^{jω})| */
export function gainAt(d: DesignedFilter, freq: number): number {
  const r = filterFreqz(d, Float64Array.of(freq));
  return r.mag[0];
}

/**
 * 理论 SNR（功率比）：正弦分量 P = (A|H|)²/2；白噪声通过滤波器后功率 = σ²·Σh²[n]（帕塞瓦尔定理）。
 */
export function theoreticalSnr(d: DesignedFilter, p: DemoSignal, noiseGain: number): { inDb: number; outDb: number } {
  const Ps = (p.sigAmp * p.sigAmp) / 2;
  let Pv = 0;
  if (p.humOn) Pv += (p.humAmp * p.humAmp) / 2;
  if (p.hfOn) Pv += (p.hfAmp * p.hfAmp) / 2;
  if (p.noiseOn) Pv += p.noiseStd * p.noiseStd;
  const gs = gainAt(d, p.sigFreq);
  let Pvo = 0;
  if (p.humOn) Pvo += (p.humAmp * gainAt(d, p.humFreq)) ** 2 / 2;
  if (p.hfOn) Pvo += (p.hfAmp * gainAt(d, p.hfFreq)) ** 2 / 2;
  if (p.noiseOn) Pvo += p.noiseStd * p.noiseStd * noiseGain;
  const toDb = (r: number) => 10 * Math.log10(r);
  return { inDb: toDb(Ps / Pv), outDb: toDb((Ps * gs * gs) / Pvo) };
}

/** 噪声功率增益 Σh²[n]（由足够长的冲激响应求和） */
export function noisePowerGain(d: DesignedFilter): number {
  const L = d.family === 'fir' ? d.order + 1 : Math.max(2000, responseLength(d) * 4);
  const { h } = filterImpulseStep(d, L);
  let s = 0;
  for (let i = 0; i < h.length; i++) s += h[i] * h[i];
  return s;
}
