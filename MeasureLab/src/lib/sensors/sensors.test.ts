import { describe, expect, it } from 'vitest';
import { ptResistance, ptSensitivity, ptTemperature, PT_ALPHA } from './pt100';
import { coldJunction, kEmf, kInversePoly, kSeebeck, kTemperature } from './thermocouple';
import { ntcBetaR, ntcBetaT, ntcTrueCoef, shFit3, shR, shT } from './ntc';
import { bridgeOutput, quarterNonlinearity, strainBridgeLinear, strainBridgeOutput } from './strain';
import { capDifferential, capSingle, plateCapacitance } from './capacitive';
import { diffFieldB, magnetAxialB } from './hall';
import { analyzeCurve, simulateCalibration, staticIndices } from './statics';
import {
  describe as describeData,
  formatResult,
  grubbsCritical,
  grubbsTest,
  histogram,
  pautaTest,
  roundResult,
  tCdf,
  tQuantile,
  typeB,
  uncertaintyBudget,
} from './uncertainty';
import { buildSensor, DEFAULT_PARAMS, type SensorId } from './models';
import { gaussian, seededRandom } from '@/lib/math/stats';

describe('Pt100 (IEC 60751 CVD)', () => {
  it('标准分度值', () => {
    expect(ptResistance(0)).toBe(100);
    expect(Math.abs(ptResistance(100) - 138.5055)).toBeLessThan(0.001);
    expect(Math.abs(ptResistance(-100) - 60.2558)).toBeLessThan(0.001);
    expect(Math.abs(ptResistance(200) - 175.856)).toBeLessThan(0.001);
    expect(Math.abs(ptResistance(-200) - 18.52)).toBeLessThan(0.01);
    expect(Math.abs(ptResistance(850) - 390.481)).toBeLessThan(0.001);
    expect(PT_ALPHA).toBeCloseTo(0.00385055, 8);
  });
  it('反函数与灵敏度', () => {
    for (const t of [-195, -100, -20, 0, 37.5, 250, 800]) {
      expect(Math.abs(ptTemperature(ptResistance(t)) - t)).toBeLessThan(1e-7);
      const h = 1e-4;
      const num = (ptResistance(t + h) - ptResistance(t - h)) / (2 * h);
      expect(Math.abs(ptSensitivity(t) - num)).toBeLessThan(1e-6);
    }
    expect(ptResistance(100, 1000)).toBeCloseTo(1385.055, 3);
  });
});

describe('K 型热电偶 (NIST ITS-90)', () => {
  it('标准分度值误差 < 0.002 mV', () => {
    const table: [number, number][] = [
      [100, 4.096], [500, 20.644], [1000, 41.276], [0, 0], [-100, -3.554], [-200, -5.891], [200, 8.138], [1372, 54.886], [-270, -6.458],
    ];
    for (const [t, e] of table) expect(Math.abs(kEmf(t) - e)).toBeLessThan(0.002);
  });
  it('反函数往返误差 < 0.05 ℃', () => {
    for (let t = -260; t <= 1370; t += 7.3) expect(Math.abs(kTemperature(kEmf(t)) - t)).toBeLessThan(0.05);
    for (let t = -200; t <= 1370; t += 50) expect(Math.abs(kTemperature(kEmf(t)) - t)).toBeLessThan(1e-6);
  });
  it('NIST 逆多项式本身误差 ±0.06 ℃ 以内', () => {
    for (let t = -200; t <= 1372; t += 10) expect(Math.abs(kInversePoly(kEmf(t)) - t)).toBeLessThan(0.07);
  });
  it('塞贝克系数与冷端补偿', () => {
    expect(kSeebeck(25) * 1000).toBeGreaterThan(39);
    expect(kSeebeck(25) * 1000).toBeLessThan(41);
    const cj = coldJunction(500, 25);
    expect(Math.abs(cj.tComp - 500)).toBeLessThan(1e-6);
    expect(cj.tNoComp).toBeLessThan(500);
    expect(Math.abs(cj.eCj - 1.0)).toBeLessThan(0.002); // NIST: E(25℃) = 1.000 mV
    expect(Math.abs(cj.eMeas - (20.644 - 1.0))).toBeLessThan(0.003);
  });
});

