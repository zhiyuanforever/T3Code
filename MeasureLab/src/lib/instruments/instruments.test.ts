import { describe, it, expect } from 'vitest';
import { seq125, TIMEBASES, VOLTS_PER_DIV, nearestIndex, snapUp, stepValue } from './scale';
import {
  defaultAwgChannel,
  awgBlock,
  awgInstFreq,
  awgMean,
  awgTheoryRms,
  awgTheoryVpp,
  awgValue,
} from './awg';
import {
  DsoEngine,
  adcQuantize,
  adcRange,
  frontEnd,
  mathCombine,
  rcAlpha,
  sampleInterval,
  screenX,
  screenY,
  RECORD_POINTS,
  type DsoConfig,
  type FrontEndState,
} from './dso';
import { measure, topBase, findCrossings } from './measure';
import { lissajousPhase, approxRatio, phaseFromDelay } from './lissajous';
import { autoset, analyzeSignal, chooseTimebase, channelLayout, chooseVertical } from './autoset';

/** 确定性伪随机数（Mulberry32），保证测试完全可复现 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('scale 1-2-5 刻度工具', () => {
  it('seq125 生成标准 1-2-5 序列', () => {
    expect(seq125(1, 100)).toEqual([1, 2, 5, 10, 20, 50, 100]);
    expect(TIMEBASES[0]).toBeCloseTo(1e-6, 12);
    expect(TIMEBASES[TIMEBASES.length - 1]).toBeCloseTo(1, 12);
    expect(VOLTS_PER_DIV[0]).toBeCloseTo(1e-3, 12);
    expect(VOLTS_PER_DIV[VOLTS_PER_DIV.length - 1]).toBeCloseTo(10, 12);
  });

  it('nearestIndex / snapUp / stepValue 工作正确', () => {
    expect(TIMEBASES[nearestIndex(TIMEBASES, 2.4e-4)]).toBeCloseTo(2e-4, 12);
    expect(TIMEBASES[nearestIndex(TIMEBASES, 3.5e-4)]).toBeCloseTo(5e-4, 12);
    expect(snapUp(VOLTS_PER_DIV, 0.35)).toBeCloseTo(0.5, 12);
    expect(snapUp(VOLTS_PER_DIV, 100)).toBe(VOLTS_PER_DIV[VOLTS_PER_DIV.length - 1]);
    expect(stepValue(VOLTS_PER_DIV, 1, 1)).toBeCloseTo(2, 12);
    expect(stepValue(VOLTS_PER_DIV, 1, -1)).toBeCloseTo(0.5, 12);
  });
});

describe('awg 多通道任意波形发生器', () => {
  it('正弦波 Vrms = A / √2 且叠加直流偏置满足 √(Voff² + A²/2)', () => {
    const ch = defaultAwgChannel({ type: 'sine', freq: 1000, amp: 2.5, offset: 0 });
    expect(awgTheoryRms(ch)).toBeCloseTo(2.5 / Math.SQRT2, 6);
    expect(awgTheoryVpp(ch)).toBeCloseTo(5.0, 6);
    expect(awgMean(ch)).toBeCloseTo(0, 6);

    const chOff = defaultAwgChannel({ type: 'sine', freq: 1000, amp: 2, offset: 1.5 });
    expect(awgTheoryRms(chOff)).toBeCloseTo(Math.hypot(1.5, 2 / Math.SQRT2), 6);
    expect(awgMean(chOff)).toBeCloseTo(1.5, 6);
  });

  it('方波、三角波、锯齿波、脉冲与直流的理论 RMS 正确', () => {
    const sq = defaultAwgChannel({ type: 'square', amp: 3, duty: 0.25 });
    expect(awgTheoryRms(sq)).toBeCloseTo(3, 6);
    expect(awgMean(sq)).toBeCloseTo(-1.5, 6);

    const tri = defaultAwgChannel({ type: 'triangle', amp: 3 });
    expect(awgTheoryRms(tri)).toBeCloseTo(3 / Math.sqrt(3), 6);

    const saw = defaultAwgChannel({ type: 'sawtooth', amp: 2 });
    expect(awgTheoryRms(saw)).toBeCloseTo(2 / Math.sqrt(3), 6);

    const pulse = defaultAwgChannel({ type: 'pulse', amp: 4, duty: 0.25 });
    expect(awgTheoryRms(pulse)).toBeCloseTo(4 * Math.sqrt(0.25), 6);
    expect(awgMean(pulse)).toBeCloseTo(1, 6);

    const dc = defaultAwgChannel({ type: 'dc', amp: 1.2, offset: 0.8 });
    expect(awgTheoryRms(dc)).toBeCloseTo(2.0, 6);
    expect(awgTheoryVpp(dc)).toBe(0);
  });

  it('AM 调幅信号采样有效值与理论值一致', () => {
    const ch = defaultAwgChannel({
      type: 'sine',
      freq: 2000,
      amp: 2,
      mod: 'am',
      amDepth: 0.6,
      amFreq: 100,
    });
    const fs = 100000;
    const n = 10000; // 100 ms = 10 个调制周期、200 个载波周期
    const buf = new Float64Array(n);
    awgBlock(ch, 0, 1 / fs, n, buf);
    let s2 = 0;
    let vmax = -Infinity;
    for (let i = 0; i < n; i++) {
      s2 += buf[i] * buf[i];
      if (buf[i] > vmax) vmax = buf[i];
    }
    const rms = Math.sqrt(s2 / n);
    expect(rms).toBeCloseTo(awgTheoryRms(ch), 3);
    expect(vmax).toBeGreaterThan(3.18);
    expect(vmax).toBeLessThanOrEqual(2 * (1 + 0.6) + 1e-9);
  });

  it('FM 调频瞬时频率等于 fc + Δf·cos(2π fm t)', () => {
    const ch = defaultAwgChannel({
      type: 'sine',
      freq: 1000,
      amp: 1,
      mod: 'fm',
      fmDev: 250,
      fmFreq: 50,
    });
    expect(awgInstFreq(ch, 0)).toBeCloseTo(1250, 6);
    expect(awgInstFreq(ch, 0.01)).toBeCloseTo(750, 6);
    expect(awgInstFreq(ch, 0.005)).toBeCloseTo(1000, 6);
  });

  it('关闭通道输出恒为 0；叠加高斯噪声标准差接近设定值', () => {
    const off = defaultAwgChannel({ enabled: false, amp: 5 });
    expect(awgValue(off, 0.001)).toBe(0);
    expect(awgTheoryRms(off)).toBe(0);

    const noisy = defaultAwgChannel({ type: 'dc', amp: 0, offset: 0, noise: 0.5 });
    const rand = mulberry32(42);
    const n = 20000;
    const buf = new Float64Array(n);
    awgBlock(noisy, 0, 1e-4, n, buf, 0, rand);
    let s2 = 0;
    for (let i = 0; i < n; i++) s2 += buf[i] * buf[i];
    expect(Math.sqrt(s2 / n)).toBeCloseTo(0.5, 1);
  });
});

describe('measure 自动测量', () => {
  it('正弦波：Vrms = A/√2，频率误差 < 0.5%，Vpp = 2A', () => {
    const A = 3.2;
    const f = 1234;
    const dt = 2e-6; // 500 kSa/s, 1000 点 = 2 ms ≈ 2.47 周期
    const n = 2000;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) y[i] = A * Math.sin(2 * Math.PI * f * i * dt + 0.3);

    const m = measure(y, dt);
    expect(m.vrms).toBeCloseTo(A / Math.SQRT2, 2);
    expect(m.vpp).toBeCloseTo(2 * A, 2);
    expect(Math.abs(m.vavg)).toBeLessThan(0.02);
    const freqErr = Math.abs(m.freq - f) / f;
    expect(freqErr).toBeLessThan(0.005);
    expect(Math.abs(m.period - 1 / f) / (1 / f)).toBeLessThan(0.005);
  });

  it('方波占空比测量准确（30% 与 70%）', () => {
    for (const duty of [0.3, 0.5, 0.7]) {
      const ch = defaultAwgChannel({ type: 'square', freq: 1000, amp: 2, duty });
      const dt = 1e-6;
      const n = 4000; // 4 ms = 4 周期
      const y = new Float64Array(n);
      awgBlock(ch, 0, dt, n, y);
      const m = measure(y, dt);
      expect(Math.abs(m.duty - duty)).toBeLessThan(0.005);
      expect(Math.abs(m.freq - 1000) / 1000).toBeLessThan(0.005);
      expect(m.top).toBeCloseTo(2, 2);
      expect(m.base).toBeCloseTo(-2, 2);
    }
  });

  it('上升时间（10% → 90%）与一阶 RC 阶跃解析解 ln(9)·τ 一致', () => {
    const tau = 20e-6; // 20 µs -> tr = ln(9)*tau ≈ 43.94 µs
    const dt = 0.5e-6; // 2 MSa/s
    const period = 1e-3; // 1 kHz
    const n = 4000; // 2 ms = 2 周期
    const y = new Float64Array(n);
    let state = 0;
    const alpha = 1 - Math.exp(-dt / tau);
    for (let i = 0; i < n; i++) {
      const t = i * dt;
      const target = (t % period) < period / 2 ? 1 : 0;
      state += alpha * (target - state);
      y[i] = state;
    }
    const m = measure(y, dt);
    const expectedRise = Math.log(9) * tau;
    expect(Math.abs(m.rise - expectedRise) / expectedRise).toBeLessThan(0.03);
    expect(Math.abs(m.fall - expectedRise) / expectedRise).toBeLessThan(0.03);
    expect(m.riseLimited).toBe(false);
  });

  it('topBase 与 findCrossings 边界情况', () => {
    const dc = new Float64Array(100).fill(1.5);
    expect(topBase(dc, 1.5, 1.5)).toEqual({ top: 1.5, base: 1.5 });
    const m = measure(dc, 1e-6);
    expect(m.vavg).toBeCloseTo(1.5, 6);
    expect(m.vrms).toBeCloseTo(1.5, 6);
    expect(Number.isNaN(m.freq)).toBe(true);

    const { rising, falling } = findCrossings([0, 0.4, 0.8, 1, 0.6, 0.2, 0], 0.5, 0.1);
    expect(rising.length).toBe(1);
    expect(falling.length).toBe(1);
  });
});

describe('dso 前端处理与触发采集引擎', () => {
  it('ADC 量化与满量程削波、屏幕坐标换算、MATH 运算', () => {
    const [lo, hi] = adcRange(1, 0);
    expect(lo).toBeCloseTo(-5, 3);
    expect(hi).toBeCloseTo(4.9609375, 4);
    expect(adcQuantize(10, 1, 0)).toBeCloseTo(hi, 6);
    expect(adcQuantize(-10, 1, 0)).toBeCloseTo(lo, 6);
    expect(screenX(2e-3, 1e-3, 0.5)).toBeCloseTo(1.5, 6);
    expect(screenY(2, 0.5, -1)).toBeCloseTo(3, 6);

    const a = new Float64Array([1, 2, 3]);
    const b = new Float64Array([4, -1, 2]);
    expect(Array.from(mathCombine('add', a, b))).toEqual([5, 1, 5]);
    expect(Array.from(mathCombine('sub', a, b))).toEqual([-3, 3, 1]);
    expect(Array.from(mathCombine('mul', a, b))).toEqual([4, -2, 6]);
  });

  it('frontEnd 支持 DC / AC / GND 耦合、反相与带宽限制', () => {
    const Ts = 1e-5; // 100 kSa/s
    const n = 2000;
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i++) raw[i] = 2.0 + 1.0 * Math.sin(2 * Math.PI * 1000 * i * Ts);
    const out = new Float64Array(n);

    // AC 耦合：初始化 ac = 2.0，输出平均值应接近 0
    const stAC: FrontEndState = { ac: 2.0, bw: 0, bwInit: false };
    frontEnd(raw, n, out, 0, stAC, { on: true, vdiv: 1, pos: 0, coupling: 'AC', invert: false, bwLimit: 0 }, Ts, Math.random, 0);
    let meanAC = 0;
    for (let i = 0; i < n; i++) meanAC += out[i];
    expect(Math.abs(meanAC / n)).toBeLessThan(0.05);

    // GND 耦合：输出恒为 0
    const stGND: FrontEndState = { ac: 0, bw: 0, bwInit: false };
    frontEnd(raw, n, out, 0, stGND, { on: true, vdiv: 1, pos: 0, coupling: 'GND', invert: false, bwLimit: 0 }, Ts, Math.random, 0);
    expect(out.every((v) => v === 0)).toBe(true);

    // 反相
    const stInv: FrontEndState = { ac: 0, bw: 0, bwInit: false };
    frontEnd(raw, n, out, 0, stInv, { on: true, vdiv: 1, pos: 0, coupling: 'DC', invert: true, bwLimit: 0 }, Ts, Math.random, 0);
    expect(out[0]).toBeCloseTo(-2.0, 1);

    // 带宽限制：fc = 1000 Hz 处对 1000 Hz 正弦衰减约 1/√2 ≈ 0.707
    const sine = new Float64Array(n);
    for (let i = 0; i < n; i++) sine[i] = Math.sin(2 * Math.PI * 1000 * i * Ts);
    const stBW: FrontEndState = { ac: 0, bw: 0, bwInit: false };
    frontEnd(sine, n, out, 0, stBW, { on: true, vdiv: 0.5, pos: 0, coupling: 'DC', invert: false, bwLimit: 1000 }, Ts, Math.random, 0);
    const mBW = measure(out.subarray(500), Ts);
    expect(mBW.vpp / 2).toBeCloseTo(1 / Math.SQRT2, 1);
    expect(rcAlpha(1000, Ts)).toBeCloseTo(1 - Math.exp(-2 * Math.PI * 1000 * Ts), 10);
  });

  it('DsoEngine 上升沿与下降沿触发对齐且单次触发自动停止', () => {
    const ch = defaultAwgChannel({ type: 'sine', freq: 1000, amp: 2, offset: 0 });
    const rand = mulberry32(123);
    const engine = new DsoEngine(
      1,
      (_c, t0, dt, n, out, off) => awgBlock(ch, t0, dt, n, out, off, rand),
      () => 0,
      rand,
    );
    const cfg: DsoConfig = {
      tdiv: 2e-4, // 200 µs/div -> 整屏 2 ms = 2 周期
      hpos: 0,
      ch: [{ on: true, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 }],
      trig: { source: 0, slope: 'rise', level: 0.5, mode: 'normal', hyst: 0.1, holdoff: 0 },
    };

    // 推进 10 ms，确保捕获触发记录
    let rec = null;
    for (let i = 1; i <= 10; i++) {
      const res = engine.step(i * 1e-3, cfg);
      if (res.records.length) rec = res.records[res.records.length - 1];
    }
    expect(rec).not.toBeNull();
    expect(rec!.triggered).toBe(true);
    expect(rec!.n).toBeGreaterThanOrEqual(RECORD_POINTS);

    // 验证 t = 0 处插值电压等于触发电平 0.5 V，且斜率为正
    const idxFloat = (0 - rec!.t0) / rec!.dt;
    const k = Math.floor(idxFloat);
    const frac = idxFloat - k;
    const vAt0 = rec!.data[0][k] * (1 - frac) + rec!.data[0][k + 1] * frac;
    expect(vAt0).toBeCloseTo(0.5, 1);
    expect(rec!.data[0][k + 1] - rec!.data[0][k]).toBeGreaterThan(0);

    // 下降沿 + 单次触发
    const cfgFall: DsoConfig = {
      ...cfg,
      trig: { ...cfg.trig, slope: 'fall', level: -0.5, mode: 'single' },
    };
    engine.arm(0.01);
    let singleRec = null;
    let lastRes = null;
    for (let i = 11; i <= 20; i++) {
      lastRes = engine.step(i * 1e-3, cfgFall);
      if (lastRes.records.length) singleRec = lastRes.records[lastRes.records.length - 1];
    }
    expect(singleRec).not.toBeNull();
    expect(engine.isStopped).toBe(true);
    expect(lastRes!.status).toBe('stop');
    const idxF = (0 - singleRec!.t0) / singleRec!.dt;
    const kf = Math.floor(idxF);
    const fracF = idxF - kf;
    const vAt0F = singleRec!.data[0][kf] * (1 - fracF) + singleRec!.data[0][kf + 1] * fracF;
    expect(vAt0F).toBeCloseTo(-0.5, 1);
    expect(singleRec!.data[0][kf + 1] - singleRec!.data[0][kf]).toBeLessThan(0);
    expect(sampleInterval(cfg.tdiv)).toBeCloseTo(2e-6, 12);
  });
});

describe('lissajous 李萨如图形与相位差', () => {
  it('由 sinφ = y0 / ymax 精确还原 0°..180° 相位差', () => {
    const n = 2000;
    const testAngles = [0, 30, 45, 60, 90, 120, 150, 180];
    for (const phiDeg of testAngles) {
      const phi = (phiDeg * Math.PI) / 180;
      const x = new Float64Array(n);
      const y = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const w = (4 * Math.PI * i) / n; // 2 个完整周期
        x[i] = 2.0 * Math.sin(w);
        y[i] = 1.5 * Math.sin(w + phi);
      }
      const res = lissajousPhase(x, y);
      expect(res.valid).toBe(true);
      expect(res.sinPhi).toBeCloseTo(Math.sin(phi), 2);
      expect(Math.abs(res.phaseDeg - phiDeg)).toBeLessThan(1.0);
    }
  });

  it('approxRatio 与 phaseFromDelay 正确', () => {
    expect(approxRatio(1.5)).toMatchObject({ p: 3, q: 2 });
    expect(approxRatio(2 / 3)).toMatchObject({ p: 2, q: 3 });
    expect(phaseFromDelay(0.25e-3, 1000)).toBeCloseTo(90, 6);
  });
});

describe('autoset 自动设置', () => {
  it('单通道 1 kHz 2 V 正弦波自动选择合适的时基、灵敏度与触发电平', () => {
    const ch1 = defaultAwgChannel({ type: 'sine', freq: 1000, amp: 2, offset: 0.5 });
    const ch2 = defaultAwgChannel({ enabled: false });
    const samplers = [ch1, ch2].map((ch) => (t0: number, dt: number, n: number, out: Float64Array) => {
      awgBlock(ch, t0, dt, n, out);
    });
    const res = autoset(samplers, 0, 0);
    expect(res.trigSource).toBe(0);
    expect(res.tdiv).toBeCloseTo(2e-4, 12); // 2.5 / (10 * 1000) = 250 µs -> 最近 200 µs/div
    expect(res.channels[0].on).toBe(true);
    expect(res.channels[1].on).toBe(false);
    expect(res.channels[0].vdiv).toBeCloseTo(1, 12); // Vpp=4V / 6div = 0.67 -> snapUp 1 V/div
    expect(res.trigLevel).toBeCloseTo(0.5, 1);
    expect(Math.abs(res.freq - 1000) / 1000).toBeLessThan(0.01);
  });

  it('多通道自动分屏布局与单函数辅助接口', () => {
    expect(channelLayout(2).centers).toEqual([2, -2]);
    expect(channelLayout(4).centers).toEqual([3, 1, -1, -3]);
    expect(chooseTimebase(5000)).toBeCloseTo(5e-5, 12);
    const info = analyzeSignal((t0, dt, n, out) => {
      for (let i = 0; i < n; i++) out[i] = 1.2 * Math.sin(2 * Math.PI * 2000 * (t0 + i * dt));
    }, 0);
    expect(info.active).toBe(true);
    expect(chooseVertical(info, 0, 6).vdiv).toBeCloseTo(0.5, 12);
  });
});
