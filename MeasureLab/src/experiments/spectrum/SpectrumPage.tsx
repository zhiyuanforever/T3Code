import { useCallback, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtAxis, fmtNum, fmtSI, line } from '@/components/chart';
import { Badge, Button, ControlGroup, Led, Panel, Readout, ReadoutGrid, Segmented, Select, Slider, Toggle } from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import { makeWindow, WINDOW_LABELS, type WindowType } from '@/lib/dsp/fft';
import {
  analyzeSpectrum,
  IDEAL_THD,
  periodicTones,
  synthesize,
  type Tone,
  type WaveKind,
} from '@/lib/spectral/analysis';
import { WINDOW_TYPES, windowKernel, windowMetrics, windowResponseDb, windowShape } from '@/lib/spectral/window';
import type { RecordSnapshot } from '@/lib/data/store';
import { spectrumDoc } from './doc';
import './spectrum.css';

const FS_OPTIONS = [
  { value: '1000', label: '1 kHz' },
  { value: '4000', label: '4 kHz' },
  { value: '8000', label: '8 kHz' },
  { value: '16000', label: '16 kHz' },
  { value: '48000', label: '48 kHz' },
  { value: '96000', label: '96 kHz' },
  { value: '192000', label: '192 kHz' },
];

const N_OPTIONS = [
  { value: '256', label: '256' },
  { value: '512', label: '512' },
  { value: '1024', label: '1024' },
  { value: '2048', label: '2048' },
  { value: '4096', label: '4096' },
  { value: '8192', label: '8192' },
  { value: '16384', label: '16384' },
];

const DEFAULT_TONES: Tone[] = [
  { enabled: true, freq: 1000, amp: 1.0, phaseDeg: 0 },
  { enabled: true, freq: 2000, amp: 0.1, phaseDeg: 30 },
  { enabled: true, freq: 3000, amp: 0.05, phaseDeg: -45 },
  { enabled: false, freq: 5000, amp: 0.02, phaseDeg: 0 },
  { enabled: false, freq: 1050, amp: 0.01, phaseDeg: 0 },
];

type SpanMode = 'full' | 'quarter' | 'sixteenth' | 'fund';
type ScaleMode = 'db' | 'linear';
type TimeView = 'cycles' | 'full';
type WinView = 'freq' | 'time' | 'table';

const WAVE_LABELS: Record<WaveKind, string> = {
  tones: '分量合成',
  square: '方波',
  triangle: '三角波',
  sawtooth: '锯齿波',
};

