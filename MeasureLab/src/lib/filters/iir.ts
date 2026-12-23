/**
 * IIR 滤波器设计（零极点增益 ZPK 域完成全部变换，数值稳健）：
 *   归一化模拟原型（巴特沃斯 / 切比雪夫 I 型，Ωc = 1 rad/s）
 *   → 频率预畸变 Ω = 2fs·tan(πf/fs)
 *   → 模拟频率变换（低通→低通/高通/带通/带阻）
 *   → 双线性变换 z = (2fs + s)/(2fs − s)
 *   → 二阶节（SOS）级联。
 */
import { type Complex, cx, cadd, csub, cmul, cdiv, cscale, cneg, csqrt, cabs, cconj, ONE } from '../math/complex';
import { polyFromRoots } from '../math/poly';
import type { BandType } from './fir';

export type IirType = 'butter' | 'cheby1';

export const IIR_LABELS: Record<IirType, string> = {
  butter: '巴特沃斯',
  cheby1: '切比雪夫 I 型',
};

export interface Zpk {
  z: Complex[];
  p: Complex[];
  k: number;
}

/** 二阶节 [b0, b1, b2, a0(=1), a1, a2] */
export type Sos = number[];

const clean = (c: Complex): Complex => (Math.abs(c.im) < 1e-13 * Math.max(1, Math.abs(c.re)) ? cx(c.re) : c);
const prod = (list: Complex[]): Complex => list.reduce((acc, c) => cmul(acc, c), ONE);

/** 巴特沃斯模拟原型：p_k = exp(jπ(2k+n−1)/(2n))，k = 1..n */
export function buttap(n: number): Zpk {
  const p: Complex[] = [];
  for (let k = 1; k <= n; k++) {
    const th = (Math.PI * (2 * k + n - 1)) / (2 * n);
    p.push(clean(cx(Math.cos(th), Math.sin(th))));
  }
  return { z: [], p, k: 1 };
}

/**
 * 切比雪夫 I 型模拟原型（通带边缘 Ω=1，通带纹波 rp dB）：
 * ε = √(10^{rp/10} − 1)，μ = asinh(1/ε)/n，
 * p_k = −sinh μ · sin θ_k + j cosh μ · cos θ_k，θ_k = π(2k−1)/(2n)。
 * 偶数阶时直流增益为 1/√(1+ε²)，使通带最大增益为 0 dB。
 */
export function cheb1ap(n: number, rp: number): Zpk {
  const eps = Math.sqrt(Math.pow(10, rp / 10) - 1);
  const mu = Math.asinh(1 / eps) / n;
  const p: Complex[] = [];
  for (let k = 1; k <= n; k++) {
    const th = (Math.PI * (2 * k - 1)) / (2 * n);
    p.push(clean(cx(-Math.sinh(mu) * Math.sin(th), Math.cosh(mu) * Math.cos(th))));
  }
  let k = prod(p.map(cneg)).re;
  if (n % 2 === 0) k /= Math.sqrt(1 + eps * eps);
  return { z: [], p, k };
}

/** 低通 → 低通（截止 wo rad/s） */
export function lp2lp(f: Zpk, wo: number): Zpk {
  const deg = f.p.length - f.z.length;
  return { z: f.z.map((z) => cscale(z, wo)), p: f.p.map((p) => cscale(p, wo)), k: f.k * Math.pow(wo, deg) };
}

/** 低通 → 高通：s → wo/s */
export function lp2hp(f: Zpk, wo: number): Zpk {
  const deg = f.p.length - f.z.length;
  const z = f.z.map((r) => cdiv(cx(wo), r));
  const p = f.p.map((r) => cdiv(cx(wo), r));
  for (let i = 0; i < deg; i++) z.push(cx(0));
  const k = f.k * cdiv(prod(f.z.map(cneg)), prod(f.p.map(cneg))).re;
  return { z, p, k };
}

/** 低通 → 带通：s → (s² + wo²)/(bw·s) */
export function lp2bp(f: Zpk, wo: number, bw: number): Zpk {
  const deg = f.p.length - f.z.length;
  const split = (r: Complex): Complex[] => {
    const rl = cscale(r, bw / 2);
    const d = csqrt(csub(cmul(rl, rl), cx(wo * wo)));
    return [clean(cadd(rl, d)), clean(csub(rl, d))];
  };
  const z = f.z.flatMap(split);
  const p = f.p.flatMap(split);
  for (let i = 0; i < deg; i++) z.push(cx(0));
  return { z, p, k: f.k * Math.pow(bw, deg) };
}

/** 低通 → 带阻：s → bw·s/(s² + wo²) */
export function lp2bs(f: Zpk, wo: number, bw: number): Zpk {
  const deg = f.p.length - f.z.length;
  const split = (r: Complex): Complex[] => {
    const rh = cdiv(cx(bw / 2), r);
    const d = csqrt(csub(cmul(rh, rh), cx(wo * wo)));
    return [clean(cadd(rh, d)), clean(csub(rh, d))];
  };
  const z = f.z.flatMap(split);
  const p = f.p.flatMap(split);
  for (let i = 0; i < deg; i++) {
    z.push(cx(0, wo));
    z.push(cx(0, -wo));
  }
  const k = f.k * cdiv(prod(f.z.map(cneg)), prod(f.p.map(cneg))).re;
  return { z, p, k };
}

/** 双线性变换 s = 2fs·(z−1)/(z+1)，即 z = (2fs + s)/(2fs − s) */
export function bilinearZpk(f: Zpk, fs: number): Zpk {
  const fs2 = cx(2 * fs);
  const deg = f.p.length - f.z.length;
  const z = f.z.map((r) => clean(cdiv(cadd(fs2, r), csub(fs2, r))));
  const p = f.p.map((r) => clean(cdiv(cadd(fs2, r), csub(fs2, r))));
  for (let i = 0; i < deg; i++) z.push(cx(-1));
  const k = f.k * cdiv(prod(f.z.map((r) => csub(fs2, r))), prod(f.p.map((r) => csub(fs2, r)))).re;
  return { z, p, k };
}

