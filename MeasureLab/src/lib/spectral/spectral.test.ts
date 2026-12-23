import { describe, expect, it } from 'vitest';
import { amplitudeSpectrum, makeWindow, type WindowType } from '../dsp/fft';
import { analyzeSpectrum, ipdft, periodicTones, synthesize, IDEAL_THD, type Tone } from './analysis';
import { ENBW_THEORY, WINDOW_TYPES, enbwExact, enbwNumeric, windowKernel, windowMetrics, windowResponseDb } from './window';
import { quantizeArray } from './sampling';

const tone = (freq: number, amp: number, phaseDeg = 0): Tone => ({ enabled: true, freq, amp, phaseDeg });

describe('窗函数特性', () => {
  it('ENBW 数值计算与理论值一致（矩形 1、汉宁 1.5、汉明 1.363、布莱克曼 1.727、平顶 3.77）', () => {
    for (const w of WINDOW_TYPES) {
      const num = enbwNumeric(makeWindow(w, 4096));
      expect(num).toBeCloseTo(enbwExact(w), 9);
      expect(Math.abs(num - ENBW_THEORY[w])).toBeLessThan(0.005);
    }
  });

  it('窗谱核与零填充 FFT 结果一致', () => {
    const N = 64;
    for (const w of WINDOW_TYPES) {
      const win = makeWindow(w, N);
      const P = 16;
      const spec = amplitudeSpectrum(win, 1, 'rect', N * P); // 对窗本身做长 FFT
      // amplitudeSpectrum 返回 2|X|/Σ1，换算回 |X|
      for (const nu of [0.5, 1.25, 3.5, 7.75]) {
        const k = Math.round(nu * P);
        const fftMag = (spec.amp[k] * N) / 2;
        expect(fftMag).toBeCloseTo(windowKernel(w, k / P, N), 8);
      }
    }
  });

  it('最高旁瓣、扇贝损失、-3dB 带宽与经典数据一致', () => {
    const ref: Partial<Record<WindowType, { sl: number; sc: number; bw: number }>> = {
      rect: { sl: -13.26, sc: 3.92, bw: 0.886 },
      hann: { sl: -31.47, sc: 1.42, bw: 1.44 },
      hamming: { sl: -42.68, sc: 1.75, bw: 1.30 },
      blackman: { sl: -58.11, sc: 1.10, bw: 1.64 },
    };
    for (const [w, r] of Object.entries(ref) as [WindowType, { sl: number; sc: number; bw: number }][]) {
      const m = windowMetrics(w);
      expect(Math.abs(m.sidelobeDb - r.sl)).toBeLessThan(0.3);
      expect(Math.abs(m.scallopDb - r.sc)).toBeLessThan(0.05);
      expect(Math.abs(m.bw3dB - r.bw)).toBeLessThan(0.02);
    }
    const ft = windowMetrics('flattop');
    expect(ft.scallopDb).toBeLessThan(0.02);
    expect(ft.sidelobeDb).toBeLessThan(-85);
  });

  it('窗谱曲线峰值为 0 dB 且对称', () => {
    const c = windowResponseDb('hann', 5, 0.05);
    const mid = (c.length - 1) / 2;
    expect(c[mid][1]).toBeCloseTo(0, 9);
    expect(c[mid - 17][1]).toBeCloseTo(c[mid + 17][1], 6);
  });
});

