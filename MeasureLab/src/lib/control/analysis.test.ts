import { describe, it, expect } from 'vitest';
import {
  analyzeSystem,
  computeBode,
  computeNyquist,
  computeRootLocus,
  computeTimeDomain,
  routhArray,
  closedLoopTF,
  dcGain,
  errorConstants,
  SYSTEM_PRESETS,
  type LoopSystem,
} from './analysis';

describe('控制系统分析内核 (src/lib/control)', () => {
  it('二阶标准系统 ζ=0.5, ωn=2：超调量 16.30%、峰值时间 π/√3 与稳态值=闭环直流增益', () => {
    // 开环 L(s) = 4 / (s(s+2)) => 闭环 T(s) = 4 / (s^2 + 2s + 4)
    const sys: LoopSystem = { num: [1], den: [1, 2, 0], K: 4, tau: 0 };
    const td = computeTimeDomain(sys, { tEnd: 12, numSteps: 600 });

    const exactMp = Math.exp((-Math.PI * 0.5) / Math.sqrt(1 - 0.25)) * 100; // 16.30335%
    const exactTp = Math.PI / (2 * Math.sqrt(1 - 0.25)); // 1.81380 s

    expect(td.metrics.stable).toBe(true);
    expect(td.metrics.overshootPct).toBeCloseTo(exactMp, 1); // 16.3%
    expect(Math.abs(td.metrics.tp - exactTp)).toBeLessThan(0.01);
    expect(td.metrics.yss).toBeCloseTo(1.0, 6);
    expect(td.metrics.ess).toBeCloseTo(0.0, 6);

    // 验证时域轨迹点与解析解一致
    const idx = 100; // t = 2.0 s
    const tVal = td.closedStep.t[idx];
    const wd = Math.sqrt(3);
    const analytical = 1 - Math.exp(-tVal) * (Math.cos(wd * tVal) + Math.sin(wd * tVal) / wd);
    expect(td.closedStep.y[idx]).toBeCloseTo(analytical, 5);
  });

  it('三阶积分系统 K/(s(s+1)(s+2))：临界增益 Kc=6，临界频率 ω=√2，渐近线与分离点精确', () => {
    const sys: LoopSystem = { num: [1], den: [1, 3, 2, 0], K: 2, tau: 0 };
    const rl = computeRootLocus(sys);

    expect(rl.jwCrossings.length).toBe(1);
    expect(rl.jwCrossings[0].Kc).toBeCloseTo(6, 4);
    expect(rl.jwCrossings[0].omega).toBeCloseTo(Math.SQRT2, 4);

    // 渐近线：n-m = 3，交点 σa = (0 - 1 - 2) / 3 = -1
    expect(rl.asymptotes).not.toBeNull();
    expect(rl.asymptotes!.excess).toBe(3);
    expect(rl.asymptotes!.centroid).toBeCloseTo(-1, 6);

    // 分离点：3s^2 + 6s + 2 = 0 => s = -1 + 1/√3 ≈ -0.42265 (在实轴根轨迹段 [-1, 0] 上)
    const bp = rl.breakawayPoints.find((b) => Math.abs(b.s.re - (-1 + 1 / Math.sqrt(3))) < 1e-3);
    expect(bp).toBeDefined();
    expect(bp!.K).toBeCloseTo(2 / (3 * Math.sqrt(3)), 3);

    // K=2 时伯德图相位穿越频率 ωg = √2，增益裕度 GM = 6/2 = 3 (9.5424 dB)
    const bode = computeBode(sys);
    expect(bode.margins.wg).toBeCloseTo(Math.SQRT2, 3);
    expect(bode.margins.gmLinear).toBeCloseTo(3, 3);
    expect(bode.margins.gmDb).toBeCloseTo(20 * Math.log10(3), 2);
  });

  it('一阶系统 1/(s+1)：ω=1 rad/s 处幅值 -3.01 dB、相位 -45°，稳态值等于闭环直流增益 0.5', () => {
    const sys: LoopSystem = { num: [1], den: [1, 1], K: 1, tau: 0 };
    const bode = computeBode(sys, { wMin: 0.01, wMax: 100, numPoints: 401 });
    // log10(0.01)=-2, log10(100)=2，索引 200 精确对应 w = 10^0 = 1
    const pt = bode.points[200];
    expect(pt.w).toBeCloseTo(1.0, 6);
    expect(pt.magDb).toBeCloseTo(-3.0103, 2);
    expect(pt.phaseDeg).toBeCloseTo(-45, 2);

    // 无相位穿越 => GM = +∞
    expect(bode.margins.gmDb).toBe(Infinity);

    // 闭环 T(s) = 1/(s+2)，稳态值 yss = 0.5
    const cl = closedLoopTF(sys, 0);
    const td = computeTimeDomain(sys);
    expect(td.metrics.yss).toBeCloseTo(dcGain(cl.num, cl.den), 6);
    expect(td.metrics.yss).toBeCloseTo(0.5, 6);
    expect(td.metrics.ess).toBeCloseTo(0.5, 6);
    expect(td.metrics.overshootPct).toBeCloseTo(0, 4);

    const ec = errorConstants(sys);
    expect(ec.type).toBe(0);
    expect(ec.Kp).toBeCloseTo(1, 6);
    expect(ec.essStep).toBeCloseTo(0.5, 6);
  });

  it('劳斯表：常规、不稳定、首列零元 (ε 替代) 与全零行 (辅助多项式) 均满足变号数 = RHP 根数', () => {
    // 1. 稳定：s^3 + 3s^2 + 2s + 2
    const rStable = routhArray([1, 3, 2, 2]);
    expect(rStable.status).toBe('stable');
    expect(rStable.signChanges).toBe(0);
    expect(rStable.rhpCount).toBe(0);

    // 2. 不稳定：s^3 + 3s^2 + 2s + 10 (K=10 > Kc=6) => 2 个 RHP 根
    const rUnstable = routhArray([1, 3, 2, 10]);
    expect(rUnstable.status).toBe('unstable');
    expect(rUnstable.signChanges).toBe(2);
    expect(rUnstable.rhpCount).toBe(2);

    // 3. 首列出现零元：s^4 + s^3 + 2s^2 + 2s + 3 => 2 个 RHP 根
    const rEps = routhArray([1, 1, 2, 2, 3]);
    expect(rEps.hasEpsilon).toBe(true);
    expect(rEps.signChanges).toBe(rEps.rhpCount);
    expect(rEps.rhpCount).toBe(2);

    // 4. 全零行（临界稳定 K=6）：s^3 + 3s^2 + 2s + 6 => 虚轴根 ±j√2
    const rAux = routhArray([1, 3, 2, 6]);
    expect(rAux.hasAuxiliaryRow).toBe(true);
    expect(rAux.status).toBe('marginal');
    expect(rAux.rhpCount).toBe(0);
    expect(rAux.jwCount).toBe(2);
  });

  it('奈奎斯特判据：稳定与不稳定工况下 Z = P - N 准确一致', () => {
    // K=2 稳定：P=0, N=0, Z=0
    const nyqStable = computeNyquist({ num: [1], den: [1, 3, 2, 0], K: 2, tau: 0 });
    expect(nyqStable.P).toBe(0);
    expect(nyqStable.N).toBe(0);
    expect(nyqStable.Z).toBe(0);
    expect(nyqStable.stable).toBe(true);

    // K=10 不稳定：P=0, N=-2 (顺时针包围 2 圈), Z=2
    const nyqUnstable = computeNyquist({ num: [1], den: [1, 3, 2, 0], K: 10, tau: 0 });
    expect(nyqUnstable.P).toBe(0);
    expect(nyqUnstable.N).toBe(-2);
    expect(nyqUnstable.Z).toBe(2);
    expect(nyqUnstable.stable).toBe(false);
  });

  it('非最小相位系统反向响应与纯滞后精确相频验证', () => {
    // 非最小相位：(1 - 0.5s) / ((s+1)(0.5s+1))
    const nmp: LoopSystem = { num: [-0.5, 1], den: [0.5, 1.5, 1], K: 1.2, tau: 0 };
    const tdNmp = computeTimeDomain(nmp);
    const minY = Math.min(...tdNmp.closedStep.y);
    expect(minY).toBeLessThan(-0.05); // 存在明显反向欠调
    expect(tdNmp.metrics.yss).toBeCloseTo(1.2 / 2.2, 5);

    // 纯滞后：1/(s+1) * e^{-0.5s} 在 ω=1 处精确相位为 -45° - 0.5 rad * (180/π)
    const delaySys: LoopSystem = { num: [1], den: [1, 1], K: 1, tau: 0.5 };
    const bodeDelay = computeBode(delaySys, { wMin: 0.01, wMax: 100, numPoints: 401 });
    const pt = bodeDelay.points[200]; // w = 1
    const expectedPhase = -45 - (0.5 * 180) / Math.PI;
    expect(pt.phaseDeg).toBeCloseTo(expectedPhase, 2);
  });

  it('全部预设系统均可通过 analyzeSystem 完整无误分析', () => {
    for (const preset of SYSTEM_PRESETS) {
      const res = analyzeSystem(preset.sys, { padeOrder: preset.padeOrder ?? 3 });
      expect(res.bode.points.length).toBeGreaterThan(100);
      expect(res.nyquist.posBranch.length).toBeGreaterThan(10);
      expect(res.rlocus.branches.length).toBeGreaterThan(0);
      expect(res.time.closedStep.t.length).toBeGreaterThan(100);
      expect(res.routh.rows.length).toBeGreaterThan(0);
    }
  });
});