describe('NTC 热敏电阻', () => {
  it('25℃ 时电阻为 R25', () => {
    expect(ntcBetaR(25, 10000, 3950)).toBeCloseTo(10000, 9);
    const k = ntcTrueCoef(10000, 3950);
    expect(Math.abs(shR(25, k) - 10000) / 10000).toBeLessThan(1e-9);
    // B25/50 定义一致
    expect(Math.abs(shR(50, k) - ntcBetaR(50, 10000, 3950)) / shR(50, k)).toBeLessThan(1e-9);
    const spec = buildSensor('ntc', DEFAULT_PARAMS);
    expect(spec.f(25)).toBeCloseTo(10, 6);
  });
  it('B 值方程与 SH 方程的反函数', () => {
    expect(ntcBetaT(ntcBetaR(-10, 10000, 3950), 10000, 3950)).toBeCloseTo(-10, 9);
    const k = ntcTrueCoef(10000, 3950);
    for (const t of [-20, 0, 37, 80, 120]) expect(Math.abs(shT(shR(t, k), k) - t)).toBeLessThan(1e-8);
  });
  it('三点标定恢复 SH 系数', () => {
    const k = ntcTrueCoef(10000, 3950);
    const fit = shFit3([0, 50, 100].map((t) => [t, shR(t, k)] as [number, number]));
    expect(fit.a / k.a).toBeCloseTo(1, 6);
    expect(fit.b / k.b).toBeCloseTo(1, 6);
    expect(fit.c / k.c).toBeCloseTo(1, 4);
    for (const t of [-10, 25, 75, 110]) expect(Math.abs(shT(shR(t, k), fit) - t)).toBeLessThan(1e-6);
  });
});

describe('应变片电桥', () => {
  const base = { K: 2, U: 5, Rg: 120 };
  it('全桥、半桥输出严格线性', () => {
    for (const e of [-2000e-6, 500e-6, 3000e-6]) {
      expect(strainBridgeOutput({ ...base, bridge: 'full', eps: e })).toBeCloseTo(2 * e * 5, 12);
      expect(strainBridgeOutput({ ...base, bridge: 'half', eps: e })).toBeCloseTo((2 * e * 5) / 2, 12);
      expect(strainBridgeLinear('full', 2, e, 5)).toBeCloseTo(2 * e * 5, 12);
    }
  });
  it('1/4 桥非线性 U·x/(4+2x)', () => {
    const e = 2000e-6;
    const x = 2 * e;
    const uo = strainBridgeOutput({ ...base, bridge: 'quarter', eps: e });
    expect(uo).toBeCloseTo((5 * x) / (4 + 2 * x), 14);
    const lin = strainBridgeLinear('quarter', 2, e, 5);
    expect((lin - uo) / lin).toBeCloseTo(quarterNonlinearity(2, e), 12);
    expect(bridgeOutput(5, 100, 100, 100, 100)).toBe(0);
  });
  it('温度漂移：1/4 桥出现零漂，半桥/全桥自动补偿', () => {
    const t = { dT: 30, alphaR: 20e-6, dBeta: 1e-6 };
    expect(Math.abs(strainBridgeOutput({ ...base, ...t, bridge: 'quarter', eps: 0 }))).toBeGreaterThan(1e-4);
    expect(Math.abs(strainBridgeOutput({ ...base, ...t, bridge: 'half', eps: 0 }))).toBeLessThan(1e-15);
    expect(Math.abs(strainBridgeOutput({ ...base, ...t, bridge: 'full', eps: 0 }))).toBeLessThan(1e-15);
  });
});

describe('电容与霍尔位移传感器', () => {
  const p = { er: 1, area: 4e-4, d0: 1e-3 };
  it('平板电容与差动线性化', () => {
    expect(plateCapacitance(1, 1, 1)).toBeCloseTo(8.8541878128e-12, 20);
    const C0 = capSingle(0, p);
    expect(capSingle(0.5e-3, p)).toBeCloseTo(2 * C0, 18);
    for (const x of [-0.6e-3, 0.1e-3, 0.4e-3]) {
      const d = capDifferential(x, p);
      expect(d.ratio).toBeCloseTo(x / p.d0, 12);
      expect(d.dC).toBeCloseTo((2 * C0 * (x / p.d0)) / (1 - (x / p.d0) ** 2), 18);
    }
  });
  it('磁体轴线磁场与差动磁路', () => {
    const m = { Br: 1.2, R: 5e-3, L: 1 };
    expect(magnetAxialB(0, m)).toBeCloseTo(0.6, 4); // 长磁体极面处 Br/2
    const m2 = { Br: 1.2, R: 5e-3, L: 10e-3 };
    expect(diffFieldB(0, 20e-3, m2)).toBeCloseTo(0, 15);
    expect(diffFieldB(2e-3, 20e-3, m2)).toBeCloseTo(-diffFieldB(-2e-3, 20e-3, m2), 15);
  });
});

