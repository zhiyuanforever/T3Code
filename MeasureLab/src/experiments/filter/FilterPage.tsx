import { useCallback, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtNum, line } from '@/components/chart';
import { Badge, Button, ControlGroup, Panel, Readout, ReadoutGrid, Segmented, Select, Slider, Toggle, toast } from '@/components/ui';
import { useParams } from '@/hooks';
import { useTheme } from '@/theme';
import type { DataSeries, RecordSnapshot } from '@/lib/data/store';
import {
  designFilter,
  filterFreqz,
  filterGroupDelay,
  filterImpulseStep,
  measureFilter,
  metricsGrid,
  noisePowerGain,
  theoreticalSnr,
  type DemoSignal,
  type DesignSpec,
  type Family,
  type FirMethod,
} from '@/lib/filters/design';
import { BAND_LABELS, type BandType } from '@/lib/filters/fir';
import { IIR_LABELS, type IirType } from '@/lib/filters/iir';
import { freqGrid, unwrapPhase } from '@/lib/filters/response';
import { FIR_WINDOW_INFO, FIR_WINDOW_LABELS, kaiserAttenuation, type FirWindow } from '@/lib/filters/windows';
import { filterDoc } from './doc';
import { ZPlane } from './ZPlane';
import { RealtimeDemo, type DemoStats } from './RealtimeDemo';
import './filter.css';

interface FilterParams extends DesignSpec {
  /** 评估过渡带宽 Δf (Hz) */
  df: number;
}

const DEFAULT_PARAMS: FilterParams = {
  family: 'iir',
  firMethod: 'window',
  window: 'hamming',
  beta: 5.0,
  firOrder: 64,
  maLen: 16,
  iirType: 'butter',
  iirOrder: 6,
  rp: 1.0,
  band: 'lowpass',
  fs: 1000,
  f1: 25,
  f2: 120,
  df: 15,
};

const DEFAULT_SIGNAL: DemoSignal = {
  sigFreq: 10,
  sigAmp: 1.0,
  humOn: true,
  humFreq: 50,
  humAmp: 0.8,
  hfOn: true,
  hfFreq: 180,
  hfAmp: 0.5,
  noiseOn: true,
  noiseStd: 0.25,
};

const FS_OPTIONS = [
  { value: '1000', label: '1000 Hz' },
  { value: '2000', label: '2000 Hz' },
  { value: '4000', label: '4000 Hz' },
  { value: '8000', label: '8000 Hz' },
];

const BAND_OPTIONS: { value: BandType; label: string }[] = [
  { value: 'lowpass', label: '低通' },
  { value: 'highpass', label: '高通' },
  { value: 'bandpass', label: '带通' },
  { value: 'bandstop', label: '带阻' },
];

