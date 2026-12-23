import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PARAMS,
  derivatives,
  energy,
  geometry,
  linearize,
  smallAnglePeriodFree,
  smallAnglePeriodLocked,
  stepCartPole,
  wrapPi,
  type CartPoleParams,
} from './cartpole';
import { care, careResidual, lqrDiag } from './lqr';
import { charPoly, eigvals, inv, lyap, matMul, matAdd, transpose, frob } from './linalg';
import { DEFAULT_PID, DEFAULT_SWING, pidClosedLoop, simulate, type CtrlConfig } from './controllers';

const ideal: CartPoleParams = { ...DEFAULT_PARAMS, b: 0, c: 0, trackHalf: Infinity };

/** 线性插值求过零时刻（下降→上升方向） */
function crossings(t: number[], y: number[]) {
  const out: number[] = [];
  for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) out.push(t[i - 1] + ((0 - y[i - 1]) / (y[i] - y[i - 1])) * (t[i] - t[i - 1]));
  return out;
}

function runFree(p: CartPoleParams, s0: number[], T: number, h = 1e-3) {
  let s = s0.slice();
  const t: number[] = [0];
  const S: number[][] = [s];
  const n = Math.round(T / h);
  for (let i = 1; i <= n; i++) {
    s = stepCartPole(p, s, { F: 0 }, h).s;
    t.push(i * h);
    S.push(s);
  }
  return { t, S };
}

describe('小车-倒立摆非线性模型', () => {
  it('均匀细杆转动惯量约定：I = m l²/3（l 为半杆长），J = 4ml²/3', () => {
    const g = geometry({ ...DEFAULT_PARAMS, m: 0.3, L: 0.6 });
    expect(g.l).toBeCloseTo(0.3, 12);
    expect(g.Ic).toBeCloseTo((0.3 * 0.6 * 0.6) / 12, 12);
    expect(g.J).toBeCloseTo((4 / 3) * 0.3 * 0.09, 12);
  });

  it('无阻尼无控制：10 s 内总机械能相对漂移 < 1e-6', () => {
    const p = ideal;
    const s0 = [0, 0.3, (30 * Math.PI) / 180, 0.5];
    const E0 = energy(p, s0).E;
    const { S } = runFree(p, s0, 10);
    const scale = Math.max(Math.abs(E0), p.m * geometry(p).l * p.g);
    let maxDrift = 0;
    for (const s of S) maxDrift = Math.max(maxDrift, Math.abs(energy(p, s).E - E0) / scale);
    expect(maxDrift).toBeLessThan(1e-6);
    // 同时验证摆确实做了大幅摆动（经过下垂位置）
    expect(Math.max(...S.map((s) => Math.abs(wrapPi(s[2]))))).toBeGreaterThan(3);
  });

  it('无外力时水平动量 (M+m)ẋ + m l θ̇ cosθ 守恒', () => {
    const p = ideal;
    const s0 = [0, 0.2, 2.5, 1];
    const { ml } = geometry(p);
    const px = (s: number[]) => (p.M + p.m) * s[1] + ml * s[3] * Math.cos(s[2]);
    const { S } = runFree(p, s0, 5);
    const p0 = px(s0);
    for (const s of S) expect(Math.abs(px(s) - p0)).toBeLessThan(1e-8);
  });

  it('小车固定时下垂小幅摆动周期 = 2π√(J/(m g l))', () => {
    const p: CartPoleParams = { ...ideal, cartLocked: true };
    const { t, S } = runFree(p, [0, 0, Math.PI - 0.02, 0], 10, 5e-4);
    const z = crossings(t, S.map((s) => s[3]));
    const Tm = (z[z.length - 1] - z[0]) / (z.length - 1);
    const Tth = smallAnglePeriodLocked(p);
    expect(Math.abs(Tm - Tth) / Tth).toBeLessThan(1e-4);
    // 与均匀细杆物理摆公式 2π√(2L/(3g)) 一致
    expect(Tth).toBeCloseTo(2 * Math.PI * Math.sqrt((2 * p.L) / (3 * p.g)), 10);
  });

  it('小车自由时下垂小幅摆动周期 = 2π√(Δ/((M+m)mgl))', () => {
    const p = ideal;
    const { t, S } = runFree(p, [0, 0, Math.PI - 0.02, 0], 10, 5e-4);
    const z = crossings(t, S.map((s) => s[3]));
    const Tm = (z[z.length - 1] - z[0]) / (z.length - 1);
    expect(Math.abs(Tm - smallAnglePeriodFree(p)) / smallAnglePeriodFree(p)).toBeLessThan(1e-4);
  });

  it('线性化 A、B 与数值雅可比一致', () => {
    const p = DEFAULT_PARAMS;
    const { A, B } = linearize(p);
    const eps = 1e-6;
    const s0 = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) {
      const sp = s0.slice();
      const sm = s0.slice();
      sp[j] += eps;
      sm[j] -= eps;
      const fp = derivatives(p, sp, { F: 0 });
      const fm = derivatives(p, sm, { F: 0 });
      for (let i = 0; i < 4; i++) expect(Math.abs((fp[i] - fm[i]) / (2 * eps) - A[i][j])).toBeLessThan(1e-7);
    }
    const fp = derivatives(p, s0, { F: eps });
    const fm = derivatives(p, s0, { F: -eps });
    for (let i = 0; i < 4; i++) expect(Math.abs((fp[i] - fm[i]) / (2 * eps) - B[i][0])).toBeLessThan(1e-7);
  });

  it('撞击限位：冲量使 ẋ⁺ = −eẋ⁻ 且广义动量 p_θ 守恒', () => {
    const p: CartPoleParams = { ...DEFAULT_PARAMS, trackHalf: 0.5, restitution: 0.4 };
    const { J, ml } = geometry(p);
    const s0 = [0.4995, 1.0, 0.3, 0.2];
    const r = stepCartPole(p, s0, { F: 0 }, 1e-3);
    expect(r.hit).toBe(true);
    expect(r.s[0]).toBe(0.5);
    expect(r.s[1]).toBeLessThan(0);
    // 碰前（积分后）状态重新积分一次求 p_θ 对照
    const pre = stepCartPole({ ...p, trackHalf: Infinity }, s0, { F: 0 }, 1e-3).s;
    expect(r.s[1]).toBeCloseTo(-0.4 * pre[1], 12);
    const pth = (s: number[]) => ml * Math.cos(s[2]) * s[1] + J * s[3];
    expect(pth(r.s)).toBeCloseTo(pth(pre), 12);
  });
});

