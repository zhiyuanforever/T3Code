import { describe, expect, it } from 'vitest';
import { fft, ifft, dft, amplitudeSpectrum, findPeak, makeWindow } from './dsp/fft';
import { sampleWave, theoreticalRms, defaultWave } from './dsp/signals';
import { roots, polyFromRoots, polyMul, polyval, polyAdd, polyDeriv } from './math/poly';
import { cabs, cx, cmul, cdiv, csqrt } from './math/complex';
import { linearFit, mean, std, rms, tCritical95 } from './math/stats';
import { integrate } from './math/ode';
import { toCSV, parseCSV } from './data/csv';

describe('FFT', () => {
  it('与朴素 DFT 结果一致', () => {
    const x = Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.37) + 0.3 * Math.cos(i * 1.9) + (i % 7) * 0.05);
    const a = fft(x);
    const b = dft(x);
    for (let k = 0; k < 64; k++) {
      expect(a.re[k]).toBeCloseTo(b.re[k], 9);
      expect(a.im[k]).toBeCloseTo(b.im[k], 9);
    }
  });

  it('IFFT 可以还原原信号', () => {
    const x = Array.from({ length: 128 }, () => Math.random() - 0.5);
    const X = fft(x);
    const y = ifft(X.re, X.im);
    x.forEach((v, i) => expect(y.re[i]).toBeCloseTo(v, 12));
  });

  it('满足帕塞瓦尔定理', () => {
    const x = Array.from({ length: 256 }, (_, i) => Math.sin(i) * Math.exp(-i / 100));
    const X = fft(x);
    const et = x.reduce((s, v) => s + v * v, 0);
    let ef = 0;
    for (let k = 0; k < 256; k++) ef += X.re[k] ** 2 + X.im[k] ** 2;
    expect(ef / 256).toBeCloseTo(et, 9);
  });

  it('相干采样的正弦幅值和频率准确（各窗函数相干增益修正）', () => {
    const fs = 1024;
    const n = 1024;
    const x = sampleWave(defaultWave({ freq: 50, amp: 2.5 }), fs, n);
    for (const w of ['rect', 'hann', 'hamming', 'blackman', 'flattop'] as const) {
      const s = amplitudeSpectrum(x, fs, w);
      const p = findPeak(s);
      expect(p.freq).toBeCloseTo(50, 6);
      expect(p.amp).toBeCloseTo(2.5, 6);
    }
  });

  it('平顶窗对非整周期信号幅值误差 < 0.1%', () => {
    const fs = 1000;
    const x = sampleWave(defaultWave({ freq: 123.4, amp: 1 }), fs, 2048);
    const s = amplitudeSpectrum(x, fs, 'flattop');
    expect(Math.abs(findPeak(s).amp - 1)).toBeLessThan(1e-3);
  });

  it('汉宁窗系数对称且端点为 0', () => {
    const w = makeWindow('hann', 16);
    expect(w[0]).toBeCloseTo(0, 12);
    expect(w[8]).toBeCloseTo(1, 12);
    expect(w[3]).toBeCloseTo(w[13], 12);
  });
});

describe('信号发生器', () => {
  it('数值有效值与理论值一致', () => {
    for (const type of ['sine', 'square', 'triangle', 'sawtooth', 'pulse'] as const) {
      const p = defaultWave({ type, freq: 10, amp: 2, offset: 0.5, duty: 0.3 });
      const x = sampleWave(p, 100000, 100000);
      expect(rms(x)).toBeCloseTo(theoreticalRms(p), 2);
    }
  });
});

describe('多项式与复数', () => {
  it('复数基本运算', () => {
    const a = cx(3, 4);
    expect(cabs(a)).toBe(5);
    const q = cdiv(cmul(a, cx(1, -2)), cx(1, -2));
    expect(q.re).toBeCloseTo(3, 12);
    expect(q.im).toBeCloseTo(4, 12);
    const r = csqrt(cx(-4));
    expect(r.re).toBeCloseTo(0, 12);
    expect(Math.abs(r.im)).toBeCloseTo(2, 12);
  });

  it('多项式乘法、加法与求导', () => {
    expect(polyMul([1, 1], [1, -1])).toEqual([1, 0, -1]);
    expect(polyAdd([1, 2, 3], [1, 1])).toEqual([1, 3, 4]);
    expect(polyDeriv([1, 2, 3])).toEqual([2, 2]);
    expect(polyval([1, 2, 3], 2)).toBe(11);
  });

  it('高阶多项式求根精确', () => {
    const r = [cx(-1), cx(-2), cx(-3, 4), cx(-3, -4), cx(0.5), cx(-10)];
    const p = polyFromRoots(r);
    const found = roots(p);
    expect(found).toHaveLength(6);
    for (const target of r) {
      const best = Math.min(...found.map((f) => cabs({ re: f.re - target.re, im: f.im - target.im })));
      expect(best).toBeLessThan(1e-8);
    }
  });

  it('二次方程与零根', () => {
    const r = roots([1, 2, 5, 0]);
    expect(r).toHaveLength(3);
    expect(r.some((z) => cabs(z) < 1e-12)).toBe(true);
    expect(r.some((z) => Math.abs(z.re + 1) < 1e-12 && Math.abs(z.im - 2) < 1e-12)).toBe(true);
  });
});

describe('统计', () => {
  it('均值、样本标准差', () => {
    const x = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(x)).toBe(5);
    expect(std(x)).toBeCloseTo(2.13809, 4);
  });
  it('最小二乘拟合', () => {
    const x = [0, 1, 2, 3, 4];
    const y = x.map((v) => 3 * v - 1);
    const f = linearFit(x, y);
    expect(f.slope).toBeCloseTo(3, 12);
    expect(f.intercept).toBeCloseTo(-1, 12);
    expect(f.r2).toBeCloseTo(1, 12);
  });
  it('t 分布临界值', () => {
    expect(tCritical95(9)).toBe(2.262);
    expect(tCritical95(1000)).toBe(1.96);
  });
});

describe('RK4 积分', () => {
  it('一阶指数衰减误差 < 1e-8', () => {
    const { y } = integrate((_t, s) => [-2 * s[0]], [1], 0, 1, 0.001);
    expect(y[y.length - 1][0]).toBeCloseTo(Math.exp(-2), 9);
  });
  it('简谐振子能量守恒', () => {
    const { y } = integrate((_t, s) => [s[1], -s[0]], [1, 0], 0, 2 * Math.PI * 10, 0.01);
    const last = y[y.length - 1];
    expect(last[0]).toBeCloseTo(1, 6);
    expect(last[1]).toBeCloseTo(0, 6);
  });
});

describe('CSV', () => {
  it('转义与解析往返一致', () => {
    const text = toCSV(['名称', '值'], [['a,b', 1.5], ['引号"测试"', -2], ['换行\n', 3]]);
    const rows = parseCSV(text);
    expect(rows[0]).toEqual(['名称', '值']);
    expect(rows[1]).toEqual(['a,b', '1.5']);
    expect(rows[2]).toEqual(['引号"测试"', '-2']);
    expect(rows[3]).toEqual(['换行\n', '3']);
  });
});
