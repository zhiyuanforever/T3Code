/** 复数运算工具（不可变对象） */
export interface Complex {
  re: number;
  im: number;
}

export const cx = (re: number, im = 0): Complex => ({ re, im });
export const ZERO: Complex = { re: 0, im: 0 };
export const ONE: Complex = { re: 1, im: 0 };

export const cadd = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const csub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
export const cmul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export const cdiv = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
export const cscale = (a: Complex, k: number): Complex => ({ re: a.re * k, im: a.im * k });
export const cabs = (a: Complex): number => Math.hypot(a.re, a.im);
export const carg = (a: Complex): number => Math.atan2(a.im, a.re);
export const cconj = (a: Complex): Complex => ({ re: a.re, im: -a.im });
export const cneg = (a: Complex): Complex => ({ re: -a.re, im: -a.im });
export const cexp = (a: Complex): Complex => {
  const e = Math.exp(a.re);
  return { re: e * Math.cos(a.im), im: e * Math.sin(a.im) };
};
export const cpolar = (r: number, theta: number): Complex => ({ re: r * Math.cos(theta), im: r * Math.sin(theta) });
export const csqrt = (a: Complex): Complex => {
  const r = cabs(a);
  const re = Math.sqrt((r + a.re) / 2);
  const im = Math.sign(a.im || 1) * Math.sqrt(Math.max(0, (r - a.re) / 2));
  return { re, im };
};
export const cpow = (a: Complex, n: number): Complex => {
  let r: Complex = ONE;
  for (let i = 0; i < n; i++) r = cmul(r, a);
  return r;
};
export const ceq = (a: Complex, b: Complex, tol = 1e-9) => Math.abs(a.re - b.re) < tol && Math.abs(a.im - b.im) < tol;

export function formatComplex(a: Complex, digits = 3): string {
  const re = a.re.toFixed(digits);
  if (Math.abs(a.im) < 10 ** -digits) return re;
  const sign = a.im >= 0 ? '+' : '−';
  return `${re} ${sign} j${Math.abs(a.im).toFixed(digits)}`;
}
