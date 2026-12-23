/** 实时滤波演示：滚动波形 + 频谱对比 + SNR（线性叠加分离有用信号与干扰） */
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { EChart } from '@/components/EChart';
import { baseOption, axis, line, fmtNum } from '@/components/chart';
import { Readout, ReadoutGrid } from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import { amplitudeSpectrum } from '@/lib/dsp/fft';
import { createStream, demoSample, filterFreqz, responseLength, type DemoSignal, type DesignedFilter } from '@/lib/filters/design';
import type { Streamable } from '@/lib/filters/response';
import type { DataSeries } from '@/lib/data/store';

const BUF = 1 << 15;
const MASK = BUF - 1;

interface Sim {
  n: number;
  x: Float64Array;
  y: Float64Array;
  s: Float64Array;
  v: Float64Array;
  ys: Float64Array;
  yv: Float64Array;
  since: number;
  fy: Streamable;
  fs_: Streamable;
  fv: Streamable;
  carry: number;
  acc: number;
}

export interface DemoStats {
  snrIn: number;
  snrOut: number;
}

export function RealtimeDemo({
  d,
  sig,
  running,
  speed,
  win,
  theory,
  exportRef,
}: {
  d: DesignedFilter;
  sig: DemoSignal;
  running: boolean;
  speed: number;
  win: number;
  theory: { inDb: number; outDb: number };
  exportRef: MutableRefObject<(() => { series: DataSeries; stats: DemoStats }) | null>;
}) {
  const { palette: p } = useTheme();
  const fs = d.spec.fs;
  const sigRef = useRef(sig);
  sigRef.current = sig;
  const sim = useRef<Sim | null>(null);
  const [tick, setTick] = useState(0);

  const advance = (count: number) => {
    const S = sim.current;
    if (!S) return;
    const sp = sigRef.current;
    for (let k = 0; k < count; k++) {
      const i = S.n & MASK;
      const { s, v } = demoSample(sp, S.n / fs);
      const x = s + v;
      S.x[i] = x;
      S.s[i] = s;
      S.v[i] = v;
      S.y[i] = S.fy.process(x);
      S.ys[i] = S.fs_.process(s);
      S.yv[i] = S.fv.process(v);
      S.n++;
      S.since++;
    }
  };

  // 初始化 / 滤波器变化时重建滤波器状态（输入信号连续）
  useEffect(() => {
    if (!sim.current) {
      sim.current = {
        n: 0,
        x: new Float64Array(BUF),
        y: new Float64Array(BUF),
        s: new Float64Array(BUF),
        v: new Float64Array(BUF),
        ys: new Float64Array(BUF),
        yv: new Float64Array(BUF),
        since: 0,
        fy: createStream(d),
        fs_: createStream(d),
        fv: createStream(d),
        carry: 0,
        acc: 0,
      };
      // 预填充约 2.5 s 数据，打开页面即可看到稳态波形
      advance(Math.round(fs * 2.5));
    } else {
      const S = sim.current;
      S.fy = createStream(d);
      S.fs_ = createStream(d);
      S.fv = createStream(d);
      S.since = 0;
    }
    setTick((t) => t + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  useAnimationFrame((dt) => {
    const S = sim.current;
    if (!S) return;
    const want = dt * fs * speed + S.carry;
    const count = Math.floor(want);
    S.carry = want - count;
    advance(Math.min(count, BUF / 4));
    S.acc += dt;
    if (S.acc >= 0.045) {
      S.acc = 0;
      setTick((t) => t + 1);
    }
  }, running);

  const nfft = fs >= 4000 ? 4096 : 2048;

  // 频谱横轴对应的 |H(f)|
  const hLine = useMemo(() => {
    const half = nfft / 2;
    const f = new Float64Array(half);
    for (let k = 1; k <= half; k++) f[k - 1] = (k * fs) / nfft;
    const r = filterFreqz(d, f);
    const out: number[][] = [];
    for (let i = 0; i < half; i++) out.push([f[i], Math.max(-140, r.db[i])]);
    return out;
  }, [d, fs, nfft]);

  const view = useMemo(() => {
    const S = sim.current;
    if (!S) return null;
    const end = S.n;
    const W = Math.min(Math.round(win * fs), end, BUF - 1);
    const step = Math.max(1, Math.ceil(W / 1400));
    const xIn: number[][] = [];
    const yOut: number[][] = [];
    const sRef: number[][] = [];
    for (let k = end - W; k < end; k += step) {
      const i = k & MASK;
      const t = k / fs;
      xIn.push([t, S.x[i]]);
      yOut.push([t, S.y[i]]);
      sRef.push([t, S.s[i]]);
    }
    // 频谱
    const L = Math.min(nfft, end);
    const xs = new Float64Array(L);
    const ysl = new Float64Array(L);
    for (let k = 0; k < L; k++) {
      const i = (end - L + k) & MASK;
      xs[k] = S.x[i];
      ysl[k] = S.y[i];
    }
    const spX = amplitudeSpectrum(xs, fs, 'hann', nfft);
    const spY = amplitudeSpectrum(ysl, fs, 'hann', nfft);
    const specIn: number[][] = [];
    const specOut: number[][] = [];
    for (let k = 1; k < spX.freq.length; k++) {
      specIn.push([spX.freq[k], Math.max(-140, spX.db[k])]);
      specOut.push([spY.freq[k], Math.max(-140, spY.db[k])]);
    }
    // SNR：跳过滤波器瞬态，取最近 ≤1 s 数据
    const skip = Math.min(responseLength(d), fs);
    const M = Math.min(fs, S.since - skip, end);
    let snrIn = NaN;
    let snrOut = NaN;
    if (M >= fs * 0.2) {
      let ps = 0;
      let pv = 0;
      let pys = 0;
      let pyv = 0;
      for (let k = end - M; k < end; k++) {
        const i = k & MASK;
        ps += S.s[i] ** 2;
        pv += S.v[i] ** 2;
        pys += S.ys[i] ** 2;
        pyv += S.yv[i] ** 2;
      }
      snrIn = 10 * Math.log10(ps / pv);
      snrOut = 10 * Math.log10(pys / pyv);
    }
    return { xIn, yOut, sRef, specIn, specOut, t0: (end - W) / fs, t1: end / fs, snrIn, snrOut };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, win, fs, nfft, d]);

  exportRef.current = () => {
    const S = sim.current!;
    const end = S.n;
    const W = Math.min(Math.round(win * fs), end, BUF - 1);
    const rows: number[][] = [];
    for (let k = end - W; k < end; k++) {
      const i = k & MASK;
      rows.push([k / fs, S.s[i], S.x[i], S.y[i]]);
    }
    return {
      series: { name: '实时滤波波形', columns: ['t (s)', '有用信号 s (V)', '输入 x (V)', '输出 y (V)'], rows },
      stats: { snrIn: view?.snrIn ?? NaN, snrOut: view?.snrOut ?? NaN },
    };
  };

  const timeOpt = useMemo(() => {
    if (!view) return {};
    return {
      ...baseOption(p, { legend: true, grid: { left: 52, right: 16, bottom: 36 } }),
      xAxis: axis(p, { name: 't (s)', min: view.t0, max: view.t1, nameGap: 24, formatter: (v: number) => v.toFixed(2) }),
      yAxis: axis(p, { name: '幅值 (V)', nameGap: 36 }),
      series: [
        line('输入 x = s + v', view.xIn, p.series[0], { lineStyle: { width: 1, color: p.series[0], opacity: 0.75 } }),
        line('有用信号 s', view.sRef, p.textMute, { lineStyle: { width: 1, color: p.textMute, type: 'dashed' } }),
        line('输出 y', view.yOut, p.series[1], { lineStyle: { width: 2, color: p.series[1] } }),
      ],
    };
  }, [view, p]);

  const specOpt = useMemo(() => {
    if (!view) return {};
    const mk = [sig.sigFreq, sig.humOn ? sig.humFreq : NaN, sig.hfOn ? sig.hfFreq : NaN].filter((f) => Number.isFinite(f) && f < fs / 2);
    return {
      ...baseOption(p, { legend: true, grid: { left: 52, right: 16, bottom: 36 } }),
      xAxis: axis(p, { name: 'f (Hz)', min: 0, max: fs / 2, nameGap: 24 }),
      yAxis: axis(p, { name: '幅值 (dB)', min: -120, max: 20, nameGap: 36, interval: 20 }),
      series: [
        line('输入频谱', view.specIn, p.series[0], { lineStyle: { width: 1, color: p.series[0], opacity: 0.8 } }),
        line('输出频谱', view.specOut, p.series[1], { lineStyle: { width: 1.4, color: p.series[1] } }),
        line('|H(f)| (dB)', hLine, p.series[2], {
          lineStyle: { width: 1.4, color: p.series[2], type: 'dashed' },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: p.gridStrong, type: 'dotted' },
            label: { color: p.textDim, fontSize: 10, formatter: (o: { value: number }) => `${fmtNum(o.value, 3)}Hz` },
            data: mk.map((f) => ({ xAxis: f })),
          },
        }),
      ],
    };
  }, [view, p, hLine, fs, sig.sigFreq, sig.humOn, sig.humFreq, sig.hfOn, sig.hfFreq]);

  const fmtDb = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '—');
  const imp = view && Number.isFinite(view.snrOut) ? view.snrOut - view.snrIn : NaN;

  return (
    <div className="stack">
      <ReadoutGrid cols={5}>
        <Readout label="输入 SNR（实测）" value={fmtDb(view?.snrIn ?? NaN)} unit="dB" tone="ch1" testId="snr-in" />
        <Readout label="输出 SNR（实测）" value={fmtDb(view?.snrOut ?? NaN)} unit="dB" tone="ch2" testId="snr-out" sub={Number.isFinite(view?.snrOut ?? NaN) ? undefined : '滤波器瞬态中…'} />
        <Readout label="SNR 改善" value={Number.isFinite(imp) ? `${imp >= 0 ? '+' : ''}${imp.toFixed(1)}` : '—'} unit="dB" tone={Number.isFinite(imp) && imp < 0 ? 'danger' : 'ok'} testId="snr-gain" />
        <Readout label="理论输入 SNR" value={fmtDb(theory.inDb)} unit="dB" tone="accent" />
        <Readout label="理论输出 SNR" value={fmtDb(theory.outDb)} unit="dB" tone="accent" testId="snr-theory" />
      </ReadoutGrid>
      <div className="screen-frame flt-screen">
        <EChart option={timeOpt} height={250} data-testid="rt-wave" />
      </div>
      <div className="screen-frame flt-screen">
        <EChart option={specOpt} height={230} data-testid="rt-spec" />
      </div>
    </div>
  );
}
