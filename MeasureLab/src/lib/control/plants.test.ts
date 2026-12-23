import { describe, expect, it } from 'vitest';
import {
  PlantSim,
  dcMotorModel,
  fopdtModel,
  fopdtUltimate,
  furnaceModel,
  identifyFopdt,
  lagChainModel,
  motorSteadySpeed,
  secondOrderModel,
  stepTest,
  substepFor,
  tankLinearized,
  tankModel,
  tankSteadyLevel,
  G,
  LPM,
} from './plants';

function runOpenLoop(sim: PlantSim, u: number, tEnd: number, d = 0) {
  const t: number[] = [0];
  const y: number[] = [sim.y];
  const n = Math.round(tEnd / sim.h);
  for (let k = 1; k <= n; k++) {
    sim.step(u, d);
    t.push(k * sim.h);
    y.push(sim.y);
  }
  return { t, y };
}

describe('一阶惯性 + 纯滞后对象', () => {
  it('阶跃响应与解析解 K(1−e^{−(t−τ)/T}) 一致，滞后期间输出为 0', () => {
    const K = 2;
    const T = 5;
    const tau = 1.2;
    const sim = new PlantSim(fopdtModel({ K, T, tau }), 0.01);
    const { t, y } = runOpenLoop(sim, 1, 30);
    let maxErr = 0;
    for (let i = 0; i < t.length; i++) {
      const exact = t[i] <= tau ? 0 : K * (1 - Math.exp(-(t[i] - tau) / T));
      maxErr = Math.max(maxErr, Math.abs(y[i] - exact));
      if (t[i] < tau - 1e-9) expect(y[i]).toBe(0);
    }
    expect(maxErr).toBeLessThan(1e-6);
  });

  it('环形缓冲滞后：改变积分步长后滞后时间保持不变', () => {
    const sim = new PlantSim(fopdtModel({ K: 1, T: 1, tau: 0.5 }), 0.01);
    expect(sim.delaySamples).toBe(50);
    sim.setStep(0.005);
    expect(sim.delaySamples).toBe(100);
  });

  it('临界增益（相位交界）：K=1,T=1,L=1 时 ωu≈2.0288、Ku≈2.2618', () => {
    const r = fopdtUltimate(1, 1, 1);
    expect(r.wu).toBeCloseTo(2.0288, 3);
    expect(r.Ku).toBeCloseTo(Math.sqrt(1 + 2.0288 ** 2), 3);
    // 满足相位条件 −atan(ωT) − ωL = −π
    expect(Math.atan(r.wu) + r.wu).toBeCloseTo(Math.PI, 9);
  });

  it('两点法辨识可恢复 K、T、L（误差 < 1%）', () => {
    const res = stepTest(fopdtModel({ K: 1.5, T: 8, tau: 2 }), 0, 2);
    expect(res.ok).toBe(true);
    expect(res.K).toBeCloseTo(1.5, 2);
    expect(Math.abs(res.T - 8) / 8).toBeLessThan(0.01);
    expect(Math.abs(res.L - 2) / 2).toBeLessThan(0.01);
  });

  it('identifyFopdt 对解析数据的结果', () => {
    const t = Array.from({ length: 4001 }, (_, i) => i * 0.01);
    const y = t.map((v) => (v < 3 ? 0 : 4 * (1 - Math.exp(-(v - 3) / 6))));
    const id = identifyFopdt(t, y, 2, 0, 4);
    expect(id.K).toBeCloseTo(2, 6);
    expect(id.T).toBeCloseTo(6, 1);
    expect(id.L).toBeCloseTo(3, 1);
  });
});

describe('二阶系统', () => {
  it('欠阻尼阶跃响应与解析解一致', () => {
    const wn = 3;
    const zeta = 0.25;
    const K = 1.5;
    const sim = new PlantSim(secondOrderModel({ K, wn, zeta }), 0.002);
    const { t, y } = runOpenLoop(sim, 1, 10);
    const wd = wn * Math.sqrt(1 - zeta ** 2);
    const phi = Math.acos(zeta);
    let maxErr = 0;
    for (let i = 0; i < t.length; i++) {
      const exact = K * (1 - (Math.exp(-zeta * wn * t[i]) / Math.sqrt(1 - zeta ** 2)) * Math.sin(wd * t[i] + phi));
      maxErr = Math.max(maxErr, Math.abs(y[i] - exact));
    }
    expect(maxErr).toBeLessThan(1e-6);
  });
});

