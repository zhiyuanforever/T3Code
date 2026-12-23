/**
 * 高次多项式求根（FIR 零点用）：Aberth–Ehrlich 同步迭代。
 * 针对 FIR 系数（零点多位于单位圆附近、首尾系数可能很小）做了数值加固：
 *  - |z|>1 时用反序多项式计算牛顿比 p/p'，避免高次幂溢出；
 *  - 逐根收敛判定、无对象分配的内联复数运算，128 阶约数毫秒。
 * 系数按 z 的降幂排列：c[0] z^n + c[1] z^{n-1} + … + c[n]。
 */
import { type Complex, cx } from '../math/complex';

export function polyRoots(cIn: ArrayLike<number>): Complex[] {
  let lo = 0;
  let hi = cIn.length - 1;
  while (lo < hi && cIn[lo] === 0) lo++;
  const out: Complex[] = [];
  while (hi > lo && cIn[hi] === 0) {
    out.push(cx(0));
    hi--;
  }
  const n = hi - lo;
  if (n < 1) return out;
  const a = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) a[i] = cIn[lo + i] / cIn[lo];
  if (n === 1) return [...out, cx(-a[1])];

  // 初值：半径取 |a_n|^{1/n}（零点几何平均模），角度错开避免对称性停滞
  const r0 = Math.pow(Math.abs(a[n]), 1 / n) || 1;
  const zr = new Float64Array(n);
  const zi = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const th = (2 * Math.PI * k) / n + 0.25 + 0.1 * Math.sin(k);
    zr[k] = r0 * Math.cos(th);
    zi[k] = r0 * Math.sin(th);
  }
  const done = new Uint8Array(n);
  // 牛顿比 N = p/p'，写入 tmp
  const ratio = (xr: number, xi: number, res: Float64Array) => {
    const m2 = xr * xr + xi * xi;
    if (m2 <= 1) {
      let pr = a[0];
      let pi = 0;
      let dr = 0;
      let di = 0;
      for (let i = 1; i <= n; i++) {
        // d = d*x + p；p = p*x + a_i
        const ndr = dr * xr - di * xi + pr;
        di = dr * xi + di * xr + pi;
        dr = ndr;
        const npr = pr * xr - pi * xi + a[i];
        pi = pr * xi + pi * xr;
        pr = npr;
      }
      const d2 = dr * dr + di * di;
      if (d2 === 0) {
        res[0] = 0;
        res[1] = 0;
        res[2] = pr * pr + pi * pi === 0 ? 1 : 0;
        return;
      }
      res[0] = (pr * dr + pi * di) / d2;
      res[1] = (pi * dr - pr * di) / d2;
      res[2] = pr * pr + pi * pi === 0 ? 1 : 0;
      return;
    }
    // w = 1/x，r(w) = Σ a_k w^k，p'/p = w (n − w r'/r)
    const wr = xr / m2;
    const wi = -xi / m2;
    let rr = a[n];
    let ri = 0;
    let sr = 0;
    let si = 0;
    for (let i = n - 1; i >= 0; i--) {
      const nsr = sr * wr - si * wi + rr;
      si = sr * wi + si * wr + ri;
      sr = nsr;
      const nrr = rr * wr - ri * wi + a[i];
      ri = rr * wi + ri * wr;
      rr = nrr;
    }
    const r2 = rr * rr + ri * ri;
    if (r2 === 0) {
      res[0] = 0;
      res[1] = 0;
      res[2] = 1;
      return;
    }
    // q = w r'/r
    const tr = sr * wr - si * wi;
    const ti = sr * wi + si * wr;
    const qr = (tr * rr + ti * ri) / r2;
    const qi = (ti * rr - tr * ri) / r2;
    // p'/p = w (n − q)
    const er = n - qr;
    const ei = -qi;
    const gr = wr * er - wi * ei;
    const gi = wr * ei + wi * er;
    const g2 = gr * gr + gi * gi;
    res[0] = gr / g2;
    res[1] = -gi / g2;
    res[2] = 0;
  };
  const tmp = new Float64Array(3);
  for (let iter = 0; iter < 300; iter++) {
    let active = 0;
    for (let i = 0; i < n; i++) {
      if (done[i]) continue;
      active++;
      ratio(zr[i], zi[i], tmp);
      if (tmp[2]) {
        done[i] = 1;
        continue;
      }
      const Nr = tmp[0];
      const Ni = tmp[1];
      let sr = 0;
      let si = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dr = zr[i] - zr[j];
        const di = zi[i] - zi[j];
        const d2 = dr * dr + di * di || 1e-300;
        sr += dr / d2;
        si -= di / d2;
      }
      // w = N / (1 − N·S)
      const den_r = 1 - (Nr * sr - Ni * si);
      const den_i = -(Nr * si + Ni * sr);
      const dd = den_r * den_r + den_i * den_i;
      const wr = (Nr * den_r + Ni * den_i) / dd;
      const wi = (Ni * den_r - Nr * den_i) / dd;
      zr[i] -= wr;
      zi[i] -= wi;
      if (Math.hypot(wr, wi) <= 1e-14 * Math.max(1, Math.hypot(zr[i], zi[i]))) done[i] = 1;
    }
    if (!active) break;
  }
  for (let i = 0; i < n; i++) {
    const im = Math.abs(zi[i]) < 1e-10 * Math.max(1, Math.abs(zr[i])) ? 0 : zi[i];
    out.push(cx(zr[i], im));
  }
  return out;
}
