import { describe, expect, it } from 'vitest';
import {
  aliasFrequency,
  aliasOrder,
  butterworthMag,
  butterworthResponse,
  evalSignal,
  imageFrequencies,
  isInvertedZone,
  lsb,
  nyquistZone,
  quantizeValue,
  reconstruct,
  rmsDiff,
  sqnrMeasured,
  sqnrTheory,
  sqnrTheoryForPower,
} from './sampling';

describe('混叠频率', () => {
  it('f_alias = |f − k·fs| 折叠到 [0, fs/2]', () => {
    const fs = 8000;
    expect(aliasFrequency(1000, fs)).toBe(1000);
    expect(aliasFrequency(4000, fs)).toBe(4000);
    expect(aliasFrequency(5000, fs)).toBe(3000);
    expect(aliasFrequency(7000, fs)).toBe(1000);
    expect(aliasFrequency(9000, fs)).toBe(1000);
    expect(aliasFrequency(12000, fs)).toBe(4000);
    expect(aliasFrequency(16000, fs)).toBe(0);
    expect(aliasFrequency(23500, fs)).toBe(500);
    expect(aliasOrder(23500, fs)).toBe(3);
    expect(nyquistZone(5000, fs)).toBe(2);
    expect(isInvertedZone(5000, fs)).toBe(true);
    expect(isInvertedZone(9000, fs)).toBe(false);
  });

  it('原信号与其混叠频率信号的采样值完全相同', () => {
    const fs = 1000;
    for (const f of [130, 870, 1130, 2370, 3460]) {
      const fa = aliasFrequency(f, fs);
      for (let n = 0; n < 50; n++) {
        expect(Math.cos((2 * Math.PI * f * n) / fs)).toBeCloseTo(Math.cos((2 * Math.PI * fa * n) / fs), 9);
      }
    }
  });

  it('镜像谱位于 k·fs ± f', () => {
    const im = imageFrequencies(300, 1000, 3000).map((x) => x.freq);
    expect(im).toEqual([300, 700, 1300, 1700, 2300, 2700]);
  });
});

describe('巴特沃斯抗混叠滤波器', () => {
  it('解析幅频公式：截止频率处 −3.01 dB，2fc 处 4 阶衰减 24.08 dB', () => {
    expect(butterworthMag(1000, 1000, 4)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(20 * Math.log10(butterworthMag(2000, 1000, 4))).toBeCloseTo(-10 * Math.log10(257), 9);
    // 高频渐近斜率 −20n dB/十倍频
    const a = 20 * Math.log10(butterworthMag(1e5, 1000, 4));
    const b = 20 * Math.log10(butterworthMag(1e6, 1000, 4));
    expect(a - b).toBeCloseTo(80, 3);
  });

  it('由极点计算的响应与解析幅频一致，截止频率处相位 −nπ/4', () => {
    for (const n of [1, 2, 4, 7]) {
      for (const f of [10, 500, 1000, 3333, 20000]) {
        expect(butterworthResponse(f, 1000, n).mag).toBeCloseTo(butterworthMag(f, 1000, n), 12);
      }
      expect(butterworthResponse(1000, 1000, n).phase).toBeCloseTo((-n * Math.PI) / 4, 10);
    }
  });
});

describe('信号重建', () => {
  const f = 100;
  const comps = [{ freq: f, amp: 1, phase: 0.3 }];

  function setup(fs: number, pad = 200) {
    const Ts = 1 / fs;
    const t0 = -pad * Ts;
    const M = Math.round((0.05 + 2 * pad * Ts) * fs) + 1;
    const samples = Array.from({ length: M }, (_, k) => evalSignal(comps, t0 + k * Ts));
    const t = Array.from({ length: 2000 }, (_, i) => (0.05 * i) / 1997);
    const ref = t.map((x) => evalSignal(comps, x));
    return { Ts, t0, samples, t, ref };
  }

  it('sinc 插值重建带限信号误差极小', () => {
    const { Ts, t0, samples, t, ref } = setup(1000);
    const y = reconstruct(samples, t0, Ts, t, 'sinc');
    expect(rmsDiff(y, ref)).toBeLessThan(5e-3);
  });

  it('线性插值误差 ≤ A(ωTs)²/8，零阶保持 RMS 误差 ≈ AωTs/√6', () => {
    const fs = 10000;
    const { Ts, t0, samples, t, ref } = setup(fs, 2);
    const lin = reconstruct(samples, t0, Ts, t, 'linear');
    let maxErr = 0;
    for (let i = 0; i < t.length; i++) maxErr = Math.max(maxErr, Math.abs(lin[i] - ref[i]));
    const w = 2 * Math.PI * f;
    expect(maxErr).toBeLessThanOrEqual(((w * Ts) ** 2) / 8 + 1e-9);
    const zoh = reconstruct(samples, t0, Ts, t, 'zoh');
    expect(Math.abs(rmsDiff(zoh, ref) / ((w * Ts) / Math.sqrt(6)) - 1)).toBeLessThan(0.05);
  });

  it('欠采样时 sinc 重建得到的是混叠频率信号', () => {
    const fs = 1000;
    const fin = 900; // 混叠到 100 Hz
    const Ts = 1 / fs;
    const pad = 300;
    const t0 = -pad * Ts;
    const samples = Array.from({ length: 2 * pad + 51 }, (_, k) => Math.cos(2 * Math.PI * fin * (t0 + k * Ts)));
    const t = Array.from({ length: 500 }, (_, i) => (0.05 * i) / 500);
    const y = reconstruct(samples, t0, Ts, t, 'sinc');
    const alias = t.map((x) => Math.cos(2 * Math.PI * 100 * x));
    expect(rmsDiff(y, alias)).toBeLessThan(1e-2);
  });
});

describe('量化与 SQNR', () => {
  it('中升型量化器：误差不超过 Δ/2，超量程饱和', () => {
    const d = lsb(8, 1);
    for (let x = -0.99; x < 0.99; x += 0.0137) expect(Math.abs(quantizeValue(x, 8, 1) - x)).toBeLessThanOrEqual(d / 2 + 1e-12);
    expect(quantizeValue(5, 8, 1)).toBeCloseTo(1 - d / 2, 12);
    expect(quantizeValue(-5, 8, 1)).toBeCloseTo(-1 + d / 2, 12);
    expect(quantizeValue(0.3, 1, 1)).toBe(0.5);
  });

  it('满量程正弦实测 SQNR 与 6.02N + 1.76 dB 误差 < 1 dB（N = 4…16）', () => {
    const vref = 2.5;
    const A = 0.999 * vref;
    const n = 65536;
    const x = Array.from({ length: n }, (_, i) => A * Math.sin(2 * Math.PI * 0.12345678 * i + 0.4));
    for (let bits = 4; bits <= 16; bits++) {
      const m = sqnrMeasured(x, bits, vref);
      const theory = sqnrTheory(bits) + 20 * Math.log10(A / vref);
      expect(Math.abs(m.sqnr - theory)).toBeLessThan(1);
      expect(Math.abs(m.sqnr - sqnrTheoryForPower(m.signalPower, bits, vref))).toBeLessThan(1);
      expect(m.clipped).toBe(false);
    }
  });
});