describe('直流电机', () => {
  const p = { R: 1, L: 0.01, Kt: 0.05, Ke: 0.05, J: 5e-4, b: 1e-4 };

  it('稳态转速 ω = (Kt V − R T_L)/(R b + Kt Ke)', () => {
    const m = dcMotorModel({ ...p, output: 'speed' });
    const sim = new PlantSim(m, m.maxStep);
    runOpenLoop(sim, 12, 3, 0.02);
    expect(sim.y).toBeCloseTo(motorSteadySpeed(p, 12, 0.02), 3);
    // 稳态电流 i = (b ω + T_L)/Kt
    expect(sim.x[0]).toBeCloseTo((p.b * sim.y + 0.02) / p.Kt, 4);
  });

  it('位置输出为转速的积分', () => {
    const m = dcMotorModel({ ...p, output: 'position' });
    const sim = new PlantSim(m, m.maxStep);
    const { t, y } = runOpenLoop(sim, 6, 3);
    const w = motorSteadySpeed(p, 6);
    // 稳态后 θ 斜率 = ω
    const i1 = Math.round(2 / sim.h);
    const slope = (y[y.length - 1] - y[i1]) / (t[t.length - 1] - t[i1]);
    expect(slope).toBeCloseTo(w, 2);
  });
});

describe('水箱液位（Torricelli 出流）', () => {
  const p = { A: 0.005, a: 5e-5, Hmax: 1, h0: 0 };

  it('稳态液位 h = (q_in/(a√(2g)))²', () => {
    const m = tankModel(p);
    const qLpm = 6;
    const sim = new PlantSim(m, 0.02);
    runOpenLoop(sim, qLpm, 400);
    const h = tankSteadyLevel(qLpm * LPM, p.a);
    expect(h).toBeCloseTo((1e-4 / (5e-5 * Math.sqrt(2 * G))) ** 2, 12);
    expect(sim.y / 100).toBeCloseTo(h, 4);
  });

  it('质量守恒：出流为 0 时液位线性上升 dh/dt = q/A', () => {
    const m = tankModel({ ...p, a: 0 });
    const sim = new PlantSim(m, 0.02);
    runOpenLoop(sim, 3, 10);
    expect(sim.y / 100).toBeCloseTo((3 * LPM * 10) / p.A, 6);
  });

  it('线性化时间常数 T = 2Ah₀/q₀', () => {
    const h0 = 0.2;
    const lin = tankLinearized(p, h0);
    const q0 = p.a * Math.sqrt(2 * G * h0);
    expect(lin.T).toBeCloseTo((2 * p.A * h0) / q0, 9);
  });

  it('液位不会为负，也不会超过水箱高度', () => {
    const sim = new PlantSim(tankModel({ ...p, h0: 0.05 }), 0.02);
    runOpenLoop(sim, 0, 200, 5);
    expect(sim.y).toBeGreaterThanOrEqual(0);
    const sim2 = new PlantSim(tankModel({ ...p, a: 1e-6 }), 0.02);
    runOpenLoop(sim2, 10, 2000);
    expect(sim2.y).toBeLessThanOrEqual(100);
  });
});

describe('加热炉', () => {
  it('稳态温度 T = Ta + R(P − P_d)，滞后期间温度不变', () => {
    const p = { C: 300, Rth: 0.2, tau: 5, Ta: 25 };
    const m = furnaceModel(p);
    const sim = new PlantSim(m, substepFor(1, m.maxStep));
    runOpenLoop(sim, 800, 900, 100);
    expect(sim.y).toBeCloseTo(25 + 0.2 * 700, 2);
    const sim2 = new PlantSim(m, 0.05);
    const { t, y } = runOpenLoop(sim2, 800, 20);
    for (let i = 0; i < t.length; i++) {
      if (t[i] <= 5 + 1e-9) expect(y[i]).toBe(25);
      else expect(y[i]).toBeGreaterThan(25);
    }
    // 滞后后初始升温速率 dT/dt = P/C
    const i6 = Math.round(5.5 / 0.05);
    expect((y[i6 + 1] - y[i6]) / 0.05).toBeCloseTo((800 - (y[i6] - 25) / 0.2) / 300, 2);
  });
});

describe('多容对象 1/(s+1)³', () => {
  it('阶跃响应与解析解 1 − e^{−t}(1 + t + t²/2) 一致', () => {
    const sim = new PlantSim(lagChainModel(1, [1, 1, 1]), 0.01);
    const { t, y } = runOpenLoop(sim, 1, 12);
    let maxErr = 0;
    for (let i = 0; i < t.length; i++) maxErr = Math.max(maxErr, Math.abs(y[i] - (1 - Math.exp(-t[i]) * (1 + t[i] + t[i] ** 2 / 2))));
    expect(maxErr).toBeLessThan(1e-7);
  });
});
