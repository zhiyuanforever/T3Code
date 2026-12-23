import { describe, expect, it } from 'vitest';
import { cabs } from '../math/complex';
import { polyRoots } from './roots';
import { seededRandom } from '../math/stats';
import { besselI0, firWindow, kaiserAttenuation, kaiserBeta } from './windows';
import { firWindowDesign, firGainAt, movingAverage, type BandType } from './fir';
import { buttap, cheb1ap, iirDesign, prewarp, zpk2sos, zpk2tf, type IirType } from './iir';
import { freqGrid, freqzSos, freqzTf, groupDelayNumeric, groupDelaySos, groupDelayTf, lfilter, sosfilt, unwrapPhase } from './response';
import {
  createStream,
  demoSample,
  designFilter,
  filterFreqz,
  measureFilter,
  metricsGrid,
  noisePowerGain,
  theoreticalSnr,
  type DemoSignal,
  type DesignSpec,
} from './design';

const FS = 1000;
const dbAt = (b: number[], a: number[], f: number) => freqzTf(b, a, FS, Float64Array.of(f)).db[0];
const sosDbAt = (sos: number[][], f: number, fs = FS) => freqzSos(sos, fs, Float64Array.of(f)).db[0];

const baseSpec = (p: Partial<DesignSpec> = {}): DesignSpec => ({
  family: 'iir',
  firMethod: 'window',
  window: 'hamming',
  beta: 6,
  firOrder: 64,
  maLen: 8,
  iirType: 'butter',
  iirOrder: 4,
  rp: 1,
  band: 'lowpass',
  fs: FS,
  f1: 100,
  f2: 200,
  ...p,
});

describe('窗函数与贝塞尔函数', () => {
  it('I0 级数与已知值一致', () => {
    expect(besselI0(0)).toBe(1);
    expect(besselI0(1)).toBeCloseTo(1.2660658777520082, 13);
    expect(besselI0(5)).toBeCloseTo(27.239871823604442, 10);
    expect(besselI0(10)).toBeCloseTo(2815.716628466254, 7);
  });
  it('窗函数对称，凯泽窗 β=0 退化为矩形窗', () => {
    for (const t of ['rect', 'hann', 'hamming', 'blackman', 'kaiser'] as const) {
      const w = firWindow(t, 31, 8);
      for (let i = 0; i < 31; i++) expect(w[i]).toBeCloseTo(w[30 - i], 14);
      expect(w[15]).toBeCloseTo(1, 12);
    }
    const k0 = firWindow('kaiser', 16, 0);
    k0.forEach((v) => expect(v).toBeCloseTo(1, 14));
  });
  it('凯泽经验公式互逆', () => {
    for (const A of [30, 45, 60, 80]) expect(kaiserAttenuation(kaiserBeta(A))).toBeCloseTo(A, 6);
  });
});

