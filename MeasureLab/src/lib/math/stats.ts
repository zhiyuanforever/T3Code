/** 统计与回归工具 */
export const sum = (a: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
};
export const mean = (a: ArrayLike<number>) => (a.length ? sum(a) / a.length : NaN);

/** 样本标准差（贝塞尔修正，n-1） */
export function std(a: ArrayLike<number>): number {
  const n = a.length;
  if (n < 2) return 0;
  const m = mean(a);
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - m) ** 2;
  return Math.sqrt(s / (n - 1));
}

export function rms(a: ArrayLike<number>): number {
  if (!a.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s / a.length);
}

export function minMax(a: ArrayLike<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < lo) lo = a[i];
    if (a[i] > hi) hi = a[i];
  }
  return [lo, hi];
}

export interface LinearFit {
  slope: number;
  intercept: number;
  r2: number;
  residuals: number[];
  /** 残差标准差 */
  sy: number;
}

/** 最小二乘直线拟合 y = slope·x + intercept */
export function linearFit(x: ArrayLike<number>, y: ArrayLike<number>): LinearFit {
  const n = x.length;
  const mx = mean(x);
  const my = mean(y);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
    syy += (y[i] - my) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const intercept = my - slope * mx;
  const residuals: number[] = [];
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const r = y[i] - (slope * x[i] + intercept);
    residuals.push(r);
    sse += r * r;
  }
  const r2 = syy === 0 ? 1 : 1 - sse / syy;
  const sy = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  return { slope, intercept, r2, residuals, sy };
}

/** 双侧 95% 置信水平的 t 分布临界值（自由度 ν） */
export function tCritical95(nu: number): number {
  const table: Record<number, number> = {
    1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228,
    11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12, 17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086,
    25: 2.06, 30: 2.042, 40: 2.021, 60: 2.0, 120: 1.98,
  };
  if (nu <= 0) return NaN;
  if (table[nu]) return table[nu];
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (nu > 120) return 1.96;
  for (let i = 0; i < keys.length - 1; i++) {
    if (nu > keys[i] && nu < keys[i + 1]) {
      // 对 1/ν 线性插值
      const a = keys[i];
      const b = keys[i + 1];
      const w = (1 / nu - 1 / a) / (1 / b - 1 / a);
      return table[a] + w * (table[b] - table[a]);
    }
  }
  return 1.96;
}

/** Box–Muller 高斯随机数，可传入自定义均匀随机源 */
export function gaussian(rand: () => number = Math.random): number {
  let u = 0;
  while (u === 0) u = rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** 可复现的伪随机数发生器（mulberry32） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 线性插值的等间隔序列 */
export function linspace(a: number, b: number, n: number): number[] {
  if (n <= 1) return [a];
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

/** 对数等间隔序列（10 的幂次 a..b） */
export function logspace(a: number, b: number, n: number): number[] {
  return linspace(a, b, n).map((e) => 10 ** e);
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