describe('信号合成', () => {
  it('相量递推合成与直接计算一致', () => {
    const fs = 10000;
    const x = synthesize({ tones: [tone(123.4, 1.5, 30), tone(2345.6, 0.2, -70)], dc: 0.3, noiseRms: 0, fs, n: 5000, t0: 0.0123 });
    for (const i of [0, 1, 999, 1024, 4999]) {
      const t = 0.0123 + i / fs;
      const ref = 0.3 + 1.5 * Math.sin(2 * Math.PI * 123.4 * t + Math.PI / 6) + 0.2 * Math.sin(2 * Math.PI * 2345.6 * t - (70 * Math.PI) / 180);
      expect(x[i]).toBeCloseTo(ref, 9);
    }
  });

  it('方波傅里叶级数：奇次谐波幅值 4A/(πh)，且只保留奈奎斯特频率以下', () => {
    const t = periodicTones('square', 1000, 1, 20000, 99);
    expect(t.map((x) => x.freq)).toEqual([1000, 3000, 5000, 7000, 9000]);
    expect(t[2].amp).toBeCloseTo(4 / (5 * Math.PI), 12);
  });

  it('三角波带限合成在大量谐波下逼近理想三角波', () => {
    const fs = 1e6;
    const f0 = 100;
    const tones = periodicTones('triangle', f0, 1, fs, 400);
    const x = synthesize({ tones, dc: 0, noiseRms: 0, fs, n: 10000 });
    // 1/4 周期处为峰值 1
    expect(x[2500]).toBeCloseTo(1, 2);
    expect(x[5000]).toBeCloseTo(0, 6);
  });
});

describe('插值 DFT 基频估计', () => {
  const fs = 48000;
  const N = 4096;
  for (const w of WINDOW_TYPES) {
    it(`${w} 窗：非整周期单音的频率与幅值估计`, () => {
      for (const f of [1000, 1003.7, 2511.2, 7777.7]) {
        const x = synthesize({ tones: [tone(f, 0.8, 17)], dc: 0, noiseRms: 0, fs, n: N });
        const spec = amplitudeSpectrum(x, fs, w);
        let k0 = 1;
        for (let k = 1; k < spec.amp.length; k++) if (spec.amp[k] > spec.amp[k0]) k0 = k;
        const e = ipdft(spec, w, k0);
        const tolBin = w === 'rect' ? 0.01 : w === 'flattop' ? 0.05 : 0.002;
        expect(Math.abs(e.freq - f) / spec.df).toBeLessThan(tolBin);
        expect(Math.abs(e.amp - 0.8) / 0.8).toBeLessThan(w === 'rect' ? 0.01 : 0.002);
      }
    });
  }
});

