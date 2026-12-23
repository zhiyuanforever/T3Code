/**
 * 测量误差与不确定度评定（依据 JJF 1059.1 / GUM）
 *  - 贝塞尔公式实验标准差、A 类不确定度 u_A = s/√n
 *  - B 类不确定度：均匀分布 a/√3、三角分布 a/√6、正态分布 a/k
 *  - 合成标准不确定度 u_c = √(u_A² + u_B²)，扩展不确定度 U = k·u_c
 *  - Welch–Satterthwaite 有效自由度与 t 分布包含因子
 *  - 粗大误差判别：拉依达 3σ 准则、格拉布斯准则
 */
import { gaussian, mean, seededRandom, std } from '@/lib/math/stats';

/**
 * 模拟等精度重复测量：真值 + 正态随机误差；可在第 outlier.index 次植入 ±k·σ 的粗大误差
 */
export function simulateRepeated(trueValue: number, sigma: number, n: number, seed: number, outlier?: { index: number; k: number }): number[] {
  const rand = seededRandom(seed);
  const values = Array.from({ length: n }, () => trueValue + sigma * gaussian(rand));
  if (outlier && outlier.index >= 0 && outlier.index < n) {
    const sign = rand() < 0.5 ? -1 : 1;
    values[outlier.index] = trueValue + sign * outlier.k * sigma;
  }
  return values;
}

/* ------------------------------ t 分布 ------------------------------ */