describe('FIR 窗函数法', () => {
  const bands: BandType[] = ['lowpass', 'highpass', 'bandpass', 'bandstop'];
  it('系数对称（线性相位），且增益已归一化', () => {
    for (const band of bands) {
      for (const window of ['rect', 'hann', 'hamming', 'blackman', 'kaiser'] as const) {
        const { h, order } = firWindowDesign({ band, order: 40, fs: FS, f1: 100, f2: 250, window, beta: 7 });
        expect(h.length).toBe(order + 1);
        for (let i = 0; i < h.length; i++) expect(h[i]).toBeCloseTo(h[h.length - 1 - i], 14);
        const fRef = band === 'lowpass' || band === 'bandstop' ? 0 : band === 'highpass' ? FS / 2 : 175;
        expect(firGainAt(h, fRef, FS)).toBeCloseTo(1, 12);
      }
    }
  });
  it('低通直流增益 Σh = 1', () => {
    const { h } = firWindowDesign({ band: 'lowpass', order: 50, fs: FS, f1: 80, window: 'hann' });
    expect(h.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 13);
  });
  it('高通奇数阶自动调整为偶数阶', () => {
    const r = firWindowDesign({ band: 'highpass', order: 31, fs: FS, f1: 100, window: 'hamming' });
    expect(r.order).toBe(32);
    expect(r.adjusted).toBe(true);
  });
  it('线性相位：群延迟恒为 N/2', () => {
    const { h } = firWindowDesign({ band: 'lowpass', order: 40, fs: FS, f1: 150, window: 'hamming' });
    const f = freqGrid(FS, 50, 120);
    const gd = groupDelayTf(h, [1], FS, f);
    gd.forEach((g) => expect(g).toBeCloseTo(20, 8));
  });
  it('汉明窗低通阻带衰减 ≥ 50 dB、截止处约 −6 dB', () => {
    const N = 80;
    const { h } = firWindowDesign({ band: 'lowpass', order: N, fs: FS, f1: 100, window: 'hamming' });
    const dfw = (3.3 * FS) / (N + 1);
    const f = freqGrid(FS, 2000);
    const r = freqzTf(h, [1], FS, f);
    let sMax = -Infinity;
    for (let i = 0; i < f.length; i++) if (f[i] >= 100 + dfw / 2) sMax = Math.max(sMax, r.db[i]);
    expect(sMax).toBeLessThan(-50);
    expect(dbAt(h, [1], 100)).toBeCloseTo(-6.02, 0);
  });
  it('滑动平均：零点位于 fs·k/M，直流增益 1', () => {
    const h = movingAverage(10);
    expect(firGainAt(h, 0, FS)).toBeCloseTo(1, 14);
    expect(firGainAt(h, 100, FS)).toBeLessThan(1e-12);
    expect(firGainAt(h, 300, FS)).toBeLessThan(1e-12);
    const d = designFilter(baseSpec({ family: 'fir', firMethod: 'movavg', maLen: 10 }));
    expect(d.zeros.length).toBe(9);
    d.zeros.forEach((z) => expect(cabs(z)).toBeCloseTo(1, 8));
  });
  it('高阶 FIR 零点求解：零点满足 H(z)=0，且耗时可接受', () => {
    const t0 = performance.now();
    const d = designFilter(baseSpec({ family: 'fir', window: 'kaiser', beta: 8, firOrder: 128, band: 'bandpass', f1: 100, f2: 220 }));
    const dt = performance.now() - t0;
    expect(d.zeros.length).toBe(128);
    expect(d.poles.length).toBe(128);
    expect(dt).toBeLessThan(1500);
    // 线性相位 FIR 零点成 (z, 1/z*) 镜像对出现：∏|z| = |h_N/h_0| = 1
    const logProd = d.zeros.reduce((s, z) => s + Math.log(cabs(z)), 0);
    expect(logProd).toBeCloseTo(0, 4);
    // 残差：|Σh_k z^{N-k}| / Σ|h_k||z|^{N-k} → 0
    for (const z of d.zeros) {
      let pr = 0;
      let pi = 0;
      let sc = 0;
      for (const c of d.b) {
        const nr = pr * z.re - pi * z.im + c;
        pi = pr * z.im + pi * z.re;
        pr = nr;
        sc = sc * cabs(z) + Math.abs(c);
      }
      expect(Math.hypot(pr, pi) / sc).toBeLessThan(1e-9);
    }
  });
  it('polyRoots 求根与已知根一致', () => {
    const r = polyRoots([1, -6, 11, -6, 0]).map((z) => z.re).sort((a, b) => a - b);
    [0, 1, 2, 3].forEach((v, i) => expect(r[i]).toBeCloseTo(v, 10));
    const c = polyRoots([2, 0, 0, 0, 0, 0, 0, 0, -2]); // z^8 = 1
    expect(c.length).toBe(8);
    c.forEach((z) => expect(cabs(z)).toBeCloseTo(1, 12));
  });
});

