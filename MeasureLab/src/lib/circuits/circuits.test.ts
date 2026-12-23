import { describe, expect, it } from 'vitest';
import { cabs, carg } from '../math/complex';
import {
  bode,
  characteristics,
  criticalR,
  cutoffFrequencies,
  dcSteady,
  freqRange,
  outputs,
  peakResponse,
  phasors,
  sinePower,
  stepFrom,
  transfer,
  type CircuitParams,
} from './model';
import { defaultSource, sourceRms, sourceValue, type SourceParams } from './source';
import { CircuitEngine, maxNormError, meanOf, rmsOf, simulate, stepMeasure, wholePeriodRange } from './engine';

describe('circuits 物理模型与数值引擎', () => {
  it('RC 串联阶跃响应：t = τ 时 vC = (1 − 1/e)E ≈ 63.212%，RK4 与解析解误差 < 1e-5', () => {
    const p: CircuitParams = { topology: 'rc', R: 1000, L: 0.01, C: 1e-6 }; // τ = 1 ms
    const E = 10;
    const ch = characteristics(p);
    expect(ch.order).toBe(1);
    expect(ch.tau).toBeCloseTo(1e-3, 12);
    expect(ch.fc).toBeCloseTo(1 / (2 * Math.PI * 1e-3), 8);

    // 解析解在 t = τ
    const [vCTau] = stepFrom(p, E, [0, 0], ch.tau);
    const expected = E * (1 - Math.exp(-1));
    expect(vCTau / E).toBeCloseTo(0.6321205588, 7);
    expect(vCTau).toBeCloseTo(expected, 10);

    // 数值仿真：直接步进到 5τ，检查 t = τ 点和全局最大归一化误差
    const sim = simulate(p, defaultSource({ type: 'step', amp: E }), [0, 0], 5 * ch.tau, 500);
    expect(sim.method).toBe('rk4');
    // 第 100 个点对应 t = 5τ * (100/500) = τ
    expect(sim.t[100]).toBeCloseTo(ch.tau, 12);
    expect(sim.vC[100] / E).toBeCloseTo(1 - Math.exp(-1), 6);
    expect(Math.abs(sim.vC[100] / E - 0.63212)).toBeLessThan(1e-4);

    const err = maxNormError(sim.vC, sim.avC);
    expect(err).toBeLessThan(1e-5);

    const m = stepMeasure(p, E, 6 * ch.tau, 2000);
    expect(m.t632).toBeCloseTo(ch.tau, 6);
    expect(m.maxErr).toBeLessThan(1e-5);
  });

  it('RL 串联阶跃响应：t = τ = L/R 时 iL = 63.212%·(E/R)，RK4 与解析解误差 < 1e-5', () => {
    const p: CircuitParams = { topology: 'rl', R: 100, L: 0.05, C: 1e-6 }; // τ = 0.5 ms
    const E = 5;
    const ch = characteristics(p);
    expect(ch.tau).toBeCloseTo(5e-4, 12);

    const sim = simulate(p, defaultSource({ type: 'step', amp: E }), [0, 0], 5 * ch.tau, 500);
    expect(sim.method).toBe('rk4');
    expect(sim.iL[100] / (E / p.R)).toBeCloseTo(1 - Math.exp(-1), 6);
    expect(maxNormError(sim.iL, sim.aiL)).toBeLessThan(1e-5);
    expect(maxNormError(sim.vL, sim.avL)).toBeLessThan(1e-5);
  });

  it('RLC 串联与并联：谐振频率 f0、阻尼比 ζ、品质因数 Q、带宽 BW 及 -3 dB 截止频率', () => {
    // 串联 RLC：L = 10 mH, C = 1 µF => f0 = 1 / (2π√(1e-8)) = 1591.5494 Hz, √(L/C) = 100 Ω
    const pSeries: CircuitParams = { topology: 'rlc', R: 20, L: 0.01, C: 1e-6 };
    const chS = characteristics(pSeries);
    const f0Expected = 1 / (2 * Math.PI * Math.sqrt(pSeries.L * pSeries.C));
    expect(chS.f0).toBeCloseTo(f0Expected, 6);
    expect(chS.Q).toBeCloseTo(5, 10); // √(L/C)/R = 100/20 = 5
    expect(chS.zeta).toBeCloseTo(0.1, 10);
    expect(chS.bwHz).toBeCloseTo(f0Expected / 5, 6);
    expect(chS.damping).toBe('under');

    // 带通输出 vR 在 f0 处 |H| = 1，-3 dB 带宽等于 BW = f0 / Q
    const [fmin, fmax] = freqRange(pSeries);
    const pk = peakResponse(pSeries, 'R', fmin, fmax);
    expect(pk.f).toBeCloseTo(f0Expected, 2);
    expect(pk.mag).toBeCloseTo(1, 5);
    const cuts = cutoffFrequencies(pSeries, 'R', fmin, fmax);
    expect(cuts.length).toBe(2);
    expect(cuts[1] - cuts[0]).toBeCloseTo(chS.bwHz, 1);
    expect(Math.sqrt(cuts[0] * cuts[1])).toBeCloseTo(f0Expected, 1);

    // 并联 RLC：R = 500 Ω, L = 10 mH, C = 1 µF => Q = R√(C/L) = 500/100 = 5
    const pPar: CircuitParams = { topology: 'rlcp', R: 500, L: 0.01, C: 1e-6 };
    const chP = characteristics(pPar);
    expect(chP.f0).toBeCloseTo(f0Expected, 6);
    expect(chP.Q).toBeCloseTo(5, 10);
    expect(chP.zeta).toBeCloseTo(0.1, 10);
    expect(chP.bwHz).toBeCloseTo(f0Expected / 5, 6);

    // 临界阻尼电阻检验
    expect(criticalR('rlc', 0.01, 1e-6)).toBeCloseTo(200, 10);
    expect(criticalR('rlcp', 0.01, 1e-6)).toBeCloseTo(50, 10);
    expect(characteristics({ topology: 'rlc', R: 200, L: 0.01, C: 1e-6 }).damping).toBe('critical');
    expect(characteristics({ topology: 'rlcp', R: 50, L: 0.01, C: 1e-6 }).damping).toBe('critical');
  });

  it('欠阻尼 RLC 阶跃超调量与峰值时间精确匹配理论值，且过/临界/欠阻尼 RK4 误差 < 1e-5', () => {
    const L = 0.01;
    const C = 1e-6;
    const E = 5;

    // 欠阻尼 ζ = 0.25 => R = 50 Ω
    const pUnder: CircuitParams = { topology: 'rlc', R: 50, L, C };
    const chU = characteristics(pUnder);
    const expectedMp = Math.exp((-Math.PI * chU.zeta) / Math.sqrt(1 - chU.zeta * chU.zeta));
    const mU = stepMeasure(pUnder, E, 1.5 * chU.tSettle, 2500);
    expect(mU.method).toBe('rk4');
    expect(mU.overshoot).toBeCloseTo(expectedMp, 4);
    expect(mU.tPeak).toBeCloseTo(chU.tPeak, 6);
    expect(mU.maxErr).toBeLessThan(1e-5);

    // 临界阻尼 R = 200 Ω，超调为 0
    const pCrit: CircuitParams = { topology: 'rlc', R: 200, L, C };
    const mC = stepMeasure(pCrit, E, 1.5 * characteristics(pCrit).tSettle, 1500);
    expect(mC.overshoot).toBe(0);
    expect(mC.maxErr).toBeLessThan(1e-5);

    // 过阻尼 R = 500 Ω，超调为 0
    const pOver: CircuitParams = { topology: 'rlc', R: 500, L, C };
    const mO = stepMeasure(pOver, E, 1.5 * characteristics(pOver).tSettle, 1500);
    expect(mO.overshoot).toBe(0);
    expect(mO.maxErr).toBeLessThan(1e-5);

    // 并联欠阻尼 RLC（观测 iL）
    const pParU: CircuitParams = { topology: 'rlcp', R: 200, L, C }; // ζ = 0.25
    const chPU = characteristics(pParU);
    const mPU = stepMeasure(pParU, E, 1.5 * chPU.tSettle, 2500);
    expect(mPU.key).toBe('iL');
    expect(mPU.overshoot).toBeCloseTo(expectedMp, 4);
    expect(mPU.maxErr).toBeLessThan(1e-5);
  });

  it('正弦稳态幅值、相位、功率与相量法 |H(jω)| 完全一致', () => {
    const p: CircuitParams = { topology: 'rlc', R: 60, L: 0.01, C: 1e-6 };
    const freq = 1200; // Hz
    const w = 2 * Math.PI * freq;
    const A = 10;
    const src: SourceParams = defaultSource({ type: 'sine', amp: A, freq });

    // 仿真 30 个周期进入稳态
    const T = 1 / freq;
    const sim = simulate(p, src, [0, 0], 30 * T, 6000);
    expect(maxNormError(sim.vC, sim.avC)).toBeLessThan(1e-5);
    expect(maxNormError(sim.i, sim.ai)).toBeLessThan(1e-5);

    // 取最后 4 个完整周期验证 RMS 与功率
    const nPerCycle = 200;
    const i0 = sim.t.length - 1 - 4 * nPerCycle;
    const i1 = sim.t.length - 1;

    const Hc = transfer(p, 'C', w);
    const Hr = transfer(p, 'R', w);
    const Hl = transfer(p, 'L', w);
    const ph = phasors(p, w);

    // RMS = Peak / √2 = |H| * A / √2
    expect(rmsOf(sim.vC, i0, i1)).toBeCloseTo((cabs(Hc) * A) / Math.SQRT2, 3);
    expect(rmsOf(sim.vR, i0, i1)).toBeCloseTo((cabs(Hr) * A) / Math.SQRT2, 3);
    expect(rmsOf(sim.vL, i0, i1)).toBeCloseTo((cabs(Hl) * A) / Math.SQRT2, 3);
    expect(rmsOf(sim.i, i0, i1)).toBeCloseTo((cabs(ph.I) * A) / Math.SQRT2, 4);

    // 有功功率 = 平均电源瞬时功率 = 平均电阻耗散功率
    const pwr = sinePower(p, A, w);
    const pMean = meanOf(sim.pS, i0, i1);
    const pRMean = meanOf(sim.pR, i0, i1);
    expect(pMean).toBeCloseTo(pwr.P, 3);
    expect(pRMean).toBeCloseTo(pwr.P, 3);
    expect(pwr.P * pwr.P + pwr.Q * pwr.Q).toBeCloseTo(pwr.S * pwr.S, 8);
    expect(Math.cos(pwr.phi)).toBeCloseTo(pwr.pf, 8);

    // 验证传递函数相位与 Bode 数据一致
    const b = bode(p, 'C', 100, 10000, 200);
    expect(b.f[0]).toBeCloseTo(100, 6);
    expect(b.mag[0]).toBeCloseTo(20 * Math.log10(cabs(transfer(p, 'C', 2 * Math.PI * 100))), 6);
    expect(b.phase[0]).toBeCloseTo((carg(transfer(p, 'C', 2 * Math.PI * 100)) * 180) / Math.PI, 6);
  });

  it('无损 LC 串联自由振荡（R = 0）：能量严格守恒且解析解精确匹配', () => {
    const p: CircuitParams = { topology: 'rlc', R: 0, L: 0.01, C: 1e-6 };
    const ch = characteristics(p);
    expect(ch.damping).toBe('lossless');
    expect(ch.zeta).toBe(0);
    expect(ch.Q).toBe(Infinity);

    const V0 = 10;
    const E0 = 0.5 * p.C * V0 * V0; // 初始总储能 50 µJ
    const T0 = 1 / ch.f0;
    const sim = simulate(p, defaultSource({ type: 'step', amp: 0, on: false }), [V0, 0], 10 * T0, 2000);
    expect(sim.method).toBe('rk4');

    let maxEnergyDrift = 0;
    for (let k = 0; k < sim.t.length; k++) {
      const E = sim.wC[k] + sim.wL[k];
      maxEnergyDrift = Math.max(maxEnergyDrift, Math.abs(E - E0) / E0);
    }
    expect(maxEnergyDrift).toBeLessThan(1e-5);
    expect(maxNormError(sim.vC, sim.avC)).toBeLessThan(1e-5);
    expect(maxNormError(sim.iL, sim.aiL)).toBeLessThan(1e-5);
  });

  it('分段线性激励（方波、脉冲、三角波）：RK4 在断点精确分段，与解析解误差 < 1e-5', () => {
    const p: CircuitParams = { topology: 'rlc', R: 80, L: 0.01, C: 1e-6 };
    for (const type of ['square', 'pulse', 'triangle'] as const) {
      const src = defaultSource({ type, amp: 5, freq: 1000, duty: 0.35 });
      const sim = simulate(p, src, [0, 0], 4e-3, 800);
      expect(maxNormError(sim.vC, sim.avC)).toBeLessThan(1e-5);
      expect(maxNormError(sim.iL, sim.aiL)).toBeLessThan(1e-5);
    }
  });

  it('激励源有效值、直流稳态与实时引擎参数热切换连续性', () => {
    expect(sourceRms(defaultSource({ type: 'sine', amp: 10 }))).toBeCloseTo(10 / Math.SQRT2, 10);
    expect(sourceRms(defaultSource({ type: 'square', amp: 5 }))).toBeCloseTo(5, 10);
    expect(sourceRms(defaultSource({ type: 'pulse', amp: 5, duty: 0.25 }))).toBeCloseTo(2.5, 10);
    expect(sourceRms(defaultSource({ type: 'triangle', amp: 6 }))).toBeCloseTo(6 / Math.sqrt(3), 10);
    expect(sourceValue(defaultSource({ type: 'step', amp: 5, on: false }), 1)).toBe(0);

    const p: CircuitParams = { topology: 'rlc', R: 50, L: 0.01, C: 1e-6 };
    expect(dcSteady(p, 5)).toEqual([5, 0]);
    const out0 = outputs(p, [5, 0], 5);
    expect(out0.wC).toBeCloseTo(0.5 * 1e-6 * 25, 12);

    // 实时引擎测试：参数变化时保持 vC、iL 连续
    const eng = new CircuitEngine(p, defaultSource({ type: 'step', amp: 5 }), 5e-3, 500);
    eng.advance(1e-3);
    const vBefore = eng.x[0];
    const iBefore = eng.x[1];
    eng.configure({ ...p, R: 120 }, defaultSource({ type: 'step', amp: 5 }), 5e-3);
    expect(eng.x[0]).toBe(vBefore);
    expect(eng.x[1]).toBe(iBefore);
    eng.advance(1e-3);
    expect(eng.length).toBeGreaterThan(150);

    // wholePeriodRange
    const sim = simulate(p, defaultSource({ type: 'sine', amp: 5, freq: 1000 }), [0, 0], 4e-3, 400);
    const [a, b] = wholePeriodRange(sim.t, 1000);
    expect(b - a).toBe(400);
  });
});
