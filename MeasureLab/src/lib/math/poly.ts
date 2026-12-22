/**
 * 多项式工具。系数按降幂排列（与 MATLAB 约定一致）：
 * [1, 2, 3] 表示 s² + 2s + 3。
 */
import { type Complex, cx, cadd, cmul, csub, cdiv, cabs, ONE } from './complex';

export type Poly = number[];

/** 去除前导零 */
export function trim(p: Poly, eps = 0): Poly {
  let i = 0;
  while (i < p.length - 1 && Math.abs(p[i]) <= eps) i++;
  return p.slice(i);
}

export const degree = (p: Poly) => trim(p).length - 1;

export function polyval(p: Poly, x: number): number {
  let y = 0;
  for (const c of p) y = y * x + c;
  return y;
}

export function polyvalC(p: Poly, z: Complex): Complex {
  let y: Complex = cx(0);
  for (const c of p) y = cadd(cmul(y, z), cx(c));
  return y;
}

export function polyAdd(a: Poly, b: Poly): Poly {
  const n = Math.max(a.length, b.length);
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < a.length; i++) out[n - a.length + i] += a[i];
  for (let i = 0; i < b.length; i++) out[n - b.length + i] += b[i];
  return trim(out);
}

export function polyMul(a: Poly, b: Poly): Poly {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) out[i + j] += a[i] * b[j];
  return out;
}

export const polyScale = (p: Poly, k: number): Poly => p.map((c) => c * k);

export function polyDeriv(p: Poly): Poly {
  const n = p.length - 1;
  if (n <= 0) return [0];
  return p.slice(0, -1).map((c, i) => c * (n - i));
}

/** 由根构造实系数多项式（复根需共轭成对） */
export function polyFromRoots(roots: Complex[]): Poly {
  let p: Complex[] = [ONE];
  for (const r of roots) {
    const next: Complex[] = new Array(p.length + 1).fill(null).map(() => cx(0));
    for (let i = 0; i < p.length; i++) {
      next[i] = cadd(next[i], p[i]);
      next[i + 1] = csub(next[i + 1], cmul(p[i], r));
    }
    p = next;
  }
  return p.map((c) => c.re);
}

/**
 * 求多项式全部根：Aberth–Ehrlich 迭代 + 牛顿精修。
 * 返回结果按实部、虚部排序。
 */
export function roots(pIn: Poly): Complex[] {
  let p = trim(pIn);
  const out: Complex[] = [];
  // 去掉零根
  while (p.length > 1 && p[p.length - 1] === 0) {
    out.push(cx(0));
    p = p.slice(0, -1);
  }
  const n = p.length - 1;
  if (n < 1) return out;
  const a0 = p[0];
  const q = p.map((c) => c / a0);
  if (n === 1) return sortRoots([...out, cx(-q[1])]);
  if (n === 2) {
    const [, b, c] = q;
    const d = b * b - 4 * c;
    if (d >= 0) {
      const s = Math.sqrt(d);
      // 数值稳定的求根公式
      const r1 = (-b - Math.sign(b || 1) * s) / 2;
      const r2 = r1 !== 0 ? c / r1 : (-b + Math.sign(b || 1) * s) / 2;
      return sortRoots([...out, cx(r1), cx(r2)]);
    }
    const s = Math.sqrt(-d) / 2;
    return sortRoots([...out, cx(-b / 2, s), cx(-b / 2, -s)]);
  }
  const dq = polyDeriv(q);
  // 初值：Cauchy 上界圆周分布
  let bound = 0;
  for (let i = 1; i <= n; i++) bound = Math.max(bound, Math.abs(q[i]));
  const R = 1 + bound;
  const radius = Math.min(R, Math.max(0.5, Math.pow(Math.abs(q[n]), 1 / n)));
  let z: Complex[] = Array.from({ length: n }, (_, k) => {
    const th = (2 * Math.PI * k) / n + 0.4;
    return cx(radius * Math.cos(th), radius * Math.sin(th));
  });
  for (let iter = 0; iter < 500; iter++) {
    let maxStep = 0;
    const next = z.map((zi, i) => {
      const pv = polyvalC(q, zi);
      const dv = polyvalC(dq, zi);
      if (cabs(pv) === 0) return zi;
      const ratio = cdiv(pv, dv);
      let sum = cx(0);
      for (let j = 0; j < n; j++) if (j !== i) sum = cadd(sum, cdiv(ONE, csub(zi, z[j])));
      const w = cdiv(ratio, csub(ONE, cmul(ratio, sum)));
      maxStep = Math.max(maxStep, cabs(w) / Math.max(1, cabs(zi)));
      return csub(zi, w);
    });
    z = next;
    if (maxStep < 1e-14) break;
  }
  // 清理接近实轴的小虚部
  z = z.map((r) => (Math.abs(r.im) < 1e-9 * Math.max(1, Math.abs(r.re)) ? cx(r.re) : r));
  return sortRoots([...out, ...z]);
}

export function sortRoots(r: Complex[]): Complex[] {
  return [...r].sort((a, b) => a.re - b.re || a.im - b.im);
}

/** 格式化多项式为 LaTeX，变量名默认为 s */
export function polyToTex(p: Poly, v = 's', digits = 3): string {
  const t = trim(p);
  const n = t.length - 1;
  const terms: string[] = [];
  t.forEach((c, i) => {
    if (c === 0) return;
    const pow = n - i;
    const abs = Math.abs(c);
    const coef = abs === 1 && pow > 0 ? '' : Number(abs.toPrecision(digits + 1)).toString();
    const varPart = pow === 0 ? '' : pow === 1 ? v : `${v}^{${pow}}`;
    const sign = c < 0 ? '-' : terms.length ? '+' : '';
    terms.push(`${sign}${coef}${varPart}`);
  });
  return terms.length ? terms.join(' ') : '0';
}
