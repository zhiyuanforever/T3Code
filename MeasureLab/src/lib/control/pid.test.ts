import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PID,
  PidController,
  StepAnalyzer,
  cohenCoon,
  effectiveGains,
  fundamentalAmp,
  relayAutotune,
  setpointAt,
  simulateLoop,
  stepInfo,
  znStep,
  znUltimate,
  type PidConfig,
} from './pid';
import { fopdtModel, lagChainModel, secondOrderModel, PlantSim } from './plants';

const free: Partial<PidConfig> = { uMin: -1e9, uMax: 1e9, antiWindup: 'none', b: 1, derivOnMeasurement: false };
const cfg = (o: Partial<PidConfig>): PidConfig => ({ ...DEFAULT_PID, ...free, ...o });
const last = (a: number[]) => a[a.length - 1];

describe('比例控制与积分作用', () => {
  it('比例控制下一阶对象稳态误差 = 1/(1+Kp·K)', () => {
    for (const Kp of [0.5, 1.5, 3]) {
      const K = 2;
      const tr = simulateLoop({
        model: fopdtModel({ K, T: 5, tau: 0.5 }),
        pid: cfg({ form: 'parallel', type: 'P', Kp, Ts: 0.02 }),
        r: 1,
        tEnd: 120,
      });
      expect(last(tr.e)).toBeCloseTo(1 / (1 + Kp * K), 4);
    }
  });

  it('纯积分作用无稳态误差', () => {
    const tr = simulateLoop({
      model: fopdtModel({ K: 2, T: 5, tau: 0 }),
      pid: cfg({ form: 'parallel', type: 'I', Kp: 0, Ki: 0.2, Ts: 0.02 }),
      r: 1,
      tEnd: 200,
    });
    expect(Math.abs(last(tr.e))).toBeLessThan(1e-4);
    // 稳态时控制量 = r/K
    expect(last(tr.u)).toBeCloseTo(0.5, 4);
  });

  it('PI 控制消除阶跃负载扰动引起的稳态误差', () => {
    const tr = simulateLoop({
      model: fopdtModel({ K: 2, T: 5, tau: 0.5 }),
      pid: cfg({ form: 'standard', type: 'PI', Kp: 1, Ti: 5, Ts: 0.02 }),
      r: 1,
      d: (t) => (t > 40 ? 0.5 : 0),
      tEnd: 140,
    });
    expect(Math.abs(last(tr.e))).toBeLessThan(1e-4);
    expect(last(tr.u)).toBeCloseTo(0.5 - 0.5, 4);
  });
});