export default function FilterPage() {
  const { palette: p } = useTheme();
  const [params, setParam, setParams, resetParams] = useParams<FilterParams>(DEFAULT_PARAMS);
  const [sig, setSig, setSigAll] = useParams<DemoSignal>(DEFAULT_SIGNAL);

  // 图表与演示控制状态
  const [magScale, setMagScale] = useState<'db' | 'linear'>('db');
  const [freqScale, setFreqScale] = useState<'linear' | 'log'>('linear');
  const [phaseMode, setPhaseMode] = useState<'unwrap' | 'wrap'>('unwrap');
  const [coeffView, setCoeffView] = useState<'sos' | 'tf'>('sos');
  const [running, setRunning] = useState(true);
  const [win, setWin] = useState(0.5);
  const [speed, setSpeed] = useState(0.5);

  const rtExportRef = useRef<(() => { series: DataSeries; stats: DemoStats }) | null>(null);

  const nyq = params.fs / 2;
  const isDualBand = params.band === 'bandpass' || params.band === 'bandstop';
  const isMovAvg = params.family === 'fir' && params.firMethod === 'movavg';

  // 安全更新采样率，同时把截止频率与信号频率钳位到奈奎斯特频率以内
  const handleFsChange = (newFsStr: string) => {
    const newFs = Number(newFsStr);
    const newNyq = newFs / 2;
    setParams((prev) => {
      const f1 = Math.min(prev.f1, newNyq - 4);
      const f2 = Math.max(f1 + 2, Math.min(prev.f2, newNyq - 2));
      const df = Math.min(prev.df, Math.max(2, newNyq / 2));
      return { ...prev, fs: newFs, f1, f2, df };
    });
    setSigAll((prev) => ({
      ...prev,
      sigFreq: Math.min(prev.sigFreq, newNyq - 2),
      hfFreq: Math.min(prev.hfFreq, newNyq - 2),
    }));
  };

  // 安全更新 f1 / f2，保证带通/带阻下 f1 < f2
  const handleF1Change = (v: number) => {
    setParams((prev) => {
      const maxF1 = isDualBand ? Math.max(2, nyq - 4) : nyq - 1;
      const f1 = Math.min(Math.max(1, v), maxF1);
      const f2 = isDualBand && prev.f2 <= f1 + 1 ? Math.min(nyq - 1, f1 + Math.max(2, Math.round(nyq * 0.05))) : prev.f2;
      return { ...prev, f1, f2 };
    });
  };

  const handleF2Change = (v: number) => {
    setParams((prev) => {
      const f2 = Math.min(nyq - 1, Math.max(prev.f1 + 1, v));
      return { ...prev, f2 };
    });
  };

  // 快捷预设
  const applyPreset = (kind: 'butter-lp' | 'notch-50' | 'kaiser-lp' | 'cheby-bp') => {
    if (kind === 'butter-lp') {
      resetParams();
      setSigAll(DEFAULT_SIGNAL);
    } else if (kind === 'notch-50') {
      setParams({ ...DEFAULT_PARAMS, family: 'iir', iirType: 'butter', iirOrder: 4, band: 'bandstop', fs: 1000, f1: 45, f2: 55, df: 10 });
      setSigAll({ ...DEFAULT_SIGNAL, sigFreq: 15, humOn: true, humFreq: 50, humAmp: 1.0, hfOn: false, noiseOn: false });
    } else if (kind === 'kaiser-lp') {
      setParams({ ...DEFAULT_PARAMS, family: 'fir', firMethod: 'window', window: 'kaiser', beta: 6.0, firOrder: 64, band: 'lowpass', fs: 1000, f1: 25, df: 20 });
      setSigAll(DEFAULT_SIGNAL);
    } else if (kind === 'cheby-bp') {
      setParams({ ...DEFAULT_PARAMS, family: 'iir', iirType: 'cheby1', iirOrder: 4, rp: 1.0, band: 'bandpass', fs: 1000, f1: 30, f2: 80, df: 15 });
      setSigAll({ ...DEFAULT_SIGNAL, sigFreq: 50, humOn: false, hfOn: true, hfFreq: 180, hfAmp: 0.9, noiseOn: true, noiseStd: 0.25 });
    }
  };

  // 1. 滤波器设计
  const designed = useMemo(() => designFilter(params), [params]);

  // 2. 频响、展开相位、群延迟与设计指标（高密度 4097 点网格用于指标测量，1025 点用于绘图）
  const analysis = useMemo(() => {
    const fMetrics = metricsGrid(params.fs);
    const respMetrics = filterFreqz(designed, fMetrics);
    const metrics = measureFilter(respMetrics, designed, params.df);

    const fPlot = freqGrid(params.fs, 1025);
    const resp = filterFreqz(designed, fPlot);
    const phaseUnwrapped = unwrapPhase(resp.phase);
    const gd = filterGroupDelay(designed, fPlot);
    const imp = filterImpulseStep(designed);
    const ng = noisePowerGain(designed);
    return { metrics, resp, phaseUnwrapped, gd, imp, noiseGain: ng };
  }, [designed, params.fs, params.df]);

  const theorySnr = useMemo(() => theoreticalSnr(designed, sig, analysis.noiseGain), [designed, sig, analysis.noiseGain]);

  // 3. 幅频响应 ECharts 配置
  const magOpt = useMemo(() => {
    const { resp, metrics } = analysis;
    const isLog = freqScale === 'log';
    const fMin = isLog ? Math.max(0.5, params.fs / 1000) : 0;
    const data: number[][] = [];
    for (let i = 0; i < resp.f.length; i++) {
      const f = resp.f[i];
      if (isLog && f < fMin) continue;
      const y = magScale === 'db' ? Math.max(-120, resp.db[i]) : resp.mag[i];
      data.push([f, y]);
    }

    const passColor = p.mode === 'dark' ? 'rgba(52, 211, 153, 0.08)' : 'rgba(5, 150, 105, 0.08)';
    const stopColor = p.mode === 'dark' ? 'rgba(248, 113, 113, 0.07)' : 'rgba(220, 38, 38, 0.06)';
    const areas: unknown[][] = [];
    for (const b of metrics.bands.pass) {
      const lo = isLog ? Math.max(fMin, b.lo) : b.lo;
      if (b.hi > lo) areas.push([{ xAxis: lo, itemStyle: { color: passColor } }, { xAxis: b.hi }]);
    }
    for (const b of metrics.bands.stop) {
      const lo = isLog ? Math.max(fMin, b.lo) : b.lo;
      if (b.hi > lo) areas.push([{ xAxis: lo, itemStyle: { color: stopColor } }, { xAxis: b.hi }]);
    }

    const markLines: Record<string, unknown>[] = [
      {
        yAxis: magScale === 'db' ? -3.0103 : Math.SQRT1_2,
        lineStyle: { color: p.warn, type: 'dashed', width: 1 },
        label: { formatter: magScale === 'db' ? '−3 dB' : '0.707', color: p.warn, fontSize: 10, position: 'insideEndTop' },
      },
    ];
    for (const fc of metrics.cutoffs) {
      if (!isLog || fc >= fMin) {
        markLines.push({
          xAxis: fc,
          lineStyle: { color: p.accent, type: 'dotted', width: 1.2 },
          label: { formatter: `${fmtNum(fc, 3)} Hz`, color: p.accent, fontSize: 10 },
        });
      }
    }

    return {
      ...baseOption(p, { grid: { left: 60, right: 18, top: 26, bottom: 38 } }),
      xAxis: axis(p, {
        name: '频率 f (Hz)',
        type: isLog ? 'log' : 'value',
        min: fMin,
        max: nyq,
        nameGap: 24,
      }),
      yAxis: axis(p, {
        name: magScale === 'db' ? '幅度 |H(f)| (dB)' : '幅度 |H(f)|',
        min: magScale === 'db' ? -100 : 0,
        max: magScale === 'db' ? 10 : (v: { max: number }) => Math.max(1.2, Math.ceil(v.max * 10) / 10),
        interval: magScale === 'db' ? 20 : undefined,
        nameGap: 42,
      }),
      series: [
        line(magScale === 'db' ? '|H(f)| (dB)' : '|H(f)|', data, p.series[1], {
          lineStyle: { width: 2, color: p.series[1] },
          markArea: { silent: true, data: areas },
          markLine: { silent: true, symbol: 'none', data: markLines },
        }),
      ],
    };
  }, [analysis, magScale, freqScale, params.fs, nyq, p]);

  // 4. 相频响应 ECharts 配置
  const phaseOpt = useMemo(() => {
    const { resp, phaseUnwrapped } = analysis;
    const isLog = freqScale === 'log';
    const fMin = isLog ? Math.max(0.5, params.fs / 1000) : 0;
    const src = phaseMode === 'unwrap' ? phaseUnwrapped : resp.phase;
    const data: number[][] = [];
    const rad2deg = 180 / Math.PI;
    for (let i = 0; i < resp.f.length; i++) {
      const f = resp.f[i];
      if (isLog && f < fMin) continue;
      data.push([f, src[i] * rad2deg]);
    }
    return {
      ...baseOption(p, { grid: { left: 64, right: 16, top: 16, bottom: 38 } }),
      xAxis: axis(p, {
        name: '频率 f (Hz)',
        type: isLog ? 'log' : 'value',
        min: fMin,
        max: nyq,
        nameGap: 24,
      }),
      yAxis: axis(p, {
        name: phaseMode === 'unwrap' ? '展开相位 (°)' : '主值相位 (°)',
        min: phaseMode === 'wrap' ? -180 : undefined,
        max: phaseMode === 'wrap' ? 180 : undefined,
        interval: phaseMode === 'wrap' ? 90 : undefined,
        nameGap: 46,
      }),
      series: [line('相位 (°)', data, p.series[0], { lineStyle: { width: 1.7, color: p.series[0] } })],
    };
  }, [analysis, freqScale, phaseMode, params.fs, nyq, p]);

  // 5. 群延迟 ECharts 配置
  const gdOpt = useMemo(() => {
    const { resp, gd } = analysis;
    const isLog = freqScale === 'log';
    const fMin = isLog ? Math.max(0.5, params.fs / 1000) : 0;
    const clip = Math.max(80, designed.order * 6);
    const data: (number | null)[][] = [];
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < resp.f.length; i++) {
      const f = resp.f[i];
      if (isLog && f < fMin) continue;
      const g = gd[i];
      if (!Number.isFinite(g) || Math.abs(g) > clip) {
        data.push([f, null]);
      } else {
        data.push([f, g]);
        if (g < yMin) yMin = g;
        if (g > yMax) yMax = g;
      }
    }
    if (!Number.isFinite(yMin)) {
      yMin = 0;
      yMax = 10;
    }
    // 线性相位 FIR 群延迟为常数 N/2，避免 y 轴过度放大显示浮点微噪
    const span = yMax - yMin;
    const pad = span < 1 ? Math.max(2, Math.abs(yMax) * 0.25) : span * 0.12;
    const rawMin = yMin >= 0 ? Math.max(0, yMin - pad) : yMin - pad;
    const rawMax = yMax + pad;
    const axMin = span >= 5 ? Math.floor(rawMin) : Math.floor(rawMin * 10) / 10;
    const axMax = span >= 5 ? Math.ceil(rawMax / 5) * 5 : Math.ceil(rawMax * 10) / 10;

    return {
      ...baseOption(p, { grid: { left: 62, right: 16, top: 16, bottom: 38 } }),
      xAxis: axis(p, {
        name: '频率 f (Hz)',
        type: isLog ? 'log' : 'value',
        min: fMin,
        max: nyq,
        nameGap: 24,
      }),
      yAxis: axis(p, {
        name: '群延迟 τg (采样点)',
        min: axMin,
        max: axMax,
        nameGap: 44,
      }),
      series: [
        line('群延迟', data as number[][], p.series[3], {
          lineStyle: { width: 1.7, color: p.series[3] },
          connectNulls: false,
        }),
      ],
    };
  }, [analysis, freqScale, params.fs, nyq, designed.order, p]);

  // 6. 冲激响应与阶跃响应 ECharts 配置（上下双图，避免量纲冲突）
  const impOpt = useMemo(() => {
    const { h } = analysis.imp;
    const data: number[][] = [];
    for (let n = 0; n < h.length; n++) data.push([n, h[n]]);
    return {
      ...baseOption(p, { grid: { left: 62, right: 14, top: 12, bottom: 26 } }),
      xAxis: axis(p, { min: 0, max: Math.max(1, h.length - 1), nameGap: 18 }),
      yAxis: axis(p, { name: 'h[n]', nameGap: 44 }),
      series: [
        {
          name: '冲激响应 h[n]',
          type: 'bar',
          data,
          barWidth: h.length > 120 ? 1.5 : 3,
          itemStyle: { color: p.series[1] },
          emphasis: { disabled: true },
        },
      ],
    };
  }, [analysis.imp, p]);

  const stepOpt = useMemo(() => {
    const { s } = analysis.imp;
    const data: number[][] = [];
    for (let n = 0; n < s.length; n++) data.push([n, s[n]]);
    return {
      ...baseOption(p, { grid: { left: 62, right: 14, top: 12, bottom: 34 } }),
      xAxis: axis(p, { name: '采样点 n', min: 0, max: Math.max(1, s.length - 1), nameGap: 22 }),
      yAxis: axis(p, { name: 's[n]', nameGap: 44 }),
      series: [
        line('阶跃响应 s[n]', data, p.series[0], {
          lineStyle: { width: 1.8, color: p.series[0] },
          step: s.length <= 80 ? 'end' : false,
        }),
      ],
    };
  }, [analysis.imp, p]);

  // 复制系数到剪贴板
  const copyCoeffs = () => {
    const payload =
      designed.sos && coeffView === 'sos'
        ? JSON.stringify({ type: 'SOS', fs: params.fs, sections: designed.sos }, null, 2)
        : JSON.stringify({ type: designed.family.toUpperCase(), fs: params.fs, b: designed.b, a: designed.a }, null, 2);
    navigator.clipboard?.writeText(payload).then(
      () => toast('已复制滤波器系数到剪贴板'),
      () => toast('复制失败，请手动选中表格内容', 'warn')
    );
  };

  // 实验记录与 CSV 导出快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const { metrics, resp, phaseUnwrapped, gd, imp } = analysis;
    const rt = rtExportRef.current?.();
    const fcText = metrics.cutoffs.length ? metrics.cutoffs.map((c) => `${fmtNum(c, 4)} Hz`).join(' / ') : '—';
    const methodLabel =
      params.family === 'fir'
        ? params.firMethod === 'movavg'
          ? `滑动平均 M=${params.maLen}`
          : `窗函数法 (${FIR_WINDOW_LABELS[params.window]}${params.window === 'kaiser' ? ` β=${params.beta}` : ''})`
        : `${IIR_LABELS[params.iirType]} (SOS 双线性变换)`;

    const freqRows: number[][] = [];
    const rad2deg = 180 / Math.PI;
    for (let i = 0; i < resp.f.length; i++) {
      freqRows.push([resp.f[i], resp.mag[i], resp.db[i], phaseUnwrapped[i] * rad2deg, Number.isFinite(gd[i]) ? gd[i] : NaN]);
    }

    const coeffSeries: DataSeries =
      designed.sos
        ? {
            name: 'SOS系数',
            columns: ['节号', 'b0', 'b1', 'b2', 'a0', 'a1', 'a2'],
            rows: designed.sos.map((s, idx) => [idx + 1, s[0], s[1], s[2], s[3], s[4], s[5]]),
          }
        : {
            name: 'FIR系数',
            columns: ['n', 'h[n]'],
            rows: designed.b.map((v, idx) => [idx, v]),
          };

    const impRows: number[][] = [];
    for (let n = 0; n < imp.h.length; n++) impRows.push([n, imp.h[n], imp.s[n]]);

    const series: DataSeries[] = [
      { name: '频率响应', columns: ['f (Hz)', '|H(f)|', '|H(f)| (dB)', '展开相位 (deg)', '群延迟 (samples)'], rows: freqRows },
      coeffSeries,
      { name: '冲激与阶跃响应', columns: ['n', 'h[n]', 's[n]'], rows: impRows },
    ];
    if (rt?.series) series.push(rt.series);

    return {
      params: {
        滤波器类别: params.family.toUpperCase(),
        设计方法: methodLabel,
        带型: BAND_LABELS[designed.band],
        '采样率 fs (Hz)': params.fs,
        'f1 (Hz)': isMovAvg ? '—' : params.f1,
        'f2 (Hz)': isDualBand && !isMovAvg ? params.f2 : '—',
        '评估过渡带 Δf (Hz)': params.df,
      },
      metrics: {
        '−3 dB 截止频率': fcText,
        '通带纹波 (dB)': Number.isFinite(metrics.passRipple) ? Number(metrics.passRipple.toFixed(3)) : '—',
        '阻带最小衰减 (dB)': Number.isFinite(metrics.stopAtten) ? Number(metrics.stopAtten.toFixed(2)) : '—',
        系统阶数: designed.order,
        系数个数: designed.nCoeffs,
        稳定性: designed.stable ? `稳定 (max|p|=${designed.maxPoleRadius.toFixed(4)})` : '不稳定',
        '实测输入 SNR (dB)': rt && Number.isFinite(rt.stats.snrIn) ? Number(rt.stats.snrIn.toFixed(2)) : '—',
        '实测输出 SNR (dB)': rt && Number.isFinite(rt.stats.snrOut) ? Number(rt.stats.snrOut.toFixed(2)) : '—',
      },
      series,
    };
  }, [analysis, designed, params, isMovAvg, isDualBand]);

  // 指标格式化
  const { metrics } = analysis;
  const fcDisplay = metrics.cutoffs.length
    ? metrics.cutoffs.slice(0, 2).map((c) => fmtNum(c, 4)).join(' / ')
    : '—';
  const rippleDisplay = Number.isFinite(metrics.passRipple) ? metrics.passRipple.toFixed(2) : '—';
  const attenDisplay = Number.isFinite(metrics.stopAtten) ? metrics.stopAtten.toFixed(1) : '—';

  const winInfoText =
    params.family === 'fir' && params.firMethod === 'window'
      ? params.window === 'kaiser'
        ? `理论阻带 ≈ ${kaiserAttenuation(params.beta).toFixed(1)} dB`
        : `经典阻带 ≈ ${FIR_WINDOW_INFO[params.window].atten} dB · 旁瓣 ${FIR_WINDOW_INFO[params.window].sidelobe} dB`
      : null;

  return (
    <LabPage
      id="filter"
      doc={filterDoc}
      actions={<RecordActions experimentId="filter" getSnapshot={getSnapshot} />}
    >
      <div className="lab-layout">
        {/* 左侧控制栏 */}
        <div className="lab-controls">
          <Panel
            title="滤波器设计参数"
            actions={
              <Button variant="ghost" onClick={resetParams} data-testid="filter-reset">
                复位
              </Button>
            }
          >
            <div className="flt-presets">
              <button type="button" className="flt-preset-btn" onClick={() => applyPreset('butter-lp')}>
                6阶巴特沃斯低通
              </button>
              <button type="button" className="flt-preset-btn" onClick={() => applyPreset('notch-50')}>
                50Hz 工频陷波
              </button>
              <button type="button" className="flt-preset-btn" onClick={() => applyPreset('kaiser-lp')}>
                FIR 凯泽低通
              </button>
              <button type="button" className="flt-preset-btn" onClick={() => applyPreset('cheby-bp')}>
                切比雪夫带通
              </button>
            </div>

            <div className="flt-seg-full">
              <Segmented<Family>
                value={params.family}
                onChange={(v) => setParam('family', v)}
                testId="filter-family"
                options={[
                  { value: 'iir', label: 'IIR 递归滤波' },
                  { value: 'fir', label: 'FIR 有限冲激' },
                ]}
              />
            </div>

            {params.family === 'iir' ? (
              <ControlGroup title="IIR 模拟原型与双线性变换">
                <div className="flt-seg-full">
                  <Segmented<IirType>
                    size="sm"
                    value={params.iirType}
                    onChange={(v) => setParam('iirType', v)}
                    testId="iir-type"
                    options={[
                      { value: 'butter', label: '巴特沃斯' },
                      { value: 'cheby1', label: '切比雪夫 I 型' },
                    ]}
                  />
                </div>
                <Slider
                  label="原型阶数 n"
                  value={params.iirOrder}
                  min={1}
                  max={10}
                  step={1}
                  onChange={(v) => setParam('iirOrder', v)}
                  testId="iir-order"
                />
                {params.iirType === 'cheby1' && (
                  <Slider
                    label="通带纹波 Rp"
                    value={params.rp}
                    min={0.1}
                    max={3}
                    step={0.1}
                    unit="dB"
                    onChange={(v) => setParam('rp', v)}
                    testId="iir-rp"
                  />
                )}
              </ControlGroup>
            ) : (
              <ControlGroup title="FIR 设计方法">
                <div className="flt-seg-full">
                  <Segmented<FirMethod>
                    size="sm"
                    value={params.firMethod}
                    onChange={(v) => setParam('firMethod', v)}
                    testId="fir-method"
                    options={[
                      { value: 'window', label: '窗函数法' },
                      { value: 'movavg', label: '滑动平均' },
                    ]}
                  />
                </div>
                {params.firMethod === 'window' ? (
                  <>
                    <Select<FirWindow>
                      label="窗函数"
                      value={params.window}
                      options={FIR_WINDOW_LABELS}
                      onChange={(v) => setParam('window', v)}
                      testId="fir-window"
                    />
                    {winInfoText && <div className="flt-hint-row">{winInfoText}</div>}
                    {params.window === 'kaiser' && (
                      <Slider
                        label="凯泽参数 β"
                        value={params.beta}
                        min={0}
                        max={14}
                        step={0.1}
                        onChange={(v) => setParam('beta', v)}
                        testId="kaiser-beta"
                      />
                    )}
                    <Slider
                      label="FIR 阶数 N"
                      value={params.firOrder}
                      min={2}
                      max={128}
                      step={1}
                      onChange={(v) => setParam('firOrder', v)}
                      testId="fir-order"
                    />
                  </>
                ) : (
                  <>
                    <Slider
                      label="平均点数 M"
                      value={params.maLen}
                      min={2}
                      max={64}
                      step={1}
                      unit="点"
                      onChange={(v) => setParam('maLen', v)}
                      testId="ma-len"
                    />
                    <div className="flt-hint-row">
                      <span>第一零点 f₀ = fs/M</span>
                      <span>{(params.fs / params.maLen).toFixed(1)} Hz</span>
                    </div>
                  </>
                )}
              </ControlGroup>
            )}

            <ControlGroup title="频率规格">
              {!isMovAvg && (
                <div className="flt-seg-full">
                  <Segmented<BandType>
                    size="sm"
                    value={params.band}
                    onChange={(v) => setParam('band', v)}
                    testId="filter-band"
                    options={BAND_OPTIONS}
                  />
                </div>
              )}
              <Select
                label="采样率 fs"
                value={String(params.fs)}
                options={FS_OPTIONS}
                onChange={handleFsChange}
                testId="filter-fs"
              />
              {!isMovAvg && (
                <Slider
                  label={isDualBand ? '下边界频率 f₁' : '截止频率 fc'}
                  value={params.f1}
                  min={1}
                  max={Math.max(2, nyq - (isDualBand ? 4 : 1))}
                  step={1}
                  unit="Hz"
                  onChange={handleF1Change}
                  testId="filter-f1"
                />
              )}
              {!isMovAvg && isDualBand && (
                <Slider
                  label="上边界频率 f₂"
                  value={params.f2}
                  min={Math.min(nyq - 1, params.f1 + 1)}
                  max={nyq - 1}
                  step={1}
                  unit="Hz"
                  onChange={handleF2Change}
                  testId="filter-f2"
                />
              )}
              <Slider
                label="评估过渡带 Δf"
                value={params.df}
                min={1}
                max={Math.round(nyq / 2)}
                step={1}
                unit="Hz"
                hint="用于划分通带与阻带区间以测量通带纹波与阻带衰减"
                onChange={(v) => setParam('df', v)}
                testId="filter-df"
              />
            </ControlGroup>

            {designed.notes.map((n, i) => (
              <div key={i} className="flt-note">
                {n}
              </div>
            ))}
          </Panel>

          <Panel title="实时演示信号源" subtitle="x = s + v">
            <ControlGroup title="有用信号 s(t)">
              <Slider
                label="信号频率 f₀"
                value={sig.sigFreq}
                min={1}
                max={Math.max(2, nyq - 2)}
                step={0.5}
                unit="Hz"
                onChange={(v) => setSig('sigFreq', v)}
                testId="sig-freq"
              />
              <Slider
                label="信号幅值 A₀"
                value={sig.sigAmp}
                min={0.1}
                max={3}
                step={0.1}
                unit="V"
                onChange={(v) => setSig('sigAmp', v)}
                testId="sig-amp"
              />
            </ControlGroup>

            <ControlGroup title="干扰与噪声 v(t)">
              <div className="flt-sig-row">
                <Toggle label="工频干扰" checked={sig.humOn} onChange={(v) => setSig('humOn', v)} testId="hum-on" />
                <Segmented<'50' | '60'>
                  size="sm"
                  value={sig.humFreq === 60 ? '60' : '50'}
                  onChange={(v) => setSig('humFreq', Number(v))}
                  options={[
                    { value: '50', label: '50Hz' },
                    { value: '60', label: '60Hz' },
                  ]}
                />
              </div>
              {sig.humOn && (
                <Slider
                  label="工频幅值"
                  value={sig.humAmp}
                  min={0}
                  max={2}
                  step={0.05}
                  unit="V"
                  onChange={(v) => setSig('humAmp', v)}
                  testId="hum-amp"
                />
              )}

              <div className="flt-sig-row">
                <Toggle label="高频干扰" checked={sig.hfOn} onChange={(v) => setSig('hfOn', v)} testId="hf-on" />
              </div>
              {sig.hfOn && (
                <>
                  <Slider
                    label="高频频率 fh"
                    value={sig.hfFreq}
                    min={10}
                    max={Math.max(20, nyq - 2)}
                    step={5}
                    unit="Hz"
                    onChange={(v) => setSig('hfFreq', v)}
                    testId="hf-freq"
                  />
                  <Slider
                    label="高频幅值 Ah"
                    value={sig.hfAmp}
                    min={0}
                    max={2}
                    step={0.05}
                    unit="V"
                    onChange={(v) => setSig('hfAmp', v)}
                    testId="hf-amp"
                  />
                </>
              )}

              <div className="flt-sig-row">
                <Toggle label="高斯白噪声" checked={sig.noiseOn} onChange={(v) => setSig('noiseOn', v)} testId="noise-on" />
              </div>
              {sig.noiseOn && (
                <Slider
                  label="噪声标准差 σ"
                  value={sig.noiseStd}
                  min={0}
                  max={1}
                  step={0.05}
                  unit="V"
                  onChange={(v) => setSig('noiseStd', v)}
                  testId="noise-std"
                />
              )}
            </ControlGroup>

            <ControlGroup title="演示显示控制">
              <Slider label="时间窗" value={win} min={0.1} max={2} step={0.1} unit="s" onChange={setWin} testId="rt-win" />
              <Slider label="播放速度" value={speed} min={0.1} max={1} step={0.1} unit="×" onChange={setSpeed} testId="rt-speed" />
            </ControlGroup>
          </Panel>
        </div>

        {/* 右侧主显示区 */}
        <div className="lab-main">
          {/* 设计指标数显条 */}
          <div className="flt-metrics-bar">
            <ReadoutGrid cols={6}>
              <Readout label="−3 dB 截止（实测）" value={fcDisplay} unit="Hz" tone="ch2" testId="metric-fc" />
              <Readout label="通带纹波" value={rippleDisplay} unit="dB" tone="ch1" testId="metric-ripple" />
              <Readout label="阻带最小衰减" value={attenDisplay} unit="dB" tone="ch3" testId="metric-atten" />
              <Readout
                label="系统阶数"
                value={designed.order}
                tone="accent"
                testId="metric-order"
                sub={designed.sos ? `${designed.sos.length} 节 SOS 级联` : '严格线性相位'}
              />
              <Readout label="系数个数" value={designed.nCoeffs} tone="accent" testId="metric-ncoeffs" sub={designed.family === 'fir' ? 'b[0..N]' : 'b + a'} />
              <Readout
                label="稳定状态"
                value={designed.stable ? '稳定' : '不稳定'}
                tone={designed.stable ? 'ok' : 'danger'}
                testId="metric-stable"
                sub={`max|p| = ${designed.maxPoleRadius.toFixed(4)}`}
              />
            </ReadoutGrid>
          </div>

          {/* 频率响应面板：幅频 + 相频 + 群延迟 */}
          <Panel
            title="频率响应特性"
            subtitle={`fs = ${params.fs} Hz · Nyquist = ${nyq} Hz`}
            actions={
              <>
                <Segmented<'db' | 'linear'>
                  size="sm"
                  value={magScale}
                  onChange={setMagScale}
                  testId="mag-scale"
                  options={[
                    { value: 'db', label: 'dB' },
                    { value: 'linear', label: '线性' },
                  ]}
                />
                <Segmented<'linear' | 'log'>
                  size="sm"
                  value={freqScale}
                  onChange={setFreqScale}
                  testId="freq-scale"
                  options={[
                    { value: 'linear', label: '线性 f' },
                    { value: 'log', label: '对数 f' },
                  ]}
                />
                <Segmented<'unwrap' | 'wrap'>
                  size="sm"
                  value={phaseMode}
                  onChange={setPhaseMode}
                  testId="phase-mode"
                  options={[
                    { value: 'unwrap', label: '展开相位' },
                    { value: 'wrap', label: '主值相位' },
                  ]}
                />
              </>
            }
          >
            <div className="stack">
              <div className="screen-frame flt-screen">
                <EChart option={magOpt} height={240} data-testid="chart-mag" />
              </div>
              <div className="grid-2 flt-two-col">
                <div className="screen-frame flt-screen">
                  <EChart option={phaseOpt} height={200} data-testid="chart-phase" />
                </div>
                <div className="screen-frame flt-screen">
                  <EChart option={gdOpt} height={200} data-testid="chart-gd" />
                </div>
              </div>
            </div>
          </Panel>

          {/* 零极点图 + 冲激/阶跃响应 */}
          <div className="grid-2 flt-two-col">
            <Panel
              title="零极点分布（z 平面）"
              actions={
                <Badge tone={designed.stable ? 'ok' : 'danger'}>
                  {designed.stable ? `稳定 · max|p|=${designed.maxPoleRadius.toFixed(4)}` : `不稳定 · max|p|=${designed.maxPoleRadius.toFixed(4)}`}
                </Badge>
              }
            >
              <ZPlane zeros={designed.zeros} poles={designed.poles} />
              <div className="flt-zplane-foot">
                <div className="flt-zplane-legend">
                  <span>
                    <i className="flt-mark-zero" /> 零点 ({designed.zeros.length})
                  </span>
                  <span>
                    <i className="flt-mark-pole">×</i> 极点 ({designed.poles.length})
                  </span>
                </div>
                <span>稳定判据：全部极点 |p| &lt; 1</span>
              </div>
            </Panel>

            <Panel title="冲激响应与阶跃响应" subtitle={`长度 ${analysis.imp.h.length} 点`}>
              <div className="flt-subhead">
                <strong>冲激响应 h[n]</strong>
                <span className="mono">Σh²[n] = {analysis.noiseGain.toFixed(4)}</span>
              </div>
              <div className="screen-frame flt-screen">
                <EChart option={impOpt} height={148} data-testid="chart-imp" />
              </div>
              <div className="flt-subhead" style={{ marginTop: 10 }}>
                <strong>阶跃响应 s[n]</strong>
                <span className="mono">终值 s[end] = {analysis.imp.s[analysis.imp.s.length - 1]?.toFixed(4) ?? '—'}</span>
              </div>
              <div className="screen-frame flt-screen">
                <EChart option={stepOpt} height={152} data-testid="chart-step" />
              </div>
            </Panel>
          </div>

          {/* 实时滤波演示 */}
          <Panel
            title="实时滤波演示"
            subtitle="有用信号 + 工频/高频/白噪声 · 滤波前后时域与频谱对比"
            tag={running ? 'LIVE' : 'PAUSED'}
            actions={
              <Button variant={running ? 'default' : 'primary'} icon={running ? 'pause' : 'play'} onClick={() => setRunning((r) => !r)} data-testid="rt-toggle">
                {running ? '暂停' : '继续'}
              </Button>
            }
          >
            <div className="flt-rt-wrap">
              <RealtimeDemo
                d={designed}
                sig={sig}
                running={running}
                speed={speed}
                win={win}
                theory={theorySnr}
                exportRef={rtExportRef}
              />
            </div>
          </Panel>

          {/* 系数表 */}
          <Panel
            title="滤波器系数表"
            subtitle={designed.sos ? `二阶节级联 (${designed.sos.length} 节) / 直接型` : `FIR 系数 h[n]（共 ${designed.b.length} 点）`}
            actions={
              <>
                {designed.sos && (
                  <Segmented<'sos' | 'tf'>
                    size="sm"
                    value={coeffView}
                    onChange={setCoeffView}
                    testId="coeff-view"
                    options={[
                      { value: 'sos', label: '二阶节 (SOS)' },
                      { value: 'tf', label: '直接型 (b, a)' },
                    ]}
                  />
                )}
                <Button variant="ghost" onClick={copyCoeffs} data-testid="copy-coeffs">
                  复制 JSON
                </Button>
              </>
            }
          >
            <div className="flt-coeff-wrap" data-testid="coeff-table">
              {designed.sos && coeffView === 'sos' ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>节号</th>
                      <th className="num">b₀</th>
                      <th className="num">b₁</th>
                      <th className="num">b₂</th>
                      <th className="num">a₀</th>
                      <th className="num">a₁</th>
                      <th className="num">a₂</th>
                    </tr>
                  </thead>
                  <tbody>
                    {designed.sos.map((s, i) => (
                      <tr key={i}>
                        <td className="mono">SOS #{i + 1}</td>
                        {s.map((v, j) => (
                          <td key={j} className="num">
                            {v.toExponential(6)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : designed.family === 'iir' ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>阶次 k</th>
                      <th className="num">分子 b[k]</th>
                      <th className="num">分母 a[k]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {designed.b.map((bk, k) => (
                      <tr key={k}>
                        <td className="mono">{k}</td>
                        <td className="num">{bk.toExponential(6)}</td>
                        <td className="num">{(designed.a[k] ?? 0).toExponential(6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>n</th>
                      <th className="num">h[n]</th>
                      <th>对称项 N−n</th>
                      <th className="num">h[N−n]</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.ceil(designed.b.length / 2) }, (_, n) => {
                      const sym = designed.b.length - 1 - n;
                      return (
                        <tr key={n}>
                          <td className="mono">{n}</td>
                          <td className="num">{designed.b[n].toExponential(6)}</td>
                          <td className="mono">{sym}</td>
                          <td className="num">{designed.b[sym].toExponential(6)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </LabPage>
  );
}
