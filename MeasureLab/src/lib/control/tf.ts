/**
 * 传递函数基础：开环 L(s) = K·N(s)/D(s)·e^{-τs}
 * 多项式按降幂排列（与 MATLAB 一致）。
 */
import { type Poly, trim, polyMul, polyAdd, polyScale, polyvalC, polyval, polyFromRoots } from '@/lib/math/poly';
import { type Complex, cx, cmul, cdiv, cexp, cscale } from '@/lib/math/complex';

export interface LoopSystem {
  /** 分子 N(s)（不含 K） */
  num: Poly;
  /** 分母 D(s) */
  den: Poly;
  /** 开环增益 K（根轨迹参变量） */
  K: number;
  /** 纯滞后时间 τ (s)，0 表示无滞后 */
  tau: number;
}

/** 解析系数文本，如 "1 3 2" 或 "1, 3, 2" → [1, 3, 2]；非法返回 null */
export function parsePoly(text: string): Poly | null {
  const parts = text.trim().split(/[\s,;]+/).filter(Boolean);
  if (!parts.length) return null;
  const v = parts.map(Number);
  if (v.some((x) => !Number.isFinite(x))) return null;
  const t = trim(v);
  if (t.length === 1 && t[0] === 0) return null;
  return t;
}

export function formatPoly(p: Poly, digits = 6): string {
  return trim(p)
    .map((c) => String(Number(c.toPrecision(digits))))
    .join(' ');
}

/** 检查有理传递函数是否合法（真有理、非零） */
export function validateRational(num: Poly, den: Poly): string | null {
  if (![...num, ...den].every(Number.isFinite)) return '系数必须为有限实数';
  const n = trim(num);
  const d = trim(den);
  if (d.length === 1 && d[0] === 0) return '分母多项式不能为零';
  if (n.length === 1 && n[0] === 0) return '分子多项式不能为零';
  if (n.length > d.length) return '分子阶次高于分母阶次：系统非真，物理上不可实现';
  return null;
}

function fact(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/**
 * n 阶 Padé 近似 e^{-τs} ≈ P(-s)/P(s)，
 * P(s) = Σ c_k (τs)^k，c_k = (2n−k)! n! / ((2n)! k! (n−k)!)
 */
export function pade(tau: number, order: number): { num: Poly; den: Poly } {
  if (!(tau > 0) || order <= 0) return { num: [1], den: [1] };
  const n = Math.round(order);
  const num: Poly = [];
  const den: Poly = [];
  for (let i = 0; i <= n; i++) {
    const k = n - i; // 当前幂次
    const c = (fact(2 * n - k) * fact(n)) / (fact(2 * n) * fact(k) * fact(n - k));
    const v = c * Math.pow(tau, k);
    den.push(v);
    num.push(k % 2 === 0 ? v : -v);
  }
  return { num, den };
}

/** 开环的有理近似 K·N·Pn / (D·Pd)（纯滞后以 Padé 代替） */
export function rationalLoop(sys: LoopSystem, padeOrder: number): { num: Poly; den: Poly } {
  const { num: pn, den: pd } = pade(sys.tau, padeOrder);
  return { num: polyScale(polyMul(trim(sys.num), pn), sys.K), den: polyMul(trim(sys.den), pd) };
}

/** 单位负反馈闭环 T = L/(1+L) 的有理（Padé）形式 */
export function closedLoopTF(sys: LoopSystem, padeOrder: number): { num: Poly; den: Poly } {
  const L = rationalLoop(sys, padeOrder);
  return { num: L.num, den: polyAdd(L.den, L.num) };
}

/** 精确计算 L(s)（含 e^{-τs}） */
export function evalLoop(sys: LoopSystem, s: Complex): Complex {
  const v = cdiv(polyvalC(sys.num, s), polyvalC(sys.den, s));
  const d = sys.tau > 0 ? cexp(cscale(s, -sys.tau)) : cx(1);
  return cscale(cmul(v, d), sys.K);
}

/** 直流增益 num(0)/den(0) */
export function dcGain(num: Poly, den: Poly): number {
  const n0 = polyval(num, 0);
  const d0 = polyval(den, 0);
  if (d0 === 0) return n0 === 0 ? NaN : n0 > 0 ? Infinity : -Infinity;
  return n0 / d0;
}

/** 多项式末尾（s=0 处）的零系数个数，即原点根的重数 */
export function originMultiplicity(p: Poly): number {
  const t = trim(p);
  const scale = Math.max(...t.map(Math.abs), 1e-300);
  let k = 0;
  while (k < t.length - 1 && Math.abs(t[t.length - 1 - k]) <= 1e-12 * scale) k++;
  return k;
}

export interface ErrorConstants {
  /** 系统型别 ν（开环原点极点数 − 原点零点数） */
  type: number;
  Kp: number;
  Kv: number;
  Ka: number;
  essStep: number;
  essRamp: number;
  essAccel: number;
}

/** 静态误差系数 Kp、Kv、Ka 与对应稳态误差（单位负反馈、闭环稳定时有效） */
export function errorConstants(sys: LoopSystem): ErrorConstants {
  const num = trim(sys.num);
  const den = trim(sys.den);
  const nz = originMultiplicity(num);
  const pz = originMultiplicity(den);
  const type = pz - nz;
  const N1 = num.slice(0, num.length - nz);
  const D1 = den.slice(0, den.length - pz);
  const g = (sys.K * polyval(N1, 0)) / polyval(D1, 0);
  const lim = (k: number) => (type === k ? g : type > k ? Infinity : 0);
  const Kp = lim(0);
  const Kv = lim(1);
  const Ka = lim(2);
  return { type, Kp, Kv, Ka, essStep: 1 / (1 + Kp), essRamp: 1 / Kv, essAccel: 1 / Ka };
}

/* ------------------------------- 零极点编辑 ------------------------------- */

export interface RootItem {
  kind: 'real' | 'pair';
  re: number;
  /** 共轭对的虚部（取正值） */
  im: number;
}

/** 根列表 → 编辑条目（实根 / 共轭对，仅保留虚部为正的一个） */
export function rootsToItems(rs: Complex[]): RootItem[] {
  const out: RootItem[] = [];
  const r6 = (v: number) => Number(v.toPrecision(6));
  for (const r of rs) {
    const tol = 1e-7 * Math.max(1, Math.hypot(r.re, r.im));
    if (Math.abs(r.im) <= tol) out.push({ kind: 'real', re: r6(r.re), im: 0 });
    else if (r.im > 0) out.push({ kind: 'pair', re: r6(r.re), im: r6(r.im) });
  }
  return out;
}

export function itemsToRoots(items: RootItem[]): Complex[] {
  const out: Complex[] = [];
  for (const it of items) {
    if (it.kind === 'real') out.push(cx(it.re));
    else {
      out.push(cx(it.re, Math.abs(it.im)));
      out.push(cx(it.re, -Math.abs(it.im)));
    }
  }
  return out;
}

/** 零极点增益 → 多项式：N = k0·Π(s−z)，D = Π(s−p) */
export function zpkToPolys(zeros: Complex[], poles: Complex[], k0: number): { num: Poly; den: Poly } {
  return { num: polyScale(polyFromRoots(zeros), k0), den: polyFromRoots(poles) };
}