describe('离散 PID 与连续 PI 解析解对比', () => {
  // K/(Ts+1) 对象 + PI(Ti = T 零极点相消)：闭环 y = 1 − e^{−(Kp K/T) t}
  const K = 2;
  const T = 5;
  const Kp = 2;
  const a = (Kp * K) / T;
  for (const [Ts, tol] of [
    [0.01, 0.01],
    [0.001, 0.001],
  ] as const) {
    it(`Ts = ${Ts}s 时与解析响应最大偏差 < ${tol}`, () => {
      const tr = simulateLoop({ model: fopdtModel({ K, T, tau: 0 }), pid: cfg({ form: 'standard', type: 'PI', Kp, Ti: T, Ts }), r: 1, tEnd: 10 });
      let maxErr = 0;
      for (let i = 0; i < tr.t.length; i++) maxErr = Math.max(maxErr, Math.abs(tr.y[i] - (1 - Math.exp(-a * tr.t[i]))));
      expect(maxErr).toBeLessThan(tol);
    });
  }

  it('在线 IAE/ISE/ITAE 与解析值 1/a、1/(2a)、1/a² 一致（误差 < 2%）', () => {
    const tr = simulateLoop({ model: fopdtModel({ K, T, tau: 0 }), pid: cfg({ form: 'standard', type: 'PI', Kp, Ti: T, Ts: 0.001 }), r: 1, tEnd: 20 });
    const an = new StepAnalyzer();
    an.start(0, 0, 1);
    for (let i = 1; i < tr.t.length; i++) an.push(tr.t[i], tr.y[i], 1);
    const m = an.metrics();
    expect(Math.abs(m.iae - 1 / a) / (1 / a)).toBeLessThan(0.02);
    expect(Math.abs(m.ise - 1 / (2 * a)) / (1 / (2 * a))).toBeLessThan(0.02);
    expect(Math.abs(m.itae - 1 / a ** 2) / (1 / a ** 2)).toBeLessThan(0.02);
    // 一阶响应：上升时间 ln9/a，调节时间(2%) ln50/a，无超调
    expect(m.riseTime).toBeCloseTo(Math.log(9) / a, 2);
    expect(m.settlingTime).toBeCloseTo(Math.log(50) / a, 1);
    expect(m.overshoot).toBeLessThan(0.01);
    expect(m.settled).toBe(true);
  });

  it('并联形式与标准形式参数换算后响应完全一致', () => {
    const model = fopdtModel({ K: 2, T: 5, tau: 1 });
    const s = simulateLoop({ model, pid: cfg({ form: 'standard', type: 'PID', Kp: 1.2, Ti: 4, Td: 0.4, N: 10, Ts: 0.05 }), r: 1, tEnd: 30 });
    const p = simulateLoop({ model, pid: cfg({ form: 'parallel', type: 'PID', Kp: 1.2, Ki: 0.3, Kd: 0.48, N: 10, Ts: 0.05 }), r: 1, tEnd: 30 });
    for (let i = 0; i < s.t.length; i++) expect(p.y[i]).toBeCloseTo(s.y[i], 10);
    const g = effectiveGains(cfg({ form: 'standard', type: 'PID', Kp: 1.2, Ti: 4, Td: 0.4, N: 10 }));
    expect(g.ki).toBeCloseTo(0.3, 12);
    expect(g.kd).toBeCloseTo(0.48, 12);
    expect(g.Tf).toBeCloseTo(0.04, 12);
  });
});

describe('微分先行、设定值加权与无扰切换', () => {
  it('微分先行消除设定值阶跃时的微分冲击', () => {
    const base = { form: 'standard' as const, type: 'PID' as const, Kp: 1, Ti: 5, Td: 1, N: 10, Ts: 0.01 };
    const onErr = new PidController(cfg({ ...base, derivOnMeasurement: false }));
    const onMeas = new PidController(cfg({ ...base, derivOnMeasurement: true }));
    onErr.update(0, 0);
    onMeas.update(0, 0);
    const a = onErr.update(1, 0);
    const b = onMeas.update(1, 0);
    // 对误差微分：D = Kd/(Tf+Ts)·Δe = 1/(0.1+0.01) ≈ 9.09
    expect(a.d).toBeCloseTo(1 / 0.11, 6);
    expect(b.d).toBe(0);
    expect(b.u).toBeCloseTo(1, 9);
  });

  it('设定值加权 b：初始比例作用 = Kp·b·Δr', () => {
    const c = new PidController(cfg({ form: 'standard', type: 'PI', Kp: 2, Ti: 5, b: 0.3, Ts: 0.1 }));
    const o = c.update(1, 0);
    expect(o.p).toBeCloseTo(0.6, 12);
    expect(o.u).toBeCloseTo(0.6, 12);
  });

  it('修改比例增益时无扰切换（控制量不跳变）', () => {
    const c0 = cfg({ form: 'standard', type: 'PI', Kp: 1, Ti: 2, Ts: 0.1 });
    const c = new PidController(c0);
    let o = c.update(1, 0.2);
    for (let i = 0; i < 20; i++) o = c.update(1, 0.4);
    const before = o.u;
    c.setConfig({ ...c0, Kp: 3 }, { r: 1, y: 0.4 });
    const after = c.update(1, 0.4).u;
    // 积分项本步继续累加 Ki·Ts·e，扣除后与切换前相等
    expect(Math.abs(after - before)).toBeLessThan((3 / 2) * 0.1 * 0.6 + 1e-9);
  });

  it('微分滤波：对测量值斜坡的稳态微分输出 = −Kd·斜率', () => {
    const c = new PidController(cfg({ form: 'parallel', type: 'PD', Kp: 0, Kd: 2, N: 5, derivOnMeasurement: true, Ts: 0.01 }));
    let o = c.update(0, 0);
    for (let k = 1; k < 2000; k++) o = c.update(0, 0.5 * k * 0.01);
    expect(o.d).toBeCloseTo(-1, 6);
  });
});