describe('谐波与动态指标', () => {
  const fs = 48000;

  it('THD：基波 + 2、3 次谐波 → THD = √(0.1²+0.05²) = 11.18 %', () => {
    const x = synthesize({ tones: [tone(1000.3, 1), tone(2000.6, 0.1, 40), tone(3000.9, 0.05, 80)], dc: 0, noiseRms: 0, fs, n: 8192 });
    const a = analyzeSpectrum(x, fs, 'hann', { harmonics: 9 });
    expect(a.fundamental!.freq).toBeCloseTo(1000.3, 2);
    expect(a.harmonics[1].amp).toBeCloseTo(0.1, 3);
    expect(a.harmonics[2].amp).toBeCloseTo(0.05, 3);
    expect(Math.abs(a.thd - Math.hypot(0.1, 0.05))).toBeLessThan(5e-4);
    expect(a.thdDb).toBeCloseTo(20 * Math.log10(Math.hypot(0.1, 0.05)), 1);
  });

  it('SNR：A=1 正弦 + σ=0.01 白噪声 → SNR = 10lg(0.5/σ²) ≈ 36.99 dB', () => {
    for (const w of ['hann', 'blackman', 'flattop'] as WindowType[]) {
      const x = synthesize({ tones: [tone(1234.56, 1)], dc: 0.2, noiseRms: 0.01, fs, n: 16384, seed: 7 });
      // 以该次噪声实现的真实方差为基准
      let s2 = 0;
      for (let i = 0; i < x.length; i++) s2 += (x[i] - 0.2 - Math.sin((2 * Math.PI * 1234.56 * i) / fs)) ** 2;
      const sigma2 = s2 / x.length;
      expect(Math.abs(sigma2 / 1e-4 - 1)).toBeLessThan(0.05);
      const a = analyzeSpectrum(x, fs, w);
      expect(Math.abs(a.snr - 10 * Math.log10(0.5 / sigma2))).toBeLessThan(0.3);
      expect(Math.abs(a.sinad - a.snr)).toBeLessThan(0.1);
      expect(a.dc).toBeCloseTo(0.2, 2);
      // 噪声谱密度 σ/√(fs/2)
      expect(Math.abs(a.noiseDensity / (0.01 / Math.sqrt(fs / 2)) - 1)).toBeLessThan(0.03);
      // 噪声底（幅值谱单位）：E[A_k²] = 4σ²·ENBW/N
      const nf = 10 * Math.log10((4 * 1e-4 * a.enbw) / 16384);
      expect(Math.abs(a.noiseFloorDb - nf)).toBeLessThan(0.3);
    }
  });

  it('SINAD 同时计入噪声与谐波', () => {
    const x = synthesize({ tones: [tone(1500.2, 1), tone(3000.4, 0.01)], dc: 0, noiseRms: 0.005, fs, n: 16384, seed: 3 });
    const a = analyzeSpectrum(x, fs, 'blackman');
    const pn = 0.005 ** 2;
    const ph = 0.01 ** 2 / 2;
    expect(Math.abs(a.sinad - 10 * Math.log10(0.5 / (pn + ph)))).toBeLessThan(0.3);
  });

  it('ENOB：N 位量化满量程正弦 → ENOB ≈ N', () => {
    for (const bits of [8, 12]) {
      const x = synthesize({ tones: [tone(997.13, 0.999)], dc: 0, noiseRms: 0, fs, n: 16384 });
      const q = quantizeArray(x, bits, 1);
      const a = analyzeSpectrum(q, fs, 'blackman');
      expect(Math.abs(a.enob - bits)).toBeLessThan(0.3);
    }
    // 相干采样（素数个周期）+ 矩形窗：标准 ADC 动态测试方法
    for (const bits of [10, 14]) {
      const N = 16384;
      const x = synthesize({ tones: [tone((1021 * fs) / N, 0.999)], dc: 0, noiseRms: 0, fs, n: N });
      const a = analyzeSpectrum(quantizeArray(x, bits, 1), fs, 'rect');
      expect(Math.abs(a.enob - bits)).toBeLessThan(0.3);
    }
  });

  it('带限方波 THD 随谐波数增加逼近理想值 48.3 %', () => {
    const fs2 = 1_024_000;
    const tones = periodicTones('square', 1000, 1, fs2, 99);
    const x = synthesize({ tones, dc: 0, noiseRms: 0, fs: fs2, n: 16384 });
    const a = analyzeSpectrum(x, fs2, 'blackman', { harmonics: 99 });
    let ideal = 0;
    for (let h = 3; h <= 99; h += 2) ideal += 1 / (h * h);
    expect(a.thd).toBeCloseTo(Math.sqrt(ideal), 3);
    expect(IDEAL_THD.square).toBeCloseTo(0.4834, 4);
  });

  it('整周期（相干）采样时矩形窗无泄漏，非整周期时栅栏损失可达 3.92 dB', () => {
    const N = 4096;
    const df = fs / N;
    const x1 = synthesize({ tones: [tone(100 * df, 1)], dc: 0, noiseRms: 0, fs, n: N });
    const a1 = analyzeSpectrum(x1, fs, 'rect');
    expect(a1.snr).toBeGreaterThan(200);
    expect(a1.spec.amp[100]).toBeCloseTo(1, 9);
    const x2 = synthesize({ tones: [tone(100.5 * df, 1)], dc: 0, noiseRms: 0, fs, n: N });
    const a2 = analyzeSpectrum(x2, fs, 'rect');
    expect(a2.scallopNowDb).toBeCloseTo(3.92, 1);
    expect(a2.fundamental!.amp).toBeCloseTo(1, 2);
    expect(a2.snr).toBeLessThan(40); // 泄漏污染噪声底
    expect(a2.cycles).toBeCloseTo(100.5, 2);
  });
});