/** 频率预畸变：数字频率 f(Hz) → 模拟角频率 Ω = 2fs·tan(πf/fs) */
export function prewarp(f: number, fs: number): number {
  return 2 * fs * Math.tan((Math.PI * f) / fs);
}

export interface IirSpec {
  type: IirType;
  band: BandType;
  /** 原型阶数 n（带通/带阻实际阶数为 2n） */
  order: number;
  fs: number;
  f1: number;
  f2?: number;
  /** 切比雪夫通带纹波 dB */
  rp?: number;
}

/** 完整 IIR 设计，返回数字 ZPK */
export function iirDesign(spec: IirSpec): Zpk {
  const n = Math.max(1, Math.round(spec.order));
  const nyq = spec.fs / 2;
  const f1 = Math.min(Math.max(spec.f1, 1e-6 * spec.fs), nyq * (1 - 1e-4));
  const f2 = Math.min(Math.max(spec.f2 ?? f1, f1 * (1 + 1e-6)), nyq * (1 - 1e-4));
  const proto = spec.type === 'butter' ? buttap(n) : cheb1ap(n, spec.rp ?? 1);
  const w1 = prewarp(f1, spec.fs);
  const w2 = prewarp(f2, spec.fs);
  let analog: Zpk;
  switch (spec.band) {
    case 'lowpass':
      analog = lp2lp(proto, w1);
      break;
    case 'highpass':
      analog = lp2hp(proto, w1);
      break;
    case 'bandpass':
      analog = lp2bp(proto, Math.sqrt(w1 * w2), w2 - w1);
      break;
    case 'bandstop':
      analog = lp2bs(proto, Math.sqrt(w1 * w2), w2 - w1);
      break;
  }
  return bilinearZpk(analog, spec.fs);
}

/** 由根构造 z⁻¹ 多项式系数 ∏(1 − r·z⁻¹)，补零到长度 len */
function rootsToCoeffs(rs: Complex[], len: number): number[] {
  const c = polyFromRoots(rs);
  while (c.length < len) c.push(0);
  return c;
}

/** ZPK → 直接型传递函数 b(z⁻¹)/a(z⁻¹) */
export function zpk2tf(f: Zpk): { b: number[]; a: number[] } {
  const len = Math.max(f.z.length, f.p.length) + 1;
  const b = rootsToCoeffs(f.z, len).map((c) => c * f.k);
  const a = rootsToCoeffs(f.p, len);
  return { b, a };
}

/** 将根按“共轭对 / 实根对 / 单个实根”分组 */
function groupRoots(rs: Complex[]): Complex[][] {
  const tol = 1e-9;
  const reals: number[] = [];
  const pos: Complex[] = [];
  for (const r of rs) {
    if (Math.abs(r.im) <= tol * Math.max(1, cabs(r))) reals.push(r.re);
    else if (r.im > 0) pos.push(r);
  }
  const groups: Complex[][] = pos.map((r) => [r, cconj(r)]);
  // 实根按到单位圆的距离排序后两两配对
  reals.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  for (let i = 0; i < reals.length; i += 2) {
    groups.push(i + 1 < reals.length ? [cx(reals[i]), cx(reals[i + 1])] : [cx(reals[i])]);
  }
  return groups;
}

const groupRadius = (g: Complex[]) => Math.max(...g.map(cabs));

/**
 * ZPK → 二阶节级联（零极点就近配对）。
 * 极点最靠近单位圆的节优先挑选最近的零点，最终按极点半径从小到大排列（最“尖锐”的节放最后），
 * 总增益 k 放入第一节。
 */
export function zpk2sos(f: Zpk): Sos[] {
  const pg = groupRoots(f.p);
  const zg = groupRoots(f.z);
  if (pg.length === 0 && zg.length === 0) return [[f.k, 0, 0, 1, 0, 0]];
  // 零点组多于极点组时补“空极点组”（极点在原点）
  while (pg.length < zg.length) pg.push([]);
  const order = pg.map((_, i) => i).sort((i, j) => (pg[j].length ? groupRadius(pg[j]) : 0) - (pg[i].length ? groupRadius(pg[i]) : 0));
  const used = new Array<boolean>(zg.length).fill(false);
  const pairs: { p: Complex[]; z: Complex[] }[] = [];
  for (const i of order) {
    const p = pg[i];
    const ref = p.length ? p[0] : cx(0);
    let best = -1;
    let bestScore = Infinity;
    for (let j = 0; j < zg.length; j++) {
      if (used[j]) continue;
      const sizePenalty = p.length && zg[j].length !== p.length ? 1e6 : 0;
      const d = Math.min(...zg[j].map((z) => cabs(csub(z, ref)))) + sizePenalty;
      if (d < bestScore) {
        bestScore = d;
        best = j;
      }
    }
    if (best >= 0) used[best] = true;
    pairs.push({ p, z: best >= 0 ? zg[best] : [] });
  }
  pairs.sort((u, v) => (u.p.length ? groupRadius(u.p) : 0) - (v.p.length ? groupRadius(v.p) : 0));
  return pairs.map((s, idx) => {
    const b = rootsToCoeffs(s.z, 3).slice(0, 3);
    const a = rootsToCoeffs(s.p, 3).slice(0, 3);
    const g = idx === 0 ? f.k : 1;
    return [b[0] * g, b[1] * g, b[2] * g, a[0], a[1], a[2]];
  });
}