describe('输出限幅与积分抗饱和', () => {
  const model = fopdtModel({ K: 1, T: 10, tau: 1 });
  const run = (aw: PidConfig['antiWindup']) =>
    simulateLoop({ model, pid: cfg({ form: 'standard', type: 'PI', Kp: 3, Ti: 4, Ts: 0.05, uMin: 0, uMax: 1.5, antiWindup: aw }), r: 1, tEnd: 150 });
  const ov = (tr: ReturnType<typeof run>) => stepInfo(tr.t, tr.y, { y0: 0, yFinal: 1 }).overshoot;

  it('输出始终在限幅范围内', () => {
    const tr = run('none');
    expect(Math.max(...tr.u)).toBeLessThanOrEqual(1.5);
    expect(Math.min(...tr.u)).toBeGreaterThanOrEqual(0);
  });

  it('条件积分与反算法使超调明显减小，且均无稳态误差', () => {
    const none = run('none');
    const clamp = run('clamping');
    const back = run('backcalc');
    const oN = ov(none);
    const oC = ov(clamp);
    const oB = ov(back);
    expect(oN).toBeGreaterThan(20);
    expect(oC).toBeLessThan(oN / 2);
    expect(oB).toBeLessThan(oN / 2);
    for (const tr of [none, clamp, back]) expect(Math.abs(last(tr.e))).toBeLessThan(1e-3);
    // 抗饱和使积分误差指标 IAE 也减小
    const iae = (tr: typeof none) => tr.e.reduce((s, e) => s + Math.abs(e) * 0.05, 0);
    expect(iae(clamp)).toBeLessThan(iae(none));
    expect(iae(back)).toBeLessThan(iae(none));
  });
});

describe('继电反馈自整定', () => {
  it('1/(s+1)³：Ku = 8、ωu = √3 误差 < 5%', () => {
    const res = relayAutotune({ model: lagChainModel(1, [1, 1, 1]), r: 0, d: 1, Ts: 0.005, tMax: 200 });
    expect(res).not.toBeNull();
    const Pu = (2 * Math.PI) / Math.sqrt(3);
    expect(Math.abs(res!.Ku - 8) / 8).toBeLessThan(0.05);
    expect(Math.abs(res!.Pu - Pu) / Pu).toBeLessThan(0.05);
    expect(Math.abs((2 * Math.PI) / res!.Pu - Math.sqrt(3)) / Math.sqrt(3)).toBeLessThan(0.05);
  });

  it('带偏置的继电实验同样收敛（工作点 y=1）；加入滞环后 Ku 偏小、Pu 偏大', () => {
    const run = (eps: number) => relayAutotune({ model: lagChainModel(1, [1, 1, 1]), r: 1, bias: 1, d: 0.5, hysteresis: eps, Ts: 0.005, tMax: 300 });
    const res = run(0);
    expect(res).not.toBeNull();
    expect(Math.abs(res!.Ku - 8) / 8).toBeLessThan(0.05);
    // 滞环引入相位滞后 asin(ε/a)，振荡频率低于 ωu → 估计 Ku 偏小、Pu 偏大
    const big = run(0.005)!;
    expect(big.Ku).toBeLessThan(res!.Ku);
    expect(big.Pu).toBeGreaterThan(res!.Pu);
  });

  it('基波幅值计算：正弦信号 a₁ = A', () => {
    const P = 2;
    const t = Array.from({ length: 2001 }, (_, i) => (i * P) / 2000);
    const y = t.map((v) => 3 + 1.7 * Math.sin((2 * Math.PI * v) / P + 0.4));
    expect(fundamentalAmp(t, y, 0, P)).toBeCloseTo(1.7, 5);
  });
});

