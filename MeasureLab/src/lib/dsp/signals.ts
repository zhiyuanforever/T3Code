/** 基础波形发生器（纯函数，按时间 t 计算瞬时值） */
import { gaussian } from '../math/stats';

export type WaveType = 'sine' | 'square' | 'triangle' | 'sawtooth' | 'pulse' | 'noise' | 'dc';

export const WAVE_LABELS: Record<WaveType, string> = {
  sine: '正弦波',
  square: '方波',
  triangle: '三角波',
  sawtooth: '锯齿波',
  pulse: '脉冲',
  noise: '白噪声',
  dc: '直流',
};

export interface WaveParams {
  type: WaveType;
  /** 频率 Hz */
  freq: number;
  /** 幅值（峰值）V */
  amp: number;
  /** 直流偏置 V */
  offset: number;
  /** 初相位 度 */
  phase: number;
  /** 占空比 0..1（方波、脉冲） */
  duty: number;
}

export const defaultWave = (p: Partial<WaveParams> = {}): WaveParams => ({
  type: 'sine',
  freq: 1000,
  amp: 1,
  offset: 0,
  phase: 0,
  duty: 0.5,
  ...p,
});

/** 归一化周期函数，x 为周期内相位 [0,1) */
export function unitWave(type: WaveType, x: number, duty = 0.5): number {
  const f = x - Math.floor(x);
  switch (type) {
    case 'sine':
      return Math.sin(2 * Math.PI * f);
    case 'square':
      return f < duty ? 1 : -1;
    case 'triangle':
      return f < 0.25 ? 4 * f : f < 0.75 ? 2 - 4 * f : 4 * f - 4;
    case 'sawtooth':
      return 2 * f - 1;
    case 'pulse':
      return f < duty ? 1 : 0;
    case 'dc':
      return 1;
    case 'noise':
      return gaussian() / 3;
  }
}

export function waveValue(p: WaveParams, t: number): number {
  const x = p.freq * t + p.phase / 360;
  return p.offset + p.amp * unitWave(p.type, x, p.duty);
}

/** 以采样率 fs 生成 n 点序列 */
export function sampleWave(p: WaveParams, fs: number, n: number, t0 = 0): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = waveValue(p, t0 + i / fs);
  return out;
}

/** 理论有效值（不含噪声） */
export function theoreticalRms(p: WaveParams): number {
  const A = p.amp;
  const o = p.offset;
  switch (p.type) {
    case 'sine':
      return Math.sqrt(o * o + (A * A) / 2);
    case 'square':
      // d(o+A)² + (1-d)(o-A)²
      return Math.sqrt(A * A + 2 * o * A * (2 * p.duty - 1) + o * o);
    case 'triangle':
    case 'sawtooth':
      return Math.sqrt(o * o + (A * A) / 3);
    case 'pulse':
      return Math.sqrt(p.duty * (o + A) ** 2 + (1 - p.duty) * o * o);
    case 'dc':
      return Math.abs(o + A);
    case 'noise':
      return Math.sqrt(o * o + (A / 3) ** 2);
  }
}