function lnGamma(x: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function betacf(a: number, b: number, x: number): number {
  const FPMIN = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

/** 正则化不完全贝塔函数 I_x(a, b) */
export function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** t 分布上侧尾概率 P(T > t)，t ≥ 0 */
function tUpperTail(t: number, nu: number): number {
  return 0.5 * betaInc(nu / 2, 0.5, nu / (nu + t * t));
}

/** t 分布累积分布函数 */
export function tCdf(t: number, nu: number): number {
  const tail = tUpperTail(Math.abs(t), nu);
  return t >= 0 ? 1 - tail : tail;
}

/** t 分布分位数：P(T ≤ t) = p */
export function tQuantile(p: number, nu: number): number {
  if (p === 0.5) return 0;
  if (p < 0.5) return -tQuantile(1 - p, nu);
  if (!Number.isFinite(nu) || nu > 1e7) return normalQuantile(p);
  const q = 1 - p;
  let lo = 0;
  let hi = 1;
  while (tUpperTail(hi, nu) > q && hi < 1e12) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (tUpperTail(mid, nu) > q) lo = mid;
    else hi = mid;
    if (hi - lo < 1e-12 * Math.max(1, hi)) break;
  }
  return (lo + hi) / 2;
}

/** 标准正态分位数（Acklam 有理逼近，相对误差 < 1.2e-9） */
export function normalQuantile(p: number): number {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ---------------------------- 基本统计量 ---------------------------- */

export interface Describe {
  n: number;
  mean: number;
  /** 实验标准差（贝塞尔公式） */
  s: number;
  /** 平均值的实验标准差 s/√n */
  sMean: number;
  min: number;
  max: number;
}

export function describe(values: number[]): Describe {
  const n = values.length;
  const s = std(values);
  return { n, mean: mean(values), s, sMean: n > 0 ? s / Math.sqrt(n) : NaN, min: Math.min(...values), max: Math.max(...values) };
}

export function normalPdf(x: number, mu: number, sigma: number): number {
  return Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
}

/* ---------------------------- 粗大误差判别 ---------------------------- */

export interface OutlierStep {
  n: number;
  mean: number;
  s: number;
  /** 最大残差绝对值对应的数据下标 */
  index: number;
  /** 最大 |v| */
  maxV: number;
  /** 判别统计量（3σ：|v|；格拉布斯：G = |v|/s） */
  stat: number;
  /** 临界值（3σ：3s；格拉布斯：G0(n, α)） */
  limit: number;
  rejected: boolean;
}

export interface OutlierResult {
  outliers: number[];
  kept: number[];
  steps: OutlierStep[];
}

function iterativeTest(values: number[], crit: (n: number, s: number, maxV: number) => { stat: number; limit: number }, minN: number): OutlierResult {
  let kept = values.map((_, i) => i);
  const outliers: number[] = [];
  const steps: OutlierStep[] = [];
  while (kept.length >= minN) {
    const vals = kept.map((i) => values[i]);
    const m = mean(vals);
    const s = std(vals);
    let index = kept[0];
    let maxV = -1;
    for (const i of kept) {
      const v = Math.abs(values[i] - m);
      if (v > maxV) {
        maxV = v;
        index = i;
      }
    }
    const { stat, limit } = crit(kept.length, s, maxV);
    const rejected = s > 0 && stat > limit;
    steps.push({ n: kept.length, mean: m, s, index, maxV, stat, limit, rejected });
    if (!rejected) break;
    outliers.push(index);
    kept = kept.filter((i) => i !== index);
  }
  return { outliers, kept, steps };
}

/** 拉依达（3σ）准则，逐个剔除，n ≤ 10 时理论上无法检出 */
export function pautaTest(values: number[]): OutlierResult {
  return iterativeTest(values, (_n, s, maxV) => ({ stat: maxV, limit: 3 * s }), 3);
}

/**
 * 格拉布斯临界值 G0(n, α)（单侧检验，与国内教材附表一致）：
 *   G0 = (n − 1)/√n · √[t² / (n − 2 + t²)]，t = t_{1−α/n}(n − 2)
 */
export function grubbsCritical(n: number, alpha: number): number {
  if (n < 3) return NaN;
  const t = tQuantile(1 - alpha / n, n - 2);
  return ((n - 1) / Math.sqrt(n)) * Math.sqrt((t * t) / (n - 2 + t * t));
}

/** 格拉布斯准则，逐个剔除 */
export function grubbsTest(values: number[], alpha = 0.05): OutlierResult {
  return iterativeTest(values, (n, s, maxV) => ({ stat: s > 0 ? maxV / s : 0, limit: grubbsCritical(n, alpha) }), 3);
}

/* ---------------------------- 不确定度评定 ---------------------------- */

export type BDist = 'uniform' | 'triangular' | 'normal';
export type Coverage = 'k2' | 'k3' | 't95';

/** B 类标准不确定度：半宽 a，分布与包含因子 */
export function typeB(a: number, dist: BDist, kNormal = 3): number {
  if (dist === 'uniform') return a / Math.sqrt(3);
  if (dist === 'triangular') return a / Math.sqrt(6);
  return a / kNormal;
}

export interface UncertaintyBudget {
  n: number;
  mean: number;
  s: number;
  uA: number;
  uB: number;
  uc: number;
  /** 有效自由度 */
  nuEff: number;
  k: number;
  U: number;
  /** 相对扩展不确定度 */
  Urel: number;
  kLabel: string;
}

export function uncertaintyBudget(values: number[], o: { a: number; dist: BDist; kNormal?: number; coverage: Coverage }): UncertaintyBudget {
  const d = describe(values);
  const uA = d.sMean;
  const uB = typeB(o.a, o.dist, o.kNormal ?? 3);
  const uc = Math.sqrt(uA * uA + uB * uB);
  // Welch–Satterthwaite：B 类分量视为可靠（ν_B → ∞）
  const nuEff = uA > 0 && d.n > 1 ? (d.n - 1) * (uc / uA) ** 4 : Infinity;
  let k: number;
  let kLabel: string;
  if (o.coverage === 'k2') {
    k = 2;
    kLabel = 'k=2';
  } else if (o.coverage === 'k3') {
    k = 3;
    kLabel = 'k=3';
  } else {
    const nu = Number.isFinite(nuEff) ? Math.floor(nuEff) : Infinity;
    k = tQuantile(0.975, nu);
    kLabel = `k=t₉₅(${Number.isFinite(nu) ? nu : '∞'})=${k.toFixed(2)}`;
  }
  const U = k * uc;
  return { n: d.n, mean: d.mean, s: d.s, uA, uB, uc, nuEff, k, U, Urel: U / Math.abs(d.mean), kLabel };
}

/** 按不确定度保留 sig 位有效数字修约，并将测量值修约到同一位 */
export function roundResult(value: number, U: number, sig = 2): { value: string; U: string; decimals: number } {
  if (!(U > 0) || !Number.isFinite(U)) return { value: String(Number(value.toPrecision(6))), U: '0', decimals: 0 };
  const e = Math.floor(Math.log10(U));
  let dec = sig - 1 - e;
  let Ur = Math.round(U * 10 ** dec) / 10 ** dec;
  if (Ur >= 10 ** (e + 1) - 1e-15 * 10 ** (e + 1)) {
    dec -= 1;
    Ur = Math.round(U * 10 ** dec) / 10 ** dec;
  }
  const vr = Math.round(value * 10 ** dec) / 10 ** dec;
  const d = Math.max(0, dec);
  return { value: vr.toFixed(d), U: Ur.toFixed(d), decimals: dec };
}

/** 测量结果表达式，如 "R = (138.51 ± 0.12) Ω, k=2" */
export function formatResult(symbol: string, value: number, U: number, unit: string, kLabel: string): string {
  const r = roundResult(value, U);
  return `${symbol} = (${r.value} ± ${r.U}) ${unit}, ${kLabel}`;
}

/* ------------------------------ 直方图 ------------------------------ */

export interface Histogram {
  edges: number[];
  centers: number[];
  counts: number[];
  width: number;
}

export function histogram(values: number[], bins?: number): Histogram {
  const n = values.length;
  const nb = bins ?? Math.max(5, Math.ceil(Math.log2(Math.max(1, n)) + 1));
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (!(hi > lo)) {
    lo -= 0.5;
    hi += 0.5;
  }
  const width = (hi - lo) / nb;
  const edges = Array.from({ length: nb + 1 }, (_, i) => lo + i * width);
  const counts = new Array(nb).fill(0);
  for (const v of values) {
    let i = Math.floor((v - lo) / width);
    if (i >= nb) i = nb - 1;
    if (i < 0) i = 0;
    counts[i]++;
  }
  const centers = counts.map((_, i) => lo + (i + 0.5) * width);
  return { edges, centers, counts, width };
}