describe('经验整定公式', () => {
  it('ZN 临界比例度法：Kp=0.6Ku、Ti=Pu/2、Td=Pu/8', () => {
    const r = znUltimate(8, 3.6276, 'PID');
    expect(r.Kp).toBeCloseTo(4.8, 12);
    expect(r.Ti).toBeCloseTo(1.8138, 12);
    expect(r.Td).toBeCloseTo(0.45345, 12);
    expect(znUltimate(8, 4, 'PI')).toEqual({ Kp: 3.6, Ti: 4 / 1.2, Td: 0 });
    expect(znUltimate(8, 4, 'P').Kp).toBe(4);
  });

  it('ZN 阶跃响应法与 Cohen–Coon 公式', () => {
    const z = znStep(2, 10, 2, 'PID');
    expect(z.Kp).toBeCloseTo(3, 12);
    expect(z.Ti).toBeCloseTo(4, 12);
    expect(z.Td).toBeCloseTo(1, 12);
    const c = cohenCoon(2, 10, 2, 'PID');
    expect(c.Kp).toBeCloseTo(2.5 * (4 / 3 + 0.05), 12);
    expect(c.Ti).toBeCloseTo((2 * 33.2) / 14.6, 12);
    expect(c.Td).toBeCloseTo(8 / 11.4, 12);
  });

  it('ZN 整定后的闭环（1/(s+1)³）稳定且无稳态误差', () => {
    const z = znUltimate(8, (2 * Math.PI) / Math.sqrt(3));
    const tr = simulateLoop({
      model: lagChainModel(1, [1, 1, 1]),
      pid: cfg({ form: 'standard', type: 'PID', Kp: z.Kp, Ti: z.Ti, Td: z.Td, N: 20, derivOnMeasurement: true, Ts: 0.01 }),
      r: 1,
      tEnd: 60,
    });
    expect(Math.abs(last(tr.e))).toBeLessThan(1e-3);
  });
});

describe('阶跃性能指标', () => {
  it('二阶欠阻尼解析响应：超调 = e^{−πζ/√(1−ζ²)}，峰值时间 = π/ωd', () => {
    const wn = 2;
    const zeta = 0.3;
    const sim = new PlantSim(secondOrderModel({ K: 1, wn, zeta }), 0.001);
    const t: number[] = [0];
    const y: number[] = [0];
    for (let k = 1; k <= 30000; k++) {
      sim.step(1, 0);
      t.push(k * 0.001);
      y.push(sim.y);
    }
    const info = stepInfo(t, y, { yFinal: 1 });
    const wd = wn * Math.sqrt(1 - zeta ** 2);
    expect(info.overshoot).toBeCloseTo(100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta ** 2)), 2);
    expect(info.peakTime).toBeCloseTo(Math.PI / wd, 2);
    expect(info.settlingTime).toBeGreaterThan(3 / (zeta * wn));
    expect(info.settlingTime).toBeLessThan(4.5 / (zeta * wn));
  });

  it('设定值序列：方波与三角斜坡', () => {
    const c = { mode: 'square' as const, value: 0, lo: -1, hi: 2, period: 10 };
    expect(setpointAt(1, c)).toBe(2);
    expect(setpointAt(6, c)).toBe(-1);
    expect(setpointAt(2.5, { ...c, mode: 'ramp' })).toBeCloseTo(0.5, 12);
    expect(setpointAt(7.5, { ...c, mode: 'ramp' })).toBeCloseTo(0.5, 12);
    expect(setpointAt(5, { ...c, mode: 'ramp' })).toBeCloseTo(2, 12);
  });
});