describe('静态特性指标', () => {
  it('理想直线：两种线性度均为 0', () => {
    const a = analyzeCurve((x) => 3 * x + 1, 0, 10, 'ls');
    expect(a.linearity).toBeLessThan(1e-9);
    expect(a.slope).toBeCloseTo(3, 9);
    const b = analyzeCurve((x) => 3 * x + 1, 0, 10, 'endpoint');
    expect(b.linearity).toBeLessThan(1e-9);
    const cal = simulateCalibration((x) => 2 * x + 5, {
      xmin: 0, xmax: 10, points: 11, cycles: 3, noisePct: 0, hystPct: 0, nonlinPct: 0, driftPct: 0, quantPct: 0, seed: 1,
    });
    const s = staticIndices(cal, { method: '3sigma', q: 0 });
    expect(s.linearityLS).toBeLessThan(1e-9);
    expect(s.linearityEndpoint).toBeLessThan(1e-9);
    expect(s.hysteresis).toBeLessThan(1e-9);
    expect(s.repeatability).toBeLessThan(1e-9);
    expect(s.sensitivity).toBeCloseTo(2, 9);
  });
  it('抛物线的端基线性度 = 25%·a（解析解）', () => {
    // y = x²，[0,1]：相对端点直线最大偏差 1/4，Y_FS = 1
    const a = analyzeCurve((x) => x * x, 0, 1, 'endpoint', 1001);
    expect(a.linearity).toBeCloseTo(25, 3);
    // 最小二乘直线 y = x − 1/6，最大偏差 1/6 → 16.67%
    const b = analyzeCurve((x) => x * x, 0, 1, 'ls', 2001);
    expect(b.linearity).toBeCloseTo(100 / 6, 1);
  });
  it('设定的迟滞、非线性、零漂可被正确识别', () => {
    const cal = simulateCalibration((x) => x, {
      xmin: 0, xmax: 100, points: 11, cycles: 5, noisePct: 0, hystPct: 2, nonlinPct: 1, driftPct: 0, quantPct: 0, seed: 7,
    });
    const s = staticIndices(cal, { method: '3sigma', q: 0 });
    expect(s.hysteresis).toBeCloseTo(2, 6);
    expect(s.linearityEndpoint).toBeCloseTo(1, 6);
    const cal2 = simulateCalibration((x) => x, {
      xmin: 0, xmax: 100, points: 6, cycles: 4, noisePct: 0, hystPct: 0, nonlinPct: 0, driftPct: 0.5, quantPct: 0, seed: 7,
    });
    const s2 = staticIndices(cal2, { method: '3sigma', q: 0 });
    expect(s2.zeroDrift).toBeCloseTo(1.5, 6);
  });
  it('重复性：3σ 与 t 分布法、同种子可复现', () => {
    const o = { xmin: 0, xmax: 1, points: 6, cycles: 5, noisePct: 0.2, hystPct: 0, nonlinPct: 0, driftPct: 0, quantPct: 0.01, seed: 42 };
    const c1 = simulateCalibration((x) => x, o);
    const c2 = simulateCalibration((x) => x, o);
    expect(c1.up).toEqual(c2.up);
    const s3 = staticIndices(c1, { method: '3sigma', q: c1.q });
    const st = staticIndices(c1, { method: 't', q: c1.q });
    expect(st.coef).toBeCloseTo(2.776, 3);
    expect(st.repeatability / s3.repeatability).toBeCloseTo(st.coef / 3, 9);
    expect(s3.resolution).toBeCloseTo(c1.q / Math.abs(s3.sensitivity), 12);
  });
});