describe('线性代数工具', () => {
  it('Faddeev–LeVerrier 特征多项式与已知特征值一致', () => {
    // 上三角矩阵特征值为对角元
    const A = [
      [2, 1, 0, 3],
      [0, -1, 4, 1],
      [0, 0, 3, 2],
      [0, 0, 0, -5],
    ];
    const ev = eigvals(A).map((z) => z.re).sort((a, b) => a - b);
    expect(ev[0]).toBeCloseTo(-5, 9);
    expect(ev[1]).toBeCloseTo(-1, 9);
    expect(ev[2]).toBeCloseTo(2, 9);
    expect(ev[3]).toBeCloseTo(3, 9);
    // 伴随矩阵：s³ + 6s² + 11s + 6
    const C = [
      [0, 1, 0],
      [0, 0, 1],
      [-6, -11, -6],
    ];
    const cp = charPoly(C);
    [1, 6, 11, 6].forEach((v, i) => expect(cp[i]).toBeCloseTo(v, 10));
  });

  it('Lyapunov 方程求解残差很小', () => {
    const A = [
      [-1, 2, 0],
      [0, -3, 1],
      [1, 0, -2],
    ];
    const W = [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 3],
    ];
    const X = lyap(A, W);
    const R = matAdd(matAdd(matMul(transpose(A), X), matMul(X, A)), W);
    expect(frob(R)).toBeLessThan(1e-12);
  });
});