describe('IIR 模拟原型', () => {
  it('巴特沃斯极点位于左半单位圆', () => {
    for (let n = 1; n <= 10; n++) {
      const { p, k } = buttap(n);
      expect(p.length).toBe(n);
      p.forEach((x) => {
        expect(cabs(x)).toBeCloseTo(1, 14);
        expect(x.re).toBeLessThan(0);
      });
      expect(k).toBe(1);
    }
  });
  it('切比雪夫原型：Ω=1 处衰减恰为 rp', () => {
    for (const n of [2, 3, 5]) {
      const rp = 0.5;
      const { p, k } = cheb1ap(n, rp);
      // |H(j1)| = k / |∏(j − p)|
      let re = 1;
      let im = 0;
      for (const x of p) {
        const ar = -x.re;
        const ai = 1 - x.im;
        const nr = re * ar - im * ai;
        im = re * ai + im * ar;
        re = nr;
      }
      const g = k / Math.hypot(re, im);
      expect(20 * Math.log10(g)).toBeCloseTo(-rp, 9);
    }
  });
  it('预畸变公式', () => {
    expect(prewarp(250, 1000)).toBeCloseTo(2000 * Math.tan(Math.PI / 4), 10);
  });
});

describe('IIR 数字滤波器（双线性变换）', () => {
  it('巴特沃斯低通：截止频率处 −3.01 dB（误差 < 0.05 dB），DC 增益 = 1', () => {
    for (let n = 1; n <= 10; n++) {
      for (const fc of [20, 100, 300, 450]) {
        const sos = zpk2sos(iirDesign({ type: 'butter', band: 'lowpass', order: n, fs: FS, f1: fc }));
        expect(Math.abs(sosDbAt(sos, fc) + 3.0103)).toBeLessThan(0.05);
        expect(Math.abs(sosDbAt(sos, 0))).toBeLessThan(1e-9);
      }
    }
  });
  it('巴特沃斯高通 / 带通 / 带阻的边缘频率均为 −3.01 dB', () => {
    const hp = zpk2sos(iirDesign({ type: 'butter', band: 'highpass', order: 5, fs: FS, f1: 120 }));
    expect(sosDbAt(hp, 120)).toBeCloseTo(-3.0103, 3);
    expect(sosDbAt(hp, FS / 2)).toBeCloseTo(0, 9);
    const bp = zpk2sos(iirDesign({ type: 'butter', band: 'bandpass', order: 4, fs: FS, f1: 100, f2: 200 }));
    expect(sosDbAt(bp, 100)).toBeCloseTo(-3.0103, 3);
    expect(sosDbAt(bp, 200)).toBeCloseTo(-3.0103, 3);
    // 中心频率（预畸变域几何中心对应的数字频率）增益为 1
    const w0 = Math.sqrt(prewarp(100, FS) * prewarp(200, FS));
    const f0 = (FS / Math.PI) * Math.atan(w0 / (2 * FS));
    expect(sosDbAt(bp, f0)).toBeCloseTo(0, 9);
    const bs = zpk2sos(iirDesign({ type: 'butter', band: 'bandstop', order: 3, fs: FS, f1: 40, f2: 60 }));
    expect(sosDbAt(bs, 40)).toBeCloseTo(-3.0103, 3);
    expect(sosDbAt(bs, 60)).toBeCloseTo(-3.0103, 3);
    expect(sosDbAt(bs, 0)).toBeCloseTo(0, 9);
    expect(sosDbAt(bs, (FS / Math.PI) * Math.atan(Math.sqrt(prewarp(40, FS) * prewarp(60, FS)) / (2 * FS)))).toBeLessThan(-200);
  });
  it('切比雪夫 I 型：通带纹波等于设定值，截止处衰减 = rp', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      for (const rp of [0.1, 0.5, 1, 3]) {
        const sos = zpk2sos(iirDesign({ type: 'cheby1', band: 'lowpass', order: n, fs: FS, f1: 150, rp }));
        const f = freqGrid(FS, 3001, 150);
        const r = freqzSos(sos, FS, f);
        let mx = -Infinity;
        let mn = Infinity;
        r.db.forEach((v) => {
          mx = Math.max(mx, v);
          mn = Math.min(mn, v);
        });
        expect(mx).toBeCloseTo(0, 4);
        expect(mx - mn).toBeCloseTo(rp, 4);
        expect(r.db[r.db.length - 1]).toBeCloseTo(-rp, 6);
      }
    }
  });
  it('所有设计的极点模 < 1（稳定）', () => {
    const types: IirType[] = ['butter', 'cheby1'];
    const bands: BandType[] = ['lowpass', 'highpass', 'bandpass', 'bandstop'];
    for (const type of types)
      for (const band of bands)
        for (let n = 1; n <= 10; n++) {
          const z = iirDesign({ type, band, order: n, fs: FS, f1: 30, f2: 70, rp: 1 });
          expect(z.p.length).toBe(band === 'bandpass' || band === 'bandstop' ? 2 * n : n);
          z.p.forEach((p) => expect(cabs(p)).toBeLessThan(1));
        }
  });
  it('SOS 级联与直接型频率响应一致', () => {
    const f = freqGrid(FS, 400);
    for (const band of ['lowpass', 'highpass', 'bandpass', 'bandstop'] as BandType[]) {
      const zpk = iirDesign({ type: 'cheby1', band, order: 4, fs: FS, f1: 120, f2: 260, rp: 1 });
      const { b, a } = zpk2tf(zpk);
      const r1 = freqzTf(b, a, FS, f);
      const r2 = freqzSos(zpk2sos(zpk), FS, f);
      for (let i = 0; i < f.length; i++) {
        expect(r2.re[i]).toBeCloseTo(r1.re[i], 7);
        expect(r2.im[i]).toBeCloseTo(r1.im[i], 7);
      }
      // 时域滤波一致
      const x = Array.from({ length: 300 }, (_, i) => Math.sin(i * 0.3) + (i % 17 === 0 ? 1 : 0));
      const y1 = lfilter(b, a, x);
      const y2 = sosfilt(zpk2sos(zpk), x);
      for (let i = 0; i < x.length; i++) expect(y2[i]).toBeCloseTo(y1[i], 8);
    }
  });
  it('高阶窄带：SOS 形式依然精确（−3 dB 点误差 < 0.05 dB）', () => {
    const sos = zpk2sos(iirDesign({ type: 'butter', band: 'bandpass', order: 10, fs: 8000, f1: 45, f2: 55 }));
    expect(Math.abs(sosDbAt(sos, 45, 8000) + 3.0103)).toBeLessThan(0.05);
    expect(Math.abs(sosDbAt(sos, 55, 8000) + 3.0103)).toBeLessThan(0.05);
  });
});

