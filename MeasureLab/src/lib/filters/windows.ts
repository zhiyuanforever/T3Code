/**
 * FIR 窗函数法所用的对称窗（长度 M，端点对称，适合滤波器设计）。
 * 与 dsp/fft.ts 中的“周期型”频谱分析窗不同，这里 w[n] = w[M-1-n]，保证线性相位。
 */

export type FirWindow = 'rect' | 'hann' | 'hamming' | 'blackman' | 'kaiser';

export const FIR_WINDOW_LABELS: Record<FirWindow, string> = {
  rect: '矩形窗',
  hann: '汉宁窗',
  hamming: '汉明窗',
  blackman: '布莱克曼窗',
  kaiser: '凯泽窗',
};

/**
 * 窗函数经典指标（窗函数法设计 FIR 时的近似值）：
 * sidelobe 旁瓣峰值 dB；atten 滤波器最小阻带衰减 dB；width 过渡带宽 Δf·M/fs。
 */
export const FIR_WINDOW_INFO: Record<Exclude<FirWindow, 'kaiser'>, { sidelobe: number; atten: number; width: number }> = {
  rect: { sidelobe: -13, atten: 21, width: 0.9 },
  hann: { sidelobe: -31, atten: 44, width: 3.1 },
  hamming: { sidelobe: -41, atten: 53, width: 3.3 },
  blackman: { sidelobe: -57, atten: 74, width: 5.5 },
};

/**
 * 零阶第一类修正贝塞尔函数 I0(x)，幂级数：
 * I0(x) = Σ_{k≥0} [ (x/2)^k / k! ]²
 */
export function besselI0(x: number): number {
  const h = x / 2;
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 1000; k++) {
    term *= (h / k) * (h / k);
    sum += term;
    if (term < 1e-17 * sum) break;
  }
  return sum;
}

/** 凯泽经验公式：由阻带衰减 A(dB) 求 β */
export function kaiserBeta(A: number): number {
  if (A > 50) return 0.1102 * (A - 8.7);
  if (A >= 21) return 0.5842 * Math.pow(A - 21, 0.4) + 0.07886 * (A - 21);
  return 0;
}

/** 凯泽经验公式的反函数：由 β 估计阻带衰减 A(dB)（二分求解） */
export function kaiserAttenuation(beta: number): number {
  if (beta <= 0) return 21;
  let lo = 21;
  let hi = 200;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (kaiserBeta(mid) < beta) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 凯泽经验公式：过渡带宽（归一化 Δf/fs）对应所需阶数 N ≈ (A − 7.95) / (14.36 Δf/fs) */
export function kaiserOrder(A: number, dfNorm: number): number {
  return Math.ceil((A - 7.95) / (14.36 * dfNorm));
}

/** 生成长度 M 的对称窗 */
export function firWindow(type: FirWindow, M: number, beta = 5): Float64Array {
  const w = new Float64Array(M);
  if (M === 1) {
    w[0] = 1;
    return w;
  }
  const i0b = type === 'kaiser' ? besselI0(beta) : 1;
  for (let n = 0; n < M; n++) {
    const x = (2 * Math.PI * n) / (M - 1);
    switch (type) {
      case 'rect':
        w[n] = 1;
        break;
      case 'hann':
        w[n] = 0.5 - 0.5 * Math.cos(x);
        break;
      case 'hamming':
        w[n] = 0.54 - 0.46 * Math.cos(x);
        break;
      case 'blackman':
        w[n] = 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
        break;
      case 'kaiser': {
        const r = (2 * n) / (M - 1) - 1;
        w[n] = besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0b;
        break;
      }
    }
  }
  return w;
}
