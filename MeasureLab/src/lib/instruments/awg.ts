/**
 * 多通道任意波形发生器（AWG）模型。
 * 在基础波形（lib/dsp/signals.ts）之上增加 AM 调幅、FM 调频与加性高斯噪声。
 *
 *   AM： v(t) = V_off + A·[1 + m·cos(2π f_a t)]·u(φ(t))
 *   FM： φ(t) = f_c t + (Δf / (2π f_m))·sin(2π f_m t) + φ0/360   （单位：周期数）
 *        瞬时频率 f(t) = dφ/dt = f_c + Δf·cos(2π f_m t)
 *   噪声：叠加 N(0, σ²)，σ 为噪声有效值
 */
import { unitWave, type WaveType } from '../dsp/signals';
import { gaussian } from '../math/stats';

export type ModType = 'none' | 'am' | 'fm';

export interface AwgChannel {
  /** 输出开关（关闭时输出 0 V） */
  enabled: boolean;
  type: WaveType;
  /** 载波频率 Hz */
  freq: number;
  /** 幅值（峰值）V */
  amp: number;
  /** 直流偏置 V */
  offset: number;
  /** 初相位 ° */
  phase: number;
  /** 占空比 0..1（方波 / 脉冲） */
  duty: number;
  mod: ModType;
  /** AM 调制深度 m（0..1） */
  amDepth: number;
  /** AM 调制频率 Hz */
  amFreq: number;
  /** FM 最大频偏 Δf，Hz */
  fmDev: number;
  /** FM 调制频率 Hz */
  fmFreq: number;
  /** 叠加高斯噪声有效值 V */
  noise: number;
}

export const defaultAwgChannel = (p: Partial<AwgChannel> = {}): AwgChannel => ({
  enabled: true,
  type: 'sine',
  freq: 1000,
  amp: 1,
  offset: 0,
  phase: 0,
  duty: 0.5,
  mod: 'none',
  amDepth: 0.5,
  amFreq: 100,
  fmDev: 200,
  fmFreq: 100,
  noise: 0,
  ...p,
});

/** 瞬时相位（以周期数计），含 FM 相位积分项 */
export function awgCycles(ch: AwgChannel, t: number): number {
  let x = ch.freq * t + ch.phase / 360;
  if (ch.mod === 'fm' && ch.fmFreq > 0) x += (ch.fmDev / (2 * Math.PI * ch.fmFreq)) * Math.sin(2 * Math.PI * ch.fmFreq * t);
  return x;
}

/** 瞬时频率 Hz（FM 时随时间变化） */
export function awgInstFreq(ch: AwgChannel, t: number): number {
  return ch.mod === 'fm' ? ch.freq + ch.fmDev * Math.cos(2 * Math.PI * ch.fmFreq * t) : ch.freq;
}

/** 计算 t 时刻的输出电压 */
export function awgValue(ch: AwgChannel, t: number, rand: () => number = Math.random): number {
  if (!ch.enabled) return 0;
  const u = ch.type === 'noise' ? gaussian(rand) / 3 : unitWave(ch.type, awgCycles(ch, t), ch.duty);
  let a = ch.amp;
  if (ch.mod === 'am') a *= 1 + ch.amDepth * Math.cos(2 * Math.PI * ch.amFreq * t);
  let v = ch.offset + a * u;
  if (ch.noise > 0) v += ch.noise * gaussian(rand);
  return v;
}

/** 按等间隔时间批量生成：out[offset + i] = v(t0 + i·dt) */
export function awgBlock(
  ch: AwgChannel,
  t0: number,
  dt: number,
  n: number,
  out: Float64Array,
  offset = 0,
  rand: () => number = Math.random,
): void {
  for (let i = 0; i < n; i++) out[offset + i] = awgValue(ch, t0 + i * dt, rand);
}

/** 归一化波形 u 的周期平均值 ⟨u⟩ */
export function unitMean(type: WaveType, duty: number): number {
  switch (type) {
    case 'square':
      return 2 * duty - 1;
    case 'pulse':
      return duty;
    case 'dc':
      return 1;
    default:
      return 0;
  }
}

/** 归一化波形 u 的均方值 ⟨u²⟩ */
export function unitMeanSquare(type: WaveType, duty: number): number {
  switch (type) {
    case 'sine':
      return 0.5;
    case 'square':
    case 'dc':
      return 1;
    case 'triangle':
    case 'sawtooth':
      return 1 / 3;
    case 'pulse':
      return duty;
    case 'noise':
      return 1 / 9;
  }
}

/** 理论直流分量（周期平均值）V */
export function awgMean(ch: AwgChannel): number {
  if (!ch.enabled) return 0;
  return ch.offset + ch.amp * unitMean(ch.type, ch.duty);
}

/**
 * 理论有效值 V。
 * V_rms² = V_off² + 2·V_off·A·⟨u⟩ + A²·⟨u²⟩·(1 + m²/2)[AM] + σ²
 */
export function awgTheoryRms(ch: AwgChannel): number {
  if (!ch.enabled) return 0;
  const o = ch.offset;
  const A = ch.amp;
  const k = ch.mod === 'am' ? 1 + (ch.amDepth * ch.amDepth) / 2 : 1;
  const ms = o * o + 2 * o * A * unitMean(ch.type, ch.duty) + A * A * unitMeanSquare(ch.type, ch.duty) * k + ch.noise * ch.noise;
  return Math.sqrt(Math.max(0, ms));
}

/** 理论峰峰值（不含噪声）V */
export function awgTheoryVpp(ch: AwgChannel): number {
  if (!ch.enabled) return 0;
  const k = ch.mod === 'am' ? 1 + ch.amDepth : 1;
  switch (ch.type) {
    case 'pulse':
      return ch.amp * k;
    case 'dc':
      return ch.mod === 'am' ? 2 * ch.amp * ch.amDepth : 0;
    case 'noise':
      return NaN;
    default:
      return 2 * ch.amp * k;
  }
}