describe('频率响应、群延迟与时域响应', () => {
  it('群延迟解析式与相位数值微分一致', () => {
    const sos = zpk2sos(iirDesign({ type: 'butter', band: 'lowpass', order: 4, fs: FS, f1: 100 }));
    const f = freqGrid(FS, 2001, 250);
    const r = freqzSos(sos, FS, f);
    const ph = unwrapPhase(r.phase);
    const g1 = groupDelaySos(sos, FS, f);
    const g2 = groupDelayNumeric(ph, f, FS);
    for (let i = 5; i < f.length - 5; i += 50) expect(g2[i]).toBeCloseTo(g1[i], 3);
  });
  it('相位展开后连续', () => {
    const { h } = firWindowDesign({ band: 'lowpass', order: 30, fs: FS, f1: 200, window: 'hamming' });
    const f = freqGrid(FS, 500, 180);
    const ph = unwrapPhase(freqzTf(h, [1], FS, f).phase);
    for (let i = 1; i < ph.length; i++) expect(Math.abs(ph[i] - ph[i - 1])).toBeLessThan(Math.PI);
    // 线性相位 φ = −ωN/2
    const w = (2 * Math.PI * f[400]) / FS;
    expect(ph[400]).toBeCloseTo(-w * 15, 8);
  });
  it('正弦稳态输出幅值 = |H(e^{jω})|', () => {
    for (const spec of [
      baseSpec({ iirType: 'butter', iirOrder: 4, f1: 100 }),
      baseSpec({ iirType: 'cheby1', iirOrder: 5, band: 'highpass', f1: 120, rp: 1 }),
      baseSpec({ family: 'fir', band: 'bandpass', window: 'blackman', firOrder: 60, f1: 100, f2: 200 }),
    ]) {
      const d = designFilter(spec);
      for (const f0 of [50, 110, 150, 300]) {
        const st = createStream(d);
        const N = 6000;
        // 稳态段取整数个周期（1 s），用正交相关法求输出正弦幅值
        let c = 0;
        let s = 0;
        for (let n = 0; n < N; n++) {
          const y = st.process(Math.sin((2 * Math.PI * f0 * n) / FS));
          if (n >= N - FS) {
            c += y * Math.cos((2 * Math.PI * f0 * n) / FS);
            s += y * Math.sin((2 * Math.PI * f0 * n) / FS);
          }
        }
        const amp = (2 / FS) * Math.hypot(c, s);
        const H = filterFreqz(d, Float64Array.of(f0)).mag[0];
        expect(Math.abs(amp - H)).toBeLessThan(1e-4);
      }
    }
  });
  it('阶跃响应终值 = 直流增益', () => {
    const d = designFilter(baseSpec({ iirOrder: 6, f1: 80 }));
    const st = createStream(d);
    let y = 0;
    for (let n = 0; n < 3000; n++) y = st.process(1);
    expect(y).toBeCloseTo(1, 8);
  });
  it('噪声功率增益 Σh² 与 (1/π)∫|H|²dω 一致（帕塞瓦尔定理）', () => {
    const d = designFilter(baseSpec({ iirType: 'cheby1', iirOrder: 4, f1: 150, rp: 0.5 }));
    const f = freqGrid(FS, 20001);
    const r = filterFreqz(d, f);
    let integ = 0;
    for (let i = 1; i < f.length; i++) integ += ((r.mag[i] ** 2 + r.mag[i - 1] ** 2) / 2) * (f[i] - f[i - 1]);
    integ /= FS / 2;
    expect(noisePowerGain(d)).toBeCloseTo(integ, 6);
  });
});