describe('LQR（连续 Riccati 方程）', () => {
  const p = DEFAULT_PARAMS;
  const { A, B } = linearize(p);

  it('开环有一个不稳定极点 ≈ 正实根', () => {
    const ev = eigvals(A);
    expect(ev.some((z) => z.re > 1)).toBe(true);
  });

  it('K 使 A−BK 全部特征值实部为负，Riccati 残差很小，P 对称正定', () => {
    for (const [q, r] of [
      [[10, 1, 100, 1], 0.1],
      [[1, 1, 10, 1], 1],
      [[100, 10, 1000, 10], 0.01],
    ] as [number[], number][]) {
      const res = lqrDiag(A, B, q, r);
      const Acl = A.map((row, i) => row.map((v, j) => v - B[i][0] * res.K[0][j]));
      for (const z of eigvals(Acl)) expect(z.re).toBeLessThan(0);
      expect(res.residual).toBeLessThan(1e-9);
      // 正定：顺序主子式 > 0（用 Cholesky 思想：特征值全为正）
      for (const z of eigvals(res.P)) expect(z.re).toBeGreaterThan(0);
      expect(Math.abs(res.P[0][3] - res.P[3][0])).toBeLessThan(1e-9);
    }
  });

  it('标量系统 CARE 与解析解一致', () => {
    // ẋ = a x + b u, P = (a + √(a² + b² q / r)) r / b²
    const a = 2;
    const b = 3;
    const q = 5;
    const r = 0.7;
    const res = care([[a]], [[b]], [[q]], [[r]]);
    const Pth = ((a + Math.sqrt(a * a + (b * b * q) / r)) * r) / (b * b);
    expect(res.P[0][0]).toBeCloseTo(Pth, 10);
    expect(careResidual([[a]], [[b]], [[q]], [[r]], res.P)).toBeLessThan(1e-12);
    expect(inv([[r]])[0][0] * b * res.P[0][0]).toBeCloseTo(res.K[0][0], 12);
  });

  it('LQR 从 10° 初始角在非线性模型上稳定收敛到 0', () => {
    const res = lqrDiag(A, B, [10, 1, 100, 1], 0.1);
    const cfg: CtrlConfig = { mode: 'lqr', K: res.K[0], pid: DEFAULT_PID, swing: DEFAULT_SWING, Fmax: 25, xRef: 0 };
    const out = simulate(p, cfg, [0, 0, (10 * Math.PI) / 180, 0], 10);
    const last = out.S[out.S.length - 1];
    expect(Math.abs(last[2])).toBeLessThan(1e-3);
    expect(Math.abs(last[0])).toBeLessThan(1e-2);
    expect(out.sim.hits).toBe(0);
  });

  it('LQR 跟踪小车位置设定值 0.5 m 并保持平衡', () => {
    const res = lqrDiag(A, B, [10, 1, 100, 1], 0.1);
    const cfg: CtrlConfig = { mode: 'lqr', K: res.K[0], pid: DEFAULT_PID, swing: DEFAULT_SWING, Fmax: 25, xRef: 0.5 };
    const out = simulate(p, cfg, [0, 0, 0, 0], 10);
    const last = out.S[out.S.length - 1];
    expect(Math.abs(last[0] - 0.5)).toBeLessThan(1e-3);
    expect(Math.abs(last[2])).toBeLessThan(1e-3);
  });
});

describe('PID 与能量起摆', () => {
  const p = DEFAULT_PARAMS;
  const { A, B } = linearize(p);

  it('双环 PID 线性化闭环稳定，非线性仿真从 10° 收敛', () => {
    for (const z of eigvals(pidClosedLoop(A, B, DEFAULT_PID))) expect(z.re).toBeLessThan(0);
    const cfg: CtrlConfig = { mode: 'pid', K: [0, 0, 0, 0], pid: DEFAULT_PID, swing: DEFAULT_SWING, Fmax: 25, xRef: 0 };
    const out = simulate(p, cfg, [0, 0, (10 * Math.PI) / 180, 0], 20);
    const last = out.S[out.S.length - 1];
    expect(Math.abs(last[2])).toBeLessThan(2e-3);
    expect(Math.abs(last[0])).toBeLessThan(2e-2);
  });

  it('能量起摆从下垂位置起摆并切换 LQR 稳定在竖直位置，不撞限位', () => {
    const res = lqrDiag(A, B, [10, 1, 100, 1], 0.1);
    const cfg: CtrlConfig = { mode: 'swingup', K: res.K[0], pid: DEFAULT_PID, swing: DEFAULT_SWING, Fmax: 25, xRef: 0 };
    const out = simulate(p, cfg, [0, 0, Math.PI, 0], 20);
    const last = out.S[out.S.length - 1];
    expect(Math.abs(wrapPi(last[2]))).toBeLessThan(1e-3);
    expect(Math.abs(last[0])).toBeLessThan(2e-2);
    expect(out.sim.hits).toBe(0);
    expect(out.sim.ctrl.phase).toBe('balance');
  });
});
