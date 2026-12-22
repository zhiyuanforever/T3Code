/** 常微分方程数值积分 */
export type Deriv = (t: number, y: number[]) => number[];

/** 经典四阶 Runge–Kutta 单步 */
export function rk4Step(f: Deriv, t: number, y: number[], h: number): number[] {
  const n = y.length;
  const k1 = f(t, y);
  const y2 = new Array<number>(n);
  for (let i = 0; i < n; i++) y2[i] = y[i] + (h / 2) * k1[i];
  const k2 = f(t + h / 2, y2);
  const y3 = new Array<number>(n);
  for (let i = 0; i < n; i++) y3[i] = y[i] + (h / 2) * k2[i];
  const k3 = f(t + h / 2, y3);
  const y4 = new Array<number>(n);
  for (let i = 0; i < n; i++) y4[i] = y[i] + h * k3[i];
  const k4 = f(t + h, y4);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) out[i] = y[i] + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return out;
}

/** 以固定步长积分，返回采样时刻与状态 */
export function integrate(f: Deriv, y0: number[], t0: number, t1: number, h: number) {
  const steps = Math.max(1, Math.round((t1 - t0) / h));
  const dt = (t1 - t0) / steps;
  const t: number[] = [t0];
  const y: number[][] = [y0.slice()];
  let cur = y0.slice();
  for (let i = 1; i <= steps; i++) {
    cur = rk4Step(f, t0 + (i - 1) * dt, cur, dt);
    t.push(t0 + i * dt);
    y.push(cur);
  }
  return { t, y };
}