describe('设计指标测量与演示信号', () => {
  it('巴特沃斯：实测 −3 dB 截止 = 设定值、稳定', () => {
    const d = designFilter(baseSpec({ iirOrder: 6, f1: 125 }));
    const m = measureFilter(filterFreqz(d, metricsGrid(FS)), d, 50);
    expect(m.cutoffs.length).toBe(1);
    expect(m.cutoffs[0]).toBeCloseTo(125, 1);
    expect(d.stable).toBe(true);
    expect(d.order).toBe(6);
    expect(m.stopAtten).toBeGreaterThan(20);
  });
  it('切比雪夫：实测通带纹波 = rp', () => {
    const d = designFilter(baseSpec({ iirType: 'cheby1', iirOrder: 5, rp: 0.8, f1: 150 }));
    const m = measureFilter(filterFreqz(d, metricsGrid(FS)), d, 50);
    expect(m.passRipple).toBeCloseTo(0.8, 2);
  });
  it('理论 SNR 与实测 SNR 接近（线性叠加原理）', () => {
    const d = designFilter(baseSpec({ iirOrder: 6, f1: 30 }));
    const sig: DemoSignal = { sigFreq: 10, sigAmp: 1, humOn: true, humFreq: 50, humAmp: 0.6, hfOn: true, hfFreq: 250, hfAmp: 0.4, noiseOn: true, noiseStd: 0.3 };
    const rand = seededRandom(7);
    const ss = createStream(d);
    const sv = createStream(d);
    let ps = 0;
    let pv = 0;
    const N = 40000;
    for (let n = 0; n < N; n++) {
      const { s, v } = demoSample(sig, n / FS, rand);
      const ys = ss.process(s);
      const yv = sv.process(v);
      if (n > 2000) {
        ps += ys * ys;
        pv += yv * yv;
      }
    }
    const th = theoreticalSnr(d, sig, noisePowerGain(d));
    expect(10 * Math.log10(ps / pv)).toBeCloseTo(th.outDb, 0);
    expect(th.outDb).toBeGreaterThan(th.inDb + 10);
  });
});