describe('不确定度与粗大误差', () => {
  it('t 分布分位数', () => {
    expect(tQuantile(0.975, 1)).toBeCloseTo(12.706, 3);
    expect(tQuantile(0.975, 9)).toBeCloseTo(2.262, 3);
    expect(tQuantile(0.975, 30)).toBeCloseTo(2.042, 3);
    expect(tQuantile(0.995, 10)).toBeCloseTo(3.169, 3);
    expect(tQuantile(0.975, Infinity)).toBeCloseTo(1.96, 3);
    expect(tCdf(0, 5)).toBeCloseTo(0.5, 12);
  });
  it('A 类不确定度 u_A = s/√n', () => {
    const d = describeData([1, 2, 3, 4, 5]);
    expect(d.mean).toBe(3);
    expect(d.s).toBeCloseTo(Math.sqrt(2.5), 12);
    expect(d.sMean).toBeCloseTo(Math.sqrt(2.5) / Math.sqrt(5), 12);
    const b = uncertaintyBudget([1, 2, 3, 4, 5], { a: Math.sqrt(3), dist: 'uniform', coverage: 'k2' });
    expect(b.uA).toBeCloseTo(Math.sqrt(0.5), 12);
    expect(b.uB).toBeCloseTo(1, 12);
    expect(b.uc).toBeCloseTo(Math.sqrt(1.5), 12);
    expect(b.U).toBeCloseTo(2 * Math.sqrt(1.5), 12);
    // Welch–Satterthwaite: ν_eff = (n−1)(uc/uA)^4 = 4·9 = 36
    expect(b.nuEff).toBeCloseTo(36, 9);
    expect(typeB(0.6, 'normal', 3)).toBeCloseTo(0.2, 12);
    expect(typeB(Math.sqrt(6), 'triangular')).toBeCloseTo(1, 12);
  });
  it('结果表达式修约', () => {
    expect(formatResult('R', 138.5055, 0.1234, 'Ω', 'k=2')).toBe('R = (138.51 ± 0.12) Ω, k=2');
    expect(roundResult(10.04567, 0.0996).U).toBe('0.10');
    expect(roundResult(1234.4, 23).value).toBe('1234');
    expect(roundResult(1234.4, 23).U).toBe('23');
  });
  it('格拉布斯临界值与教材附表一致', () => {
    const table: [number, number][] = [[3, 1.15], [5, 1.67], [10, 2.18], [20, 2.56], [30, 2.75]];
    for (const [n, g] of table) expect(grubbsCritical(n, 0.05)).toBeCloseTo(g, 2);
    expect(grubbsCritical(10, 0.01)).toBeCloseTo(2.41, 2);
  });
  it('格拉布斯与 3σ 准则检出人工植入的异常值', () => {
    const rand = seededRandom(123);
    const data = Array.from({ length: 20 }, () => 100 + 0.1 * gaussian(rand));
    data[7] = 100 + 0.8; // 植入粗大误差
    const g = grubbsTest(data, 0.05);
    expect(g.outliers).toContain(7);
    expect(g.outliers.length).toBe(1);
    const p = pautaTest(data);
    expect(p.outliers).toContain(7);
    const clean = grubbsTest(data.filter((_, i) => i !== 7), 0.05);
    expect(clean.outliers.length).toBe(0);
  });
  it('直方图计数守恒', () => {
    const h = histogram([1, 2, 2, 3, 3, 3, 4, 4, 5], 5);
    expect(h.counts.reduce((a, b) => a + b, 0)).toBe(9);
    expect(h.counts[2]).toBe(3);
  });
});

describe('传感器统一模型', () => {
  it('所有传感器特性函数有限且工作点在量程内', () => {
    const ids: SensorId[] = ['pt100', 'tc', 'ntc', 'strain', 'cap', 'hall'];
    for (const id of ids) {
      const s = buildSensor(id, DEFAULT_PARAMS);
      expect(s.x0).toBeGreaterThanOrEqual(s.xmin);
      expect(s.x0).toBeLessThanOrEqual(s.xmax);
      for (let i = 0; i <= 20; i++) expect(Number.isFinite(s.f(s.xmin + ((s.xmax - s.xmin) * i) / 20))).toBe(true);
    }
    expect(buildSensor('pt100', DEFAULT_PARAMS).f(100)).toBeCloseTo(138.5055, 4);
    const diff = buildSensor('hall', { ...DEFAULT_PARAMS, hall: { ...DEFAULT_PARAMS.hall, mode: 'diff' } });
    expect(diff.f(0)).toBeCloseTo(0, 9);
    expect(diff.f(1)).toBeGreaterThan(0);
  });
});
