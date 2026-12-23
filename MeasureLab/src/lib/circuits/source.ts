/**
 * 激励源模型：直流阶跃、正弦、方波、脉冲、三角波。
 * 除正弦外，其余波形均为「分段线性」函数：在第 m 段内 vs(t) = a + b·(t − t0)，
 * 便于数值积分在断点处精确分段、解析解逐段拼接。
 */

export type SourceType = 'step' | 'sine' | 'square' | 'pulse' | 'triangle';

export const SOURCE_LABELS: Record<SourceType, string> = {
  step: '直流阶跃',
  sine: '正弦',
  square: '方波',
  pulse: '脉冲',
  triangle: '三角波',
};

export interface SourceParams {
  type: SourceType;
  /** 幅值 V（阶跃为 E；正弦/方波/三角为峰值；脉冲为高电平） */
  amp: number;
  /** 频率 Hz（阶跃不使用） */
  freq: number;
  /** 占空比 0..1（方波、脉冲） */
  duty: number;
  /** 阶跃开关状态：true = 闭合接电源（vs = E），false = 拨向短路（vs = 0） */
  on: boolean;
}

/** 分段线性源的一段：t ∈ [t0, t1) 内 vs = a + b·(t − t0) */
export interface Segment {
  t0: number;
  t1: number;
  a: number;
  b: number;
}

export const defaultSource = (p: Partial<SourceParams> = {}): SourceParams => ({
  type: 'step',
  amp: 5,
  freq: 1000,
  duty: 0.5,
  on: true,
  ...p,
});

export const isPiecewiseLinear = (s: SourceParams) => s.type !== 'sine';

const clampDuty = (d: number) => Math.min(0.99, Math.max(0.01, d));

export function segValue(seg: Segment, t: number): number {
  return seg.b === 0 ? seg.a : seg.a + seg.b * (t - seg.t0);
}

/** 第 m 段 */
export function segmentAt(s: SourceParams, m: number): Segment {
  const A = s.amp;
  const f = s.freq;
  const T = 1 / f;
  switch (s.type) {
    case 'square':
    case 'pulse': {
      const k = Math.floor(m / 2);
      const h = m - 2 * k;
      const d = clampDuty(s.duty);
      return h === 0
        ? { t0: k * T, t1: (k + d) * T, a: A, b: 0 }
        : { t0: (k + d) * T, t1: (k + 1) * T, a: s.type === 'square' ? -A : 0, b: 0 };
    }
    case 'triangle': {
      const even = ((m % 2) + 2) % 2 === 0;
      // 段 m 覆盖相位 [(m+0.5)/2, (m+1.5)/2)：偶数段从 +A 下降，奇数段从 −A 上升
      return { t0: ((m + 0.5) * T) / 2, t1: ((m + 1.5) * T) / 2, a: even ? A : -A, b: (even ? -4 : 4) * A * f };
    }
    case 'step':
      return { t0: -Infinity, t1: Infinity, a: s.on ? A : 0, b: 0 };
    case 'sine':
    default:
      return { t0: -Infinity, t1: Infinity, a: 0, b: 0 };
  }
}

/** 包含时刻 t 的段序号（满足 t0 ≤ t < t1） */
export function segmentIndexAt(s: SourceParams, t: number): number {
  let m: number;
  switch (s.type) {
    case 'square':
    case 'pulse': {
      const ph = t * s.freq;
      const k = Math.floor(ph);
      m = 2 * k + (ph - k < clampDuty(s.duty) ? 0 : 1);
      break;
    }
    case 'triangle':
      m = Math.floor(2 * t * s.freq - 0.5);
      break;
    default:
      return 0;
  }
  // 修正浮点舍入造成的边界误判
  for (let i = 0; i < 4; i++) {
    const g = segmentAt(s, m);
    if (g.t1 <= t) m++;
    else if (g.t0 > t) m--;
    else break;
  }
  return m;
}

/** 瞬时值 */
export function sourceValue(s: SourceParams, t: number): number {
  switch (s.type) {
    case 'step':
      return s.on ? s.amp : 0;
    case 'sine':
      return s.amp * Math.sin(2 * Math.PI * s.freq * t);
    default:
      return segValue(segmentAt(s, segmentIndexAt(s, t)), t);
  }
}

/** 一个周期内的理论有效值（阶跃为直流值） */
export function sourceRms(s: SourceParams): number {
  const A = s.amp;
  switch (s.type) {
    case 'step':
      return s.on ? A : 0;
    case 'sine':
      return A / Math.SQRT2;
    case 'square':
      return A;
    case 'pulse':
      return A * Math.sqrt(clampDuty(s.duty));
    case 'triangle':
      return A / Math.sqrt(3);
  }
}