export default function SpectrumPage() {
  const { palette } = useTheme();

  // 信号源参数
  const [waveKind, setWaveKind] = useState<WaveKind>('tones');
  const [tones, setTones] = useState<Tone[]>(DEFAULT_TONES);
  const [selectedTone, setSelectedTone] = useState(0);
  const [waveFreq, setWaveFreq] = useState(1000);
  const [waveAmp, setWaveAmp] = useState(1.0);
  const [waveHarmonics, setWaveHarmonics] = useState(15);
  const [dc, setDc] = useState(0);
  const [noiseOn, setNoiseOn] = useState(true);
  const [noiseRms, setNoiseRms] = useState(0.001);

  // 采样与 FFT 参数
  const [fs, setFs] = useState(48000);
  const [fftN, setFftN] = useState(4096);
  const [winType, setWinType] = useState<WindowType>('hann');
  const [maxHarmonics, setMaxHarmonics] = useState(9);

  // 显示选项
  const [scaleMode, setScaleMode] = useState<ScaleMode>('db');
  const [spanMode, setSpanMode] = useState<SpanMode>('quarter');
  const [showPhase, setShowPhase] = useState(false);
  const [timeView, setTimeView] = useState<TimeView>('cycles');
  const [showWindowedTime, setShowWindowedTime] = useState(false);
  const [winView, setWinView] = useState<WinView>('freq');

  // 实时动画状态
  const [live, setLive] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(0.5);
  const [liveFrame, setLiveFrame] = useState({ t0: 0, seed: 42 });
  const simRef = useRef({ t0: 0, seed: 42, acc: 0 });

  useAnimationFrame(
    (dt) => {
      const s = simRef.current;
      const baseF = waveKind === 'tones' ? Math.max(10, tones.find((t) => t.enabled)?.freq ?? 1000) : Math.max(10, waveFreq);
      s.t0 += (dt * liveSpeed) / baseF;
      s.acc += dt;
      if (s.acc >= 0.05) {
        s.acc = 0;
        s.seed = (s.seed + 1) % 100000;
        setLiveFrame({ t0: s.t0, seed: s.seed });
      }
    },
    live,
  );

  // 更新单个分量
  const updateTone = useCallback((idx: number, patch: Partial<Tone>) => {
    setTones((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }, []);

  // 快捷预设
  const applyPreset = useCallback(
    (preset: 'harmonics' | 'twotone' | 'weak' | 'coherent' | 'halfbin') => {
      const df = fs / fftN;
      if (preset === 'harmonics') {
        setWaveKind('tones');
        setTones(DEFAULT_TONES);
        setNoiseOn(true);
        setNoiseRms(0.001);
        setDc(0);
        setSpanMode('quarter');
      } else if (preset === 'twotone') {
        setWaveKind('tones');
        setTones([
          { enabled: true, freq: 1000, amp: 1.0, phaseDeg: 0 },
          { enabled: true, freq: 1060, amp: 0.15, phaseDeg: 0 },
          { enabled: false, freq: 3000, amp: 0.05, phaseDeg: 0 },
          { enabled: false, freq: 5000, amp: 0.02, phaseDeg: 0 },
          { enabled: false, freq: 7000, amp: 0.01, phaseDeg: 0 },
        ]);
        setNoiseOn(true);
        setNoiseRms(0.0005);
        setSpanMode('fund');
      } else if (preset === 'weak') {
        setWaveKind('tones');
        setTones([
          { enabled: true, freq: 1000, amp: 1.0, phaseDeg: 0 },
          { enabled: true, freq: 1080, amp: 0.005, phaseDeg: 0 },
          { enabled: false, freq: 3000, amp: 0.05, phaseDeg: 0 },
          { enabled: false, freq: 5000, amp: 0.02, phaseDeg: 0 },
          { enabled: false, freq: 7000, amp: 0.01, phaseDeg: 0 },
        ]);
        setNoiseOn(true);
        setNoiseRms(0.0001);
        setSpanMode('fund');
      } else if (preset === 'coherent' || preset === 'halfbin') {
        const offset = preset === 'coherent' ? 0 : 0.5;
        if (waveKind === 'tones') {
          const f1 = tones[0]?.freq ?? 1000;
          const k = Math.max(4, Math.round(f1 / df));
          const newF1 = Number(((k + offset) * df).toFixed(4));
          const ratio = f1 > 0 ? newF1 / f1 : 1;
          setTones((prev) =>
            prev.map((t, i) =>
              i === 0
                ? { ...t, enabled: true, freq: newF1 }
                : { ...t, freq: Math.min(fs / 2 - df, Number((t.freq * ratio).toFixed(4))) },
            ),
          );
        } else {
          const k = Math.max(4, Math.round(waveFreq / df));
          setWaveFreq(Number(((k + offset) * df).toFixed(4)));
        }
      }
    },
    [fs, fftN, waveKind, tones, waveFreq],
  );

  // 实际合成的分量列表
  const activeTones = useMemo(() => {
    if (waveKind === 'tones') {
      return tones.map((t) => ({ ...t, freq: Math.min(t.freq, fs / 2 - 1) }));
    }
    return periodicTones(waveKind, Math.min(waveFreq, fs / 2 - 1), waveAmp, fs, waveHarmonics);
  }, [waveKind, tones, waveFreq, waveAmp, waveHarmonics, fs]);

  // 合成信号与频谱分析
  const { signal, windowed, analysis } = useMemo(() => {
    const sig = synthesize({
      tones: activeTones,
      dc,
      noiseRms: noiseOn ? noiseRms : 0,
      fs,
      n: fftN,
      t0: liveFrame.t0,
      seed: liveFrame.seed,
    });
    const w = makeWindow(winType, fftN);
    const winSig = new Float64Array(fftN);
    for (let i = 0; i < fftN; i++) winSig[i] = sig[i] * w[i];
    const ana = analyzeSpectrum(sig, fs, winType, { harmonics: maxHarmonics });
    return { signal: sig, windowed: winSig, analysis: ana };
  }, [activeTones, dc, noiseOn, noiseRms, fs, fftN, winType, maxHarmonics, liveFrame]);

  // 窗函数对比静态缓存（只需算一次）
  const windowCompareData = useMemo(() => {
    return WINDOW_TYPES.map((w) => ({
      type: w,
      label: WINDOW_LABELS[w],
      metrics: windowMetrics(w, 2048),
      freqDb: windowResponseDb(w, 8, 0.04, 1024, -120),
      shape: windowShape(w, 129),
    }));
  }, []);

  // 时域波形图配置
  const timeOption = useMemo(() => {
    const f1 = analysis.fundamental?.freq ?? (waveKind === 'tones' ? tones[0].freq : waveFreq);
    const totalMs = (fftN / fs) * 1000;
    const showCount = timeView === 'cycles' ? Math.min(fftN, Math.max(64, Math.round((4 / Math.max(1, f1)) * fs))) : fftN;
    const stride = Math.max(1, Math.floor(showCount / 1200));
    const origPts: number[][] = [];
    const winPts: number[][] = [];
    for (let i = 0; i < showCount; i += stride) {
      const tMs = (i / fs) * 1000;
      origPts.push([tMs, signal[i]]);
      if (showWindowedTime) winPts.push([tMs, windowed[i]]);
    }
    const series: Record<string, unknown>[] = [line('原始信号 x(t)', origPts, palette.series[0])];
    if (showWindowedTime) {
      series.push(line(`加窗信号 x·w (${WINDOW_LABELS[winType]})`, winPts, palette.series[1], { lineStyle: { width: 1.4, color: palette.series[1], type: 'dashed' } }));
    }
    return {
      ...baseOption(palette, { legend: showWindowedTime, grid: { left: 54, right: 18, top: showWindowedTime ? 30 : 14, bottom: 36 } }),
      xAxis: axis(palette, { name: '时间 t (ms)', min: 0, max: timeView === 'cycles' ? ((showCount - 1) / fs) * 1000 : totalMs, nameGap: 24 }),
      yAxis: axis(palette, { name: '幅值 (V)', nameGap: 36 }),
      series,
    };
  }, [signal, windowed, fftN, fs, timeView, showWindowedTime, winType, analysis.fundamental, waveKind, tones, waveFreq, palette]);

  // 频谱图配置
  const spectrumOption = useMemo(() => {
    const { spec, fundamental, harmonics, noiseFloorDb, df } = analysis;
    const fNyq = fs / 2;
    let fMin = 0;
    let fMax = fNyq;
    if (spanMode === 'quarter') fMax = fNyq / 2;
    else if (spanMode === 'sixteenth') fMax = fNyq / 8;
    else if (spanMode === 'fund' && fundamental) {
      fMin = Math.max(0, fundamental.freq - 40 * df);
      fMax = Math.min(fNyq, fundamental.freq + 40 * df);
    }

    const kStart = Math.max(0, Math.floor(fMin / df));
    const kEnd = Math.min(spec.amp.length - 1, Math.ceil(fMax / df));
    const count = kEnd - kStart + 1;
    const stride = count > 2400 ? Math.ceil(count / 2400) : 1;

    const pts: number[][] = [];
    for (let k = kStart; k <= kEnd; k += stride) {
      let idx = k;
      // 降采样时保留局部峰值，防止窄谱峰丢失
      if (stride > 1) {
        let best = spec.amp[k];
        const lim = Math.min(kEnd, k + stride - 1);
        for (let j = k + 1; j <= lim; j++) {
          if (spec.amp[j] > best) {
            best = spec.amp[j];
            idx = j;
          }
        }
      }
      pts.push([spec.freq[idx], scaleMode === 'db' ? Math.max(-140, spec.db[idx]) : spec.amp[idx]]);
    }

    // 标注基波与前 5 次显著谐波
    const markData: Record<string, unknown>[] = [];
    for (const h of harmonics.slice(0, 6)) {
      if (h.freq < fMin || h.freq > fMax) continue;
      if (h.order > 1 && h.dbc < -85) continue;
      const yVal = scaleMode === 'db' ? Math.max(-140, spec.db[h.bin]) : spec.amp[h.bin];
      markData.push({
        name: h.order === 1 ? 'f1' : `H${h.order}`,
        coord: [spec.freq[h.bin], yVal],
        value: h.order === 1 ? `f1 ${fmtAxis(h.freq)}Hz` : `H${h.order}`,
        itemStyle: { color: h.order === 1 ? palette.accent : palette.accent2 },
        label: { color: palette.text, fontSize: 10, fontFamily: 'monospace' },
      });
    }

    const markLineData: Record<string, unknown>[] = [];
    if (scaleMode === 'db' && Number.isFinite(noiseFloorDb) && noiseFloorDb > -140) {
      markLineData.push({
        yAxis: noiseFloorDb,
        name: '噪声底',
        lineStyle: { color: palette.warn, type: 'dashed', width: 1 },
        label: { formatter: `噪声底 ${noiseFloorDb.toFixed(1)} dBV`, color: palette.warn, fontSize: 10, position: 'insideEndTop' },
      });
    }

    const series: Record<string, unknown>[] = [];

    if (spanMode === 'fund' && fundamental) {
      // 基波附近模式：叠加连续窗函数 DTFT 包络 + 离散谱线棒状图，直观展示栅栏效应
      const envPts: number[][] = [];
      const W0 = windowKernel(winType, 0, fftN);
      const nuSpan = 20;
      const steps = 400;
      for (let i = 0; i <= steps; i++) {
        const nu = -nuSpan + (2 * nuSpan * i) / steps;
        const f = fundamental.freq + nu * df;
        if (f < fMin || f > fMax) continue;
        const mag = (fundamental.amp * windowKernel(winType, nu, fftN)) / W0;
        const val = scaleMode === 'db' ? Math.max(-140, 20 * Math.log10(Math.max(mag, 1e-12))) : mag;
        envPts.push([f, val]);
      }
      series.push(
        line('窗函数连续谱包络', envPts, palette.textMute, {
          lineStyle: { width: 1.2, type: 'dashed', color: palette.textMute },
          sampling: undefined,
        }),
      );
      series.push({
        name: '离散 FFT 谱线',
        type: 'bar',
        barWidth: 2,
        data: pts,
        itemStyle: { color: palette.series[1] },
        markPoint: { symbol: 'circle', symbolSize: 7, label: { offset: [0, -10] }, data: markData },
        markLine: markLineData.length ? { silent: true, symbol: 'none', data: markLineData } : undefined,
      });
    } else {
      series.push(
        line(scaleMode === 'db' ? '单边幅值谱 (dBV)' : '单边幅值谱 (V)', pts, palette.series[1], {
          sampling: undefined,
          areaStyle: { color: palette.series[1], opacity: 0.08 },
          markPoint: { symbol: 'pin', symbolSize: 28, data: markData },
          markLine: markLineData.length ? { silent: true, symbol: 'none', data: markLineData } : undefined,
        }),
      );
    }

    return {
      ...baseOption(palette, { legend: spanMode === 'fund', grid: { left: 58, right: 20, top: spanMode === 'fund' ? 36 : 26, bottom: 38 } }),
      xAxis: axis(palette, { name: '频率 f (Hz)', min: fMin, max: fMax, nameGap: 25 }),
      yAxis: axis(palette, {
        name: scaleMode === 'db' ? '幅值 (dBV)' : '幅值 (V)',
        min: scaleMode === 'db' ? -140 : 0,
        max: scaleMode === 'db' ? 20 : undefined,
        nameGap: 40,
      }),
      series,
    };
  }, [analysis, fs, fftN, winType, scaleMode, spanMode, palette]);

  // 相位谱配置（可选展开）
  const phaseOption = useMemo(() => {
    if (!showPhase) return null;
    const { spec, fundamental, df } = analysis;
    const fNyq = fs / 2;
    let fMin = 0;
    let fMax = fNyq;
    if (spanMode === 'quarter') fMax = fNyq / 2;
    else if (spanMode === 'sixteenth') fMax = fNyq / 8;
    else if (spanMode === 'fund' && fundamental) {
      fMin = Math.max(0, fundamental.freq - 40 * df);
      fMax = Math.min(fNyq, fundamental.freq + 40 * df);
    }
    const kStart = Math.max(0, Math.floor(fMin / df));
    const kEnd = Math.min(spec.phase.length - 1, Math.ceil(fMax / df));
    const stride = Math.max(1, Math.ceil((kEnd - kStart + 1) / 1200));
    const pts: number[][] = [];
    for (let k = kStart; k <= kEnd; k += stride) {
      // 仅对高于噪声门限的谱线绘制相位，避免噪声随机相位刷屏
      const deg = (spec.phase[k] * 180) / Math.PI;
      pts.push([spec.freq[k], deg]);
    }
    return {
      ...baseOption(palette, { grid: { left: 58, right: 20, top: 14, bottom: 36 } }),
      xAxis: axis(palette, { name: '频率 f (Hz)', min: fMin, max: fMax, nameGap: 24 }),
      yAxis: axis(palette, { name: '相位 (°)', min: -180, max: 180, interval: 90, nameGap: 40 }),
      series: [line('相位谱', pts, palette.series[2], { lineStyle: { width: 1.1, color: palette.series[2] } })],
    };
  }, [showPhase, analysis, fs, spanMode, palette]);

  // 窗函数对比图配置
  const winChartOption = useMemo(() => {
    if (winView === 'table') return null;
    const isFreq = winView === 'freq';
    const series = windowCompareData.map((w, i) => {
      const isCur = w.type === winType;
      return line(w.label, isFreq ? w.freqDb : w.shape, palette.series[i % palette.series.length], {
        sampling: undefined,
        lineStyle: {
          width: isCur ? 2.4 : 1.15,
          opacity: isCur ? 1 : 0.55,
          color: palette.series[i % palette.series.length],
        },
        z: isCur ? 10 : 2,
      });
    });
    return {
      ...baseOption(palette, { legend: true, grid: { left: 54, right: 16, top: 34, bottom: 36 } }),
      xAxis: axis(palette, {
        name: isFreq ? '频率偏移 ν (bin)' : '归一化时间 n/N',
        min: isFreq ? -8 : 0,
        max: isFreq ? 8 : 1,
        nameGap: 24,
      }),
      yAxis: axis(palette, {
        name: isFreq ? '归一化增益 (dB)' : '窗权重 w[n]',
        min: isFreq ? -120 : -0.1,
        max: isFreq ? 5 : 1.1,
        nameGap: 38,
      }),
      series,
    };
  }, [winView, windowCompareData, winType, palette]);

  // 导出快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const { spec, fundamental, thd, snr, sinad, enob, df, enbw, noiseFloorDb } = analysis;
    const timeRows: number[][] = [];
    const tStep = Math.max(1, Math.floor(fftN / 2048));
    for (let i = 0; i < fftN; i += tStep) {
      timeRows.push([Number((i / fs).toFixed(7)), Number(signal[i].toFixed(6)), Number(windowed[i].toFixed(6))]);
    }
    const specRows: number[][] = [];
    const sStep = Math.max(1, Math.floor(spec.freq.length / 2048));
    for (let k = 0; k < spec.freq.length; k += sStep) {
      specRows.push([
        Number(spec.freq[k].toFixed(4)),
        Number(spec.amp[k].toFixed(7)),
        Number(spec.db[k].toFixed(3)),
        Number(((spec.phase[k] * 180) / Math.PI).toFixed(2)),
      ]);
    }
    return {
      params: {
        信号源: WAVE_LABELS[waveKind],
        采样率_Hz: fs,
        FFT点数: fftN,
        窗函数: WINDOW_LABELS[winType],
        直流_V: dc,
        噪声有效值_V: noiseOn ? noiseRms : 0,
      },
      metrics: {
        基频_Hz: fundamental ? Number(fundamental.freq.toFixed(3)) : '—',
        基波幅值_V: fundamental ? Number(fundamental.amp.toFixed(5)) : '—',
        THD_pct: Number.isFinite(thd) ? Number((thd * 100).toFixed(3)) : '—',
        SNR_dB: Number.isFinite(snr) ? Number(snr.toFixed(2)) : '—',
        SINAD_dB: Number.isFinite(sinad) ? Number(sinad.toFixed(2)) : '—',
        ENOB_bit: Number.isFinite(enob) ? Number(enob.toFixed(2)) : '—',
        频率分辨率_Hz: Number(df.toFixed(4)),
        ENBW_bin: Number(enbw.toFixed(3)),
        噪声底_dBV: Number.isFinite(noiseFloorDb) ? Number(noiseFloorDb.toFixed(2)) : '—',
      },
      series: [
        { name: 'time', columns: ['t (s)', 'x (V)', 'x*w (V)'], rows: timeRows },
        { name: 'spectrum', columns: ['f (Hz)', 'Amp (V)', 'Mag (dBV)', 'Phase (deg)'], rows: specRows },
      ],
    };
  }, [analysis, fftN, fs, signal, windowed, waveKind, winType, dc, noiseOn, noiseRms]);

  const curTone = tones[selectedTone] ?? tones[0];
  const isCoherent = Number.isFinite(analysis.cycles) && Math.abs(analysis.cycles - Math.round(analysis.cycles)) < 0.01;

  return (
    <LabPage id="spectrum" doc={spectrumDoc} actions={<RecordActions experimentId="spectrum" getSnapshot={getSnapshot} />}>
      <div className="lab-layout">
        {/* 左侧控制面板 */}
        <div className="lab-controls">
          <Panel
            title="信号合成器"
            tag={live ? 'LIVE' : undefined}
            actions={
              <Button
                variant={live ? 'primary' : 'default'}
                icon={live ? 'pause' : 'play'}
                onClick={() => setLive((v) => !v)}
                data-testid="spec-live-btn"
              >
                {live ? '暂停' : '实时'}
              </Button>
            }
          >
            <ControlGroup title="波形模式与快捷预设">
              <div style={{ marginBottom: 10 }}>
                <Segmented
                  size="sm"
                  value={waveKind}
                  options={[
                    { value: 'tones', label: '多音' },
                    { value: 'square', label: '方波' },
                    { value: 'triangle', label: '三角' },
                    { value: 'sawtooth', label: '锯齿' },
                  ]}
                  onChange={setWaveKind}
                  testId="spec-wave-kind"
                />
              </div>
              <div className="spec-presets">
                <Button onClick={() => applyPreset('harmonics')}>默认谐波</Button>
                <Button onClick={() => applyPreset('twotone')}>双音分辨</Button>
                <Button onClick={() => applyPreset('weak')}>弱邻信号</Button>
                <Button onClick={() => applyPreset('coherent')} data-testid="spec-coherent-btn">
                  相干采样
                </Button>
                <Button onClick={() => applyPreset('halfbin')} data-testid="spec-halfbin-btn">
                  半 bin 偏移
                </Button>
              </div>
            </ControlGroup>

            {waveKind === 'tones' ? (
              <ControlGroup title="正弦分量（最多 5 路）">
                <div className="spec-tone-list">
                  {tones.map((t, i) => (
                    <div
                      key={i}
                      className={`spec-tone-row ${selectedTone === i ? 'active' : ''} ${!t.enabled ? 'off' : ''}`}
                      onClick={() => setSelectedTone(i)}
                    >
                      <input
                        type="checkbox"
                        className="spec-tone-check"
                        checked={t.enabled}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateTone(i, { enabled: e.target.checked })}
                        aria-label={`启用分量 ${i + 1}`}
                      />
                      <span className="spec-tone-dot" style={{ background: palette.series[i % palette.series.length] }} />
                      <span className="spec-tone-name">T{i + 1}</span>
                      <span className="spec-tone-meta">
                        {fmtAxis(t.freq)} Hz · {t.amp.toFixed(3)} V
                      </span>
                    </div>
                  ))}
                </div>
                <div className="spec-tone-editor">
                  <div className="spec-tone-editor-head">
                    <span>编辑分量 T{selectedTone + 1}</span>
                    <Badge tone={curTone.enabled ? 'ok' : 'mute'}>{curTone.enabled ? '已启用' : '已关闭'}</Badge>
                  </div>
                  <Slider
                    label="频率 f"
                    value={Math.min(curTone.freq, fs / 2 - 1)}
                    min={10}
                    max={Math.max(100, fs / 2 - 10)}
                    step={0.5}
                    unit="Hz"
                    onChange={(v) => updateTone(selectedTone, { freq: v })}
                    testId="spec-tone-freq"
                  />
                  <Slider
                    label="幅值 A"
                    value={curTone.amp}
                    min={0}
                    max={2}
                    step={0.005}
                    unit="V"
                    onChange={(v) => updateTone(selectedTone, { amp: v })}
                    testId="spec-tone-amp"
                  />
                  <Slider
                    label="初相位 φ"
                    value={curTone.phaseDeg}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(v) => updateTone(selectedTone, { phaseDeg: v })}
                  />
                </div>
              </ControlGroup>
            ) : (
              <ControlGroup title={`${WAVE_LABELS[waveKind]}参数`}>
                <Slider
                  label="基波频率 f₀"
                  value={Math.min(waveFreq, fs / 2 - 10)}
                  min={20}
                  max={Math.max(100, Math.floor(fs / 4))}
                  step={1}
                  unit="Hz"
                  onChange={setWaveFreq}
                  testId="spec-wave-freq"
                />
                <Slider label="峰值幅值 A" value={waveAmp} min={0.1} max={2} step={0.05} unit="V" onChange={setWaveAmp} />
                <Slider label="谐波项数 H" value={waveHarmonics} min={1} max={99} step={2} onChange={setWaveHarmonics} />
                <div className="spec-info-strip">
                  <span>理想无限谐波 THD</span>
                  <strong>{(IDEAL_THD[waveKind] * 100).toFixed(2)} %</strong>
                </div>
              </ControlGroup>
            )}

            <ControlGroup title="直流偏置与白噪声">
              <Slider label="直流分量 Vdc" value={dc} min={-1} max={1} step={0.02} unit="V" onChange={setDc} testId="spec-dc" />
              <Toggle label="加入高斯白噪声" checked={noiseOn} onChange={setNoiseOn} testId="spec-noise-toggle" />
              {noiseOn && (
                <Slider
                  label="噪声有效值 σ"
                  value={noiseRms}
                  min={1e-5}
                  max={0.5}
                  log
                  unit="V"
                  format={(v) => fmtNum(v, 3)}
                  onChange={setNoiseRms}
                  testId="spec-noise-rms"
                />
              )}
              {live && (
                <Slider
                  label="相位推进速度"
                  value={liveSpeed}
                  min={0.1}
                  max={5}
                  step={0.1}
                  unit="周期/s"
                  onChange={setLiveSpeed}
                />
              )}
            </ControlGroup>
          </Panel>

          <Panel title="采样与 FFT 设置">
            <Select
              label="采样率 f_s"
              value={String(fs)}
              options={FS_OPTIONS}
              onChange={(v) => setFs(Number(v))}
              testId="spec-fs"
            />
            <Select
              label="FFT 点数 N"
              value={String(fftN)}
              options={N_OPTIONS}
              onChange={(v) => setFftN(Number(v))}
              testId="spec-n"
            />
            <Select
              label="窗函数 w[n]"
              value={winType}
              options={WINDOW_LABELS}
              onChange={setWinType}
              testId="spec-window"
            />
            <Slider
              label="分析谐波次数"
              value={maxHarmonics}
              min={2}
              max={20}
              step={1}
              onChange={setMaxHarmonics}
            />
            <div className="spec-info-strip">
              <span>记录时长 T = N/f_s</span>
              <strong>{fmtSI(fftN / fs, 's', 3)}</strong>
            </div>
          </Panel>
        </div>

        {/* 右侧主显示区 */}
        <div className="lab-main">
          {/* 自动指标读数 */}
          <ReadoutGrid cols={5}>
            <Readout
              label="基频估计 f₁ (IpDFT)"
              value={analysis.fundamental ? fmtNum(analysis.fundamental.freq, 5) : '—'}
              unit="Hz"
              tone="accent"
              sub={
                Number.isFinite(analysis.cycles)
                  ? `${analysis.cycles.toFixed(2)} 周期 ${isCoherent ? '· 相干' : '· 非整周期'}`
                  : undefined
              }
              testId="spec-f1"
            />
            <Readout
              label="总谐波失真 THD"
              value={Number.isFinite(analysis.thd) ? (analysis.thd * 100).toFixed(2) : '—'}
              unit="%"
              tone={analysis.thd > 0.2 ? 'warn' : 'ch1'}
              sub={Number.isFinite(analysis.thdDb) ? `${analysis.thdDb.toFixed(1)} dBc` : undefined}
              testId="spec-thd"
            />
            <Readout
              label="信噪比 SNR"
              value={Number.isFinite(analysis.snr) ? analysis.snr.toFixed(2) : '—'}
              unit="dB"
              tone="ok"
              sub={`噪声底 ${Number.isFinite(analysis.noiseFloorDb) ? analysis.noiseFloorDb.toFixed(1) : '—'} dBV`}
              testId="spec-snr"
            />
            <Readout
              label="SINAD / ENOB"
              value={Number.isFinite(analysis.sinad) ? analysis.sinad.toFixed(2) : '—'}
              unit="dB"
              tone="ch2"
              sub={`ENOB ${Number.isFinite(analysis.enob) ? analysis.enob.toFixed(2) : '—'} bit`}
              testId="spec-enob"
            />
            <Readout
              label="分辨率 Δf / ENBW"
              value={fmtNum(analysis.df, 4)}
              unit="Hz"
              tone="ch4"
              sub={`ENBW ${analysis.enbw.toFixed(2)} · 栅栏 ${Number.isFinite(analysis.scallopNowDb) ? analysis.scallopNowDb.toFixed(2) : '0.00'} dB`}
              testId="spec-df"
            />
          </ReadoutGrid>

          {/* 频谱图主面板 */}
          <Panel
            title="单边幅值频谱"
            subtitle={`${WINDOW_LABELS[winType]} · N=${fftN} · f_s=${fmtAxis(fs)}Hz`}
            actions={
              <div className="row">
                <Segmented
                  size="sm"
                  value={scaleMode}
                  options={[
                    { value: 'db', label: 'dBV' },
                    { value: 'linear', label: '线性 V' },
                  ]}
                  onChange={setScaleMode}
                  testId="spec-scale"
                />
                <Segmented
                  size="sm"
                  value={spanMode}
                  options={[
                    { value: 'full', label: '全频段' },
                    { value: 'quarter', label: 'f_s/4' },
                    { value: 'sixteenth', label: 'f_s/16' },
                    { value: 'fund', label: '基波附近' },
                  ]}
                  onChange={setSpanMode}
                  testId="spec-span"
                />
                <Toggle label="相位谱" checked={showPhase} onChange={setShowPhase} testId="spec-phase-toggle" />
              </div>
            }
          >
            <div className="screen-frame">
              <EChart option={spectrumOption} height={310} data-testid="spec-fft-chart" />
            </div>
            {showPhase && phaseOption && (
              <div className="screen-frame" style={{ marginTop: 10 }}>
                <EChart option={phaseOption} height={150} data-testid="spec-phase-chart" />
              </div>
            )}
          </Panel>

          {/* 时域波形面板 */}
          <Panel
            title="时域波形"
            subtitle={live ? '实时刷新中' : `采样率 ${fmtAxis(fs)} Hz`}
            actions={
              <div className="row">
                <Led on={live} tone="ok" label={live ? '运行' : '静态'} />
                <Toggle label="叠加加窗波形" checked={showWindowedTime} onChange={setShowWindowedTime} />
                <Segmented
                  size="sm"
                  value={timeView}
                  options={[
                    { value: 'cycles', label: '前 4 周期' },
                    { value: 'full', label: '全记录' },
                  ]}
                  onChange={setTimeView}
                />
              </div>
            }
          >
            <div className="screen-frame">
              <EChart option={timeOption} height={210} data-testid="spec-time-chart" />
            </div>
          </Panel>

          {/* 底部双栏：窗函数对比 + 谐波幅值表 */}
          <div className="grid-2 spec-bottom-grid">
            <Panel
              title="窗函数对比"
              subtitle={WINDOW_LABELS[winType]}
              actions={
                <Segmented
                  size="sm"
                  value={winView}
                  options={[
                    { value: 'freq', label: '频域' },
                    { value: 'time', label: '时域' },
                    { value: 'table', label: '参数表' },
                  ]}
                  onChange={setWinView}
                  testId="spec-win-view"
                />
              }
            >
              {winView === 'table' ? (
                <div className="table-wrap spec-table-scroll">
                  <table className="data-table spec-compact-table">
                    <thead>
                      <tr>
                        <th>窗函数</th>
                        <th className="num">ENBW (bin)</th>
                        <th className="num">最高旁瓣</th>
                        <th className="num">扇贝损失</th>
                        <th className="num">-3dB 带宽</th>
                      </tr>
                    </thead>
                    <tbody>
                      {windowCompareData.map((w) => (
                        <tr key={w.type} className={w.type === winType ? 'spec-win-row-active' : ''}>
                          <td>{w.label}</td>
                          <td className="num">{w.metrics.enbw.toFixed(3)}</td>
                          <td className="num">{w.metrics.sidelobeDb.toFixed(1)} dB</td>
                          <td className="num">{w.metrics.scallopDb.toFixed(2)} dB</td>
                          <td className="num">{w.metrics.bw3dB.toFixed(2)} bin</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                winChartOption && <EChart option={winChartOption} height={250} data-testid="spec-win-chart" />
              )}
            </Panel>

            <Panel title="谐波幅值与动态参数" subtitle={`前 ${maxHarmonics} 次`}>
              <div className="table-wrap spec-table-scroll">
                <table className="data-table spec-compact-table" data-testid="spec-harmonics-table">
                  <thead>
                    <tr>
                      <th>次数</th>
                      <th className="num">频率 (Hz)</th>
                      <th className="num">幅值 (V)</th>
                      <th className="num">相对 (dBc)</th>
                      <th className="num">谱线</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.harmonics.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="muted">
                          未检测到显著基波分量
                        </td>
                      </tr>
                    ) : (
                      analysis.harmonics.map((h) => (
                        <tr key={h.order}>
                          <td className="mono">{h.order === 1 ? 'H1 基波' : `H${h.order}`}</td>
                          <td className="num">{fmtNum(h.freq, 5)}</td>
                          <td className="num">{fmtNum(h.amp, 3)}</td>
                          <td className="num">{h.order === 1 ? '0.00' : h.dbc.toFixed(1)}</td>
                          <td className="num">{h.bin}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="spec-mini-stats">
                <div className="spec-mini-stat">
                  <span>直流 DC</span>
                  <strong>{fmtSI(analysis.dc, 'V', 3)}</strong>
                </div>
                <div className="spec-mini-stat">
                  <span>噪声谱密度</span>
                  <strong>{fmtSI(analysis.noiseDensity, 'V/√Hz', 3)}</strong>
                </div>
                <div className="spec-mini-stat">
                  <span>ENBW (Hz)</span>
                  <strong>{fmtNum(analysis.enbwHz, 4)} Hz</strong>
                </div>
                <div className="spec-mini-stat">
                  <span>基波幅值 (修正)</span>
                  <strong>{analysis.fundamental ? `${fmtNum(analysis.fundamental.amp, 4)} V` : '—'}</strong>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </LabPage>
  );
}
