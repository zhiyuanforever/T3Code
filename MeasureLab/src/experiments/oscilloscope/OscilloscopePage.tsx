import { useCallback, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtSI, line, zip } from '@/components/chart';
import { Button, ControlGroup, Led, Panel, Readout, Segmented, Select, Slider, Toggle, toast } from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import { amplitudeSpectrum, findPeak, WINDOW_LABELS, type WindowType } from '@/lib/dsp/fft';
import { WAVE_LABELS, type WaveType } from '@/lib/dsp/signals';
import {
  awgBlock,
  awgMean,
  awgTheoryRms,
  awgTheoryVpp,
  defaultAwgChannel,
  type AwgChannel,
  type ModType,
} from '@/lib/instruments/awg';
import {
  DsoEngine,
  frontEnd,
  mathCombine,
  sampleInterval,
  type Coupling,
  type DsoConfig,
  type MathOp,
  type TrigMode,
  type TrigSlope,
  type TrigStatus,
  type WaveRecord,
} from '@/lib/instruments/dso';
import { measure, type Measurements } from '@/lib/instruments/measure';
import { approxRatio, lissajousPhase } from '@/lib/instruments/lissajous';
import { autoset } from '@/lib/instruments/autoset';
import { stepValue, TIMEBASES, VOLTS_PER_DIV } from '@/lib/instruments/scale';
import type { RecordSnapshot } from '@/lib/data/store';
import {
  ScopeCanvas,
  type CursorMode,
  type CursorState,
  type MathConfig,
  type ViewMode,
} from './ScopeCanvas';
import { OSCILLOSCOPE_DOC } from './oscilloscopeDoc';
import './oscilloscope.css';

const CH_NAMES = ['CH1', 'CH2', 'CH3', 'CH4'] as const;
const CH_TONES = ['ch1', 'ch2', 'ch3', 'ch4'] as const;

const BW_OPTIONS = [
  { value: '0', label: '全带宽' },
  { value: '20000', label: '20 kHz' },
  { value: '5000', label: '5 kHz' },
  { value: '1000', label: '1 kHz' },
];

const MATH_OP_LABELS: Record<MathOp, string> = {
  add: 'CH1 + CH2',
  sub: 'CH1 − CH2',
  mul: 'CH1 × CH2',
};

const TRIG_STATUS_TEXT: Record<TrigStatus, { label: string; tone: 'ok' | 'accent' | 'warn' | 'danger' }> = {
  trigd: { label: "已触发 TRIG'D", tone: 'ok' },
  auto: { label: '自动 AUTO', tone: 'accent' },
  wait: { label: '等待 WAIT', tone: 'warn' },
  stop: { label: '已停止 STOP', tone: 'danger' },
};

function initialAwg(): AwgChannel[] {
  return [
    defaultAwgChannel({ enabled: true, type: 'sine', freq: 1000, amp: 2.0, offset: 0, phase: 0 }),
    defaultAwgChannel({ enabled: true, type: 'sine', freq: 1000, amp: 1.5, offset: 0, phase: 45 }),
    defaultAwgChannel({ enabled: false, type: 'square', freq: 2000, amp: 1.0, offset: 0, duty: 0.5 }),
    defaultAwgChannel({ enabled: false, type: 'triangle', freq: 500, amp: 1.2, offset: 0 }),
  ];
}

function initialDso(): DsoConfig {
  return {
    tdiv: 2e-4, // 200 µs/div -> 整屏 2 ms = 2 个 1 kHz 周期
    hpos: 0,
    ch: [
      { on: true, vdiv: 1, pos: 0.5, coupling: 'DC', invert: false, bwLimit: 0 },
      { on: true, vdiv: 1, pos: -0.5, coupling: 'DC', invert: false, bwLimit: 0 },
      { on: false, vdiv: 1, pos: -2, coupling: 'DC', invert: false, bwLimit: 0 },
      { on: false, vdiv: 1, pos: -3, coupling: 'DC', invert: false, bwLimit: 0 },
    ],
    trig: {
      source: 0,
      slope: 'rise',
      level: 0,
      mode: 'auto',
      hyst: 0.1,
      holdoff: 0,
    },
  };
}

interface PresetDef {
  id: string;
  label: string;
  awg: AwgChannel[];
  dso: DsoConfig;
  viewMode?: ViewMode;
  mathOn?: boolean;
  mathOp?: MathOp;
}

const PRESETS: PresetDef[] = [
  {
    id: 'dual-phase',
    label: '双通道正弦（45° 相移）',
    awg: initialAwg(),
    dso: initialDso(),
    viewMode: 'yt',
    mathOn: false,
  },
  {
    id: 'am-mod',
    label: 'AM 调幅信号 + 载波',
    awg: [
      defaultAwgChannel({ enabled: true, type: 'sine', freq: 5000, amp: 1.5, mod: 'am', amDepth: 0.7, amFreq: 400 }),
      defaultAwgChannel({ enabled: true, type: 'sine', freq: 400, amp: 1.0, phase: 90 }),
      defaultAwgChannel({ enabled: false }),
      defaultAwgChannel({ enabled: false }),
    ],
    dso: {
      ...initialDso(),
      tdiv: 5e-4,
      ch: [
        { on: true, vdiv: 1, pos: 1, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: true, vdiv: 1, pos: -2, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
      ],
      trig: { source: 1, slope: 'rise', level: 0, mode: 'auto', hyst: 0.1, holdoff: 0 },
    },
    viewMode: 'yt',
    mathOn: false,
  },
  {
    id: 'fm-mod',
    label: 'FM 调频信号',
    awg: [
      defaultAwgChannel({ enabled: true, type: 'sine', freq: 2000, amp: 2.0, mod: 'fm', fmDev: 800, fmFreq: 200 }),
      defaultAwgChannel({ enabled: false }),
      defaultAwgChannel({ enabled: false }),
      defaultAwgChannel({ enabled: false }),
    ],
    dso: {
      ...initialDso(),
      tdiv: 5e-4,
      ch: [
        { on: true, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
      ],
      trig: { source: 0, slope: 'rise', level: 0, mode: 'auto', hyst: 0.1, holdoff: 0 },
    },
    viewMode: 'yt',
    mathOn: false,
  },
  {
    id: 'square-bw',
    label: '方波带宽限制与上升时间',
    awg: [
      defaultAwgChannel({ enabled: true, type: 'square', freq: 1000, amp: 2.0, duty: 0.35 }),
      defaultAwgChannel({ enabled: true, type: 'square', freq: 1000, amp: 2.0, duty: 0.35 }),
      defaultAwgChannel({ enabled: false }),
      defaultAwgChannel({ enabled: false }),
    ],
    dso: {
      ...initialDso(),
      tdiv: 2e-4,
      ch: [
        { on: true, vdiv: 2, pos: 1.5, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: true, vdiv: 2, pos: -1.5, coupling: 'DC', invert: false, bwLimit: 5000 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
      ],
      trig: { source: 0, slope: 'rise', level: 0, mode: 'auto', hyst: 0.1, holdoff: 0 },
    },
    viewMode: 'yt',
    mathOn: false,
  },
  {
    id: 'lissajous-32',
    label: '李萨如图形（3:2 花纹）',
    awg: [
      defaultAwgChannel({ enabled: true, type: 'sine', freq: 1000, amp: 2.0, phase: 0 }),
      defaultAwgChannel({ enabled: true, type: 'sine', freq: 1500, amp: 2.0, phase: 30 }),
      defaultAwgChannel({ enabled: false }),
      defaultAwgChannel({ enabled: false }),
    ],
    dso: {
      ...initialDso(),
      tdiv: 2e-4,
      ch: [
        { on: true, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: true, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
        { on: false, vdiv: 1, pos: 0, coupling: 'DC', invert: false, bwLimit: 0 },
      ],
      trig: { source: 0, slope: 'rise', level: 0, mode: 'auto', hyst: 0.1, holdoff: 0 },
    },
    viewMode: 'xy',
    mathOn: false,
  },
];

type CtrlTab = 'awg' | 'dso' | 'trig';

export default function OscilloscopePage() {
  const { palette } = useTheme();

  // 核心配置状态
  const [awg, setAwg] = useState<AwgChannel[]>(initialAwg);
  const [dso, setDso] = useState<DsoConfig>(initialDso);
  const [running, setRunning] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('yt');
  const [xySource, setXySource] = useState<[number, number]>([0, 1]);
  const [cursorMode, setCursorMode] = useState<CursorMode>('off');
  const [cursors, setCursors] = useState<CursorState>({ x1: -2, x2: 2, y1: 1.5, y2: -1.5 });
  const [persistence, setPersistence] = useState(true);

  // 控制面板状态
  const [ctrlTab, setCtrlTab] = useState<CtrlTab>('awg');
  const [awgSel, setAwgSel] = useState(0);
  const [dsoSel, setDsoSel] = useState(0);
  const [measSrc, setMeasSrc] = useState<number>(0); // 0..3 = CH1..4, 4 = MATH
  const [mathCfg, setMathCfg] = useState<MathConfig>({ on: false, op: 'add', vdiv: 2, pos: 0 });
  const [fftSrc, setFftSrc] = useState<number>(0); // 0..3 = CH1..4, 4 = MATH
  const [fftWin, setFftWin] = useState<WindowType>('hann');
  const [fftScale, setFftScale] = useState<'db' | 'lin'>('db');
  const [presetId, setPresetId] = useState('dual-phase');

  // 仿真与采集引擎（ref 保存高频状态，约 25 Hz 刷新 React 视图）
  const awgRef = useRef(awg);
  awgRef.current = awg;
  const dsoRef = useRef(dso);
  dsoRef.current = dso;

  const simTimeRef = useRef(0);
  const lastUiRef = useRef(0);
  const latestRecRef = useRef<WaveRecord | null>(null);
  const trailsRef = useRef<WaveRecord[]>([]);

  const engineRef = useRef<DsoEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new DsoEngine(
      4,
      (ch, t0, dt, n, out, offset) => awgBlock(awgRef.current[ch], t0, dt, n, out, offset),
      (ch) => awgMean(awgRef.current[ch]),
    );
    // 初始化时先推进一小段仿真时间，保证首帧就有真实波形
    const initRes = engineRef.current.step(0.015, dsoRef.current);
    if (initRes.records.length) latestRecRef.current = initRes.records[initRes.records.length - 1];
    simTimeRef.current = 0.015;
  }

  const [record, setRecord] = useState<WaveRecord | null>(() => latestRecRef.current);
  const [trigStatus, setTrigStatus] = useState<TrigStatus>('trigd');
  const [frameTick, setFrameTick] = useState(0);

  useAnimationFrame((dt, now) => {
    const engine = engineRef.current!;
    simTimeRef.current += dt;
    const res = engine.step(simTimeRef.current, dsoRef.current);
    if (res.records.length) {
      for (const r of res.records) {
        if (latestRecRef.current) {
          trailsRef.current.push(latestRecRef.current);
          if (trailsRef.current.length > 5) trailsRef.current.shift();
        }
        latestRecRef.current = r;
      }
    } else if (res.live) {
      latestRecRef.current = res.live;
    }
    if (res.stopped) {
      setRunning(false);
    }
    // 节流到 ~25 Hz 更新界面与图表
    if (now - lastUiRef.current >= 40 || res.stopped) {
      lastUiRef.current = now;
      setRecord(latestRecRef.current);
      setTrigStatus(res.status);
      setFrameTick((t) => (t + 1) & 0x7fffffff);
    }
  }, running);

  // 更新辅助函数
  const updateAwg = useCallback((idx: number, patch: Partial<AwgChannel>) => {
    setAwg((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  }, []);

  const updateDsoCh = useCallback((idx: number, patch: Partial<DsoConfig['ch'][number]>) => {
    setDso((prev) => ({
      ...prev,
      ch: prev.ch.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  }, []);

  const updateTrig = useCallback((patch: Partial<DsoConfig['trig']>) => {
    setDso((prev) => ({ ...prev, trig: { ...prev.trig, ...patch } }));
  }, []);

  // RUN / STOP / SINGLE / AUTOSET
  const handleRunStop = () => {
    if (running) {
      setRunning(false);
      setTrigStatus('stop');
    } else {
      trailsRef.current = [];
      engineRef.current?.arm(simTimeRef.current);
      if (dso.trig.mode === 'single') updateTrig({ mode: 'auto' });
      setRunning(true);
    }
  };

  const handleSingle = () => {
    trailsRef.current = [];
    updateTrig({ mode: 'single' });
    engineRef.current?.arm(simTimeRef.current);
    setRunning(true);
    setTrigStatus('wait');
  };

  const handleAutoset = () => {
    const curAwg = awgRef.current;
    const curDso = dsoRef.current;
    const samplers = curAwg.map((ch, idx) => (t0: number, dt: number, n: number, out: Float64Array) => {
      const raw = new Float64Array(n);
      awgBlock(ch, t0, dt, n, raw, 0);
      const st = { ac: awgMean(ch), bw: 0, bwInit: false };
      // 探测时不削波，使用大 vdiv 保留耦合与反相效果
      const probeCh = { ...curDso.ch[idx], vdiv: 100, pos: 0, bwLimit: 0 };
      frontEnd(raw, n, out, 0, st, probeCh, dt, Math.random, 0);
    });
    const res = autoset(samplers, simTimeRef.current, curDso.trig.source);
    trailsRef.current = [];
    setDso((prev) => ({
      ...prev,
      tdiv: res.tdiv,
      hpos: 0,
      ch: prev.ch.map((c, i) => ({
        ...c,
        on: res.channels[i].on,
        vdiv: res.channels[i].vdiv,
        pos: res.channels[i].pos,
      })),
      trig: {
        ...prev.trig,
        source: res.trigSource,
        slope: 'rise',
        level: Number(res.trigLevel.toPrecision(3)),
        mode: 'auto',
      },
    }));
    engineRef.current?.arm(simTimeRef.current);
    setRunning(true);
    toast(`AUTOSET 完成：${fmtSI(res.tdiv, 's/div', 3)}，触发源 CH${res.trigSource + 1}`);
  };

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    setPresetId(id);
    trailsRef.current = [];
    setAwg(p.awg.map((c) => ({ ...c })));
    setDso({
      ...p.dso,
      ch: p.dso.ch.map((c) => ({ ...c })),
      trig: { ...p.dso.trig },
    });
    if (p.viewMode) setViewMode(p.viewMode);
    if (p.mathOn !== undefined) setMathCfg((m) => ({ ...m, on: p.mathOn!, op: p.mathOp ?? m.op }));
    engineRef.current?.arm(simTimeRef.current);
    setRunning(true);
    toast(`已加载预设：${p.label}`);
  };

  // 获取某通道（含 MATH）的数据数组
  const getChannelSeries = useCallback(
    (src: number, rec: WaveRecord | null): Float64Array | null => {
      if (!rec) return null;
      if (src < 4) return rec.data[src] ?? null;
      if (rec.data.length >= 2) return mathCombine(mathCfg.op, rec.data[0], rec.data[1]);
      return null;
    },
    [mathCfg.op],
  );

  // 自动测量
  const meas: Measurements | null = useMemo(() => {
    const y = getChannelSeries(measSrc, record);
    if (!y || !record) return null;
    return measure(y, record.dt);
  }, [record, measSrc, getChannelSeries]);

  // XY 李萨如分析
  const xyPhase = useMemo(() => {
    if (viewMode !== 'xy' || !record) return null;
    const x = record.data[xySource[0]];
    const y = record.data[xySource[1]];
    if (!x || !y) return null;
    return lissajousPhase(x, y);
  }, [viewMode, record, xySource]);

  const xyFreqRatio = useMemo(() => {
    if (viewMode !== 'xy') return null;
    const fx = awg[xySource[0]].freq;
    const fy = awg[xySource[1]].freq;
    if (!(fx > 0) || !(fy > 0)) return null;
    return approxRatio(fy / fx, 10);
  }, [viewMode, awg, xySource]);

  // 光标数值计算
  const cursorMetrics = useMemo(() => {
    const t1 = (cursors.x1 + dso.hpos) * dso.tdiv;
    const t2 = (cursors.x2 + dso.hpos) * dso.tdiv;
    const dt = t2 - t1;
    const invDt = Math.abs(dt) > 1e-12 ? 1 / Math.abs(dt) : NaN;
    const refCh = measSrc < 4 ? dso.ch[measSrc] : { vdiv: mathCfg.vdiv, pos: mathCfg.pos };
    const v1 = (cursors.y1 - refCh.pos) * refCh.vdiv;
    const v2 = (cursors.y2 - refCh.pos) * refCh.vdiv;
    return { t1, t2, dt, invDt, v1, v2, dv: v2 - v1 };
  }, [cursors, dso.hpos, dso.tdiv, dso.ch, measSrc, mathCfg.vdiv, mathCfg.pos]);

  // FFT 频谱计算
  const fftData = useMemo(() => {
    const y = getChannelSeries(fftSrc, record);
    if (!y || !record || y.length < 16) return null;
    const fs = 1 / record.dt;
    const spec = amplitudeSpectrum(y, fs, fftWin, 1024);
    const peak = findPeak(spec, true);
    // 限制显示频率范围到有效区（聚焦基频与前 8~10 次谐波，保证频谱舒展清晰）
    const targetMax = peak.freq > 0 ? Math.ceil((peak.freq * 10) / spec.df) : 32;
    const maxBin = Math.min(spec.freq.length - 1, Math.max(24, targetMax));
    const fSlice = spec.freq.subarray(0, maxBin + 1);
    const ySlice = (fftScale === 'db' ? spec.db : spec.amp).subarray(0, maxBin + 1);
    return { spec, peak, fSlice, ySlice };
  }, [record, fftSrc, fftWin, fftScale, getChannelSeries]);

  const fftOption = useMemo(() => {
    const opt = baseOption(palette, { grid: { left: 58, right: 18, top: 16, bottom: 36 } });
    const color = fftSrc < 4 ? palette.series[fftSrc] : palette.series[4];
    return {
      ...opt,
      xAxis: axis(palette, {
        name: '频率',
        nameGap: 22,
        formatter: (v) => (v === 0 ? '0' : fmtSI(v, 'Hz', 3)),
      }),
      yAxis: axis(palette, {
        name: fftScale === 'db' ? '幅值 (dBV)' : '幅值 (V)',
        min: fftScale === 'db' ? -100 : 0,
        max: fftScale === 'db' ? 20 : undefined,
      }),
      series: fftData
        ? [
            line(fftSrc < 4 ? CH_NAMES[fftSrc] : 'MATH', zip(fftData.fSlice, fftData.ySlice), color, {
              areaStyle: { color, opacity: 0.14 },
              lineStyle: { width: 1.6, color },
            }),
          ]
        : [],
    };
  }, [palette, fftData, fftSrc, fftScale]);

  // 实验记录快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const rec = latestRecRef.current;
    const fs = 1 / sampleInterval(dso.tdiv);
    const params: Record<string, string | number> = {
      '时基 (s/div)': dso.tdiv,
      '采样率 (Sa/s)': Math.round(fs),
      '触发源': CH_NAMES[dso.trig.source],
      '触发沿': dso.trig.slope === 'rise' ? '上升沿' : '下降沿',
      '触发电平 (V)': dso.trig.level,
      '触发模式': dso.trig.mode,
      '显示模式': viewMode.toUpperCase(),
    };
    awg.forEach((c, i) => {
      if (c.enabled) {
        params[`CH${i + 1} 波形`] = `${WAVE_LABELS[c.type]} ${fmtSI(c.freq, 'Hz', 3)} ${c.amp}V`;
      }
    });

    const metrics: Record<string, string | number> = {};
    if (meas) {
      metrics['测量通道'] = measSrc < 4 ? CH_NAMES[measSrc] : 'MATH';
      metrics['Vpp (V)'] = Number(meas.vpp.toPrecision(4));
      metrics['Vrms (V)'] = Number(meas.vrms.toPrecision(4));
      metrics['Vavg (V)'] = Number(meas.vavg.toPrecision(4));
      if (Number.isFinite(meas.freq)) metrics['频率 (Hz)'] = Number(meas.freq.toPrecision(5));
      if (Number.isFinite(meas.duty)) metrics['占空比 (%)'] = Number((meas.duty * 100).toFixed(2));
      if (Number.isFinite(meas.rise)) metrics['上升时间 (s)'] = Number(meas.rise.toPrecision(4));
    }
    if (viewMode === 'xy' && xyPhase?.valid) {
      metrics['李萨如相位差 (°)'] = Number(xyPhase.phaseDeg.toFixed(2));
    }

    const series: RecordSnapshot['series'] = [];
    if (rec) {
      const cols = ['t (s)'];
      const activeChs: number[] = [];
      for (let c = 0; c < 4; c++) {
        if (dso.ch[c].on) {
          cols.push(`${CH_NAMES[c]} (V)`);
          activeChs.push(c);
        }
      }
      const mathArr = mathCfg.on ? mathCombine(mathCfg.op, rec.data[0], rec.data[1]) : null;
      if (mathArr) cols.push('MATH (V)');
      const rows: number[][] = [];
      for (let i = 0; i < rec.n; i++) {
        const row = [Number((rec.t0 + i * rec.dt).toPrecision(6))];
        for (const c of activeChs) row.push(Number(rec.data[c][i].toPrecision(5)));
        if (mathArr) row.push(Number(mathArr[i].toPrecision(5)));
        rows.push(row);
      }
      series.push({ name: 'waveform', columns: cols, rows });
    }
    if (fftData) {
      const rows: number[][] = [];
      for (let i = 0; i < fftData.fSlice.length; i++) {
        rows.push([
          Number(fftData.fSlice[i].toPrecision(5)),
          Number(fftData.spec.amp[i].toPrecision(5)),
          Number(fftData.spec.db[i].toPrecision(4)),
        ]);
      }
      series.push({ name: 'fft', columns: ['f (Hz)', 'Amp (V)', 'Mag (dBV)'], rows });
    }
    return { params, metrics, series };
  }, [awg, dso, viewMode, meas, measSrc, xyPhase, mathCfg, fftData]);

  const curAwg = awg[awgSel];
  const curDsoCh = dso.ch[dsoSel];
  const fs = 1 / sampleInterval(dso.tdiv);
  const statusInfo = TRIG_STATUS_TEXT[trigStatus];

  return (
    <LabPage
      id="oscilloscope"
      doc={OSCILLOSCOPE_DOC}
      actions={<RecordActions experimentId="oscilloscope" getSnapshot={getSnapshot} />}
    >
      {/* 顶部仪器快捷栏 */}
      <div className="osc-toolbar">
        <Button
          variant={running ? 'primary' : 'default'}
          icon={running ? 'pause' : 'play'}
          onClick={handleRunStop}
          data-testid="btn-run-stop"
        >
          {running ? 'RUN' : 'STOP'}
        </Button>
        <Button variant="default" icon="target" onClick={handleSingle} data-testid="btn-single">
          单次
        </Button>
        <Button variant="default" icon="bolt" onClick={handleAutoset} data-testid="btn-autoset">
          AUTOSET
        </Button>

        <span className="osc-toolbar-sep" />

        <Segmented<ViewMode>
          size="sm"
          value={viewMode}
          onChange={setViewMode}
          testId="view-mode"
          options={[
            { value: 'yt', label: 'YT' },
            { value: 'xy', label: 'XY 李萨如' },
          ]}
        />

        <Segmented<CursorMode>
          size="sm"
          value={cursorMode}
          onChange={setCursorMode}
          testId="cursor-mode"
          options={[
            { value: 'off', label: '光标关' },
            { value: 'time', label: '时间' },
            { value: 'volt', label: '电压' },
            { value: 'both', label: '十字' },
          ]}
        />

        <Toggle label="余辉" checked={persistence} onChange={setPersistence} testId="toggle-persistence" />

        <div className="osc-toolbar-right">
          <select
            className="osc-preset-select"
            aria-label="实验预设"
            value={presetId}
            onChange={(e) => applyPreset(e.target.value)}
            data-testid="preset-select"
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                预设：{p.label}
              </option>
            ))}
          </select>

          <Led on={trigStatus !== 'stop'} tone={statusInfo.tone} label={<span className="mono">{statusInfo.label}</span>} />
        </div>
      </div>

      {/* 主工作区：左侧屏幕+测量+FFT，右侧控制面板 */}
      <div className="osc-workspace">
        <div className="osc-left">
          {/* 示波器屏幕面板 */}
          <Panel
            title="四通道数字存储示波器（DSO）"
            subtitle={viewMode === 'yt' ? '10×8 格 · 8 位 ADC · 亚采样边沿触发' : `XY 李萨如 · X=${CH_NAMES[xySource[0]]} / Y=${CH_NAMES[xySource[1]]}`}
            tag={running ? 'LIVE' : 'HOLD'}
            pad={false}
          >
            <div className="osc-screen-wrap">
              <div className="osc-hud-top">
                <span className="osc-hud-item">
                  时基 <strong>{fmtSI(dso.tdiv, 's/div', 3)}</strong>
                </span>
                <span className="osc-hud-item">
                  采样率 <strong>{fmtSI(fs, 'Sa/s', 3)}</strong>
                </span>
                <span className="osc-hud-item">
                  延迟 <strong>{fmtSI(dso.hpos * dso.tdiv, 's', 3)}</strong>
                </span>
                <span className="spacer" />
                <span className="osc-hud-item">
                  触发{' '}
                  <strong style={{ color: palette.series[dso.trig.source] }}>
                    {CH_NAMES[dso.trig.source]} {dso.trig.slope === 'rise' ? '↗' : '↘'} {fmtSI(dso.trig.level, 'V', 3)}
                  </strong>
                </span>
              </div>

              <ScopeCanvas
                record={record}
                trails={trailsRef.current}
                cfg={dso}
                mathCfg={mathCfg}
                viewMode={viewMode}
                xySource={xySource}
                xyPhase={xyPhase}
                cursorMode={cursorMode}
                cursors={cursors}
                onCursorsChange={setCursors}
                onTrigLevelChange={(lvl) => updateTrig({ level: lvl })}
                persistence={persistence}
                frameTick={frameTick}
              />

              <div className="osc-hud-bot">
                {dso.ch.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`osc-ch-chip ${ch.on ? 'on' : 'off'} ${dsoSel === idx ? 'selected' : ''}`}
                    onClick={() => {
                      setDsoSel(idx);
                      setMeasSrc(idx);
                    }}
                    onDoubleClick={() => updateDsoCh(idx, { on: !ch.on })}
                    title="单击选中，双击开关通道"
                  >
                    <span className="osc-ch-dot" style={{ background: palette.series[idx] }} />
                    <span>{CH_NAMES[idx]}</span>
                    <span>{fmtSI(ch.vdiv, 'V', 3)}</span>
                    <span>{ch.coupling}</span>
                    {ch.bwLimit > 0 && <span>BW</span>}
                    {ch.invert && <span>INV</span>}
                  </button>
                ))}
                <button
                  type="button"
                  className={`osc-ch-chip ${mathCfg.on ? 'on' : 'off'}`}
                  onClick={() => setMathCfg((m) => ({ ...m, on: !m.on }))}
                  data-testid="chip-math"
                >
                  <span className="osc-ch-dot" style={{ background: palette.series[4] }} />
                  <span>MATH</span>
                  <span>{MATH_OP_LABELS[mathCfg.op]}</span>
                </button>
              </div>
            </div>
          </Panel>

          {/* 自动测量、光标与李萨如读数面板 */}
          <Panel
            title="自动测量与光标读数"
            actions={
              <Segmented<string>
                size="sm"
                value={String(measSrc)}
                onChange={(v) => setMeasSrc(Number(v))}
                testId="meas-source"
                options={[
                  { value: '0', label: 'CH1' },
                  { value: '1', label: 'CH2' },
                  { value: '2', label: 'CH3' },
                  { value: '3', label: 'CH4' },
                  { value: '4', label: 'MATH' },
                ]}
              />
            }
          >
            <div className="osc-meas-grid">
              <Readout
                label="峰峰值 Vpp"
                value={meas ? fmtSI(meas.vpp, 'V', 4) : '—'}
                tone={measSrc < 4 ? CH_TONES[measSrc] : 'accent'}
                testId="meas-vpp"
              />
              <Readout label="最大值 Vmax" value={meas ? fmtSI(meas.vmax, 'V', 4) : '—'} testId="meas-vmax" />
              <Readout label="最小值 Vmin" value={meas ? fmtSI(meas.vmin, 'V', 4) : '—'} testId="meas-vmin" />
              <Readout label="平均值 Vavg" value={meas ? fmtSI(meas.vavg, 'V', 4) : '—'} testId="meas-vavg" />
              <Readout
                label="有效值 Vrms"
                value={meas ? fmtSI(meas.vrms, 'V', 4) : '—'}
                tone={measSrc < 4 ? CH_TONES[measSrc] : 'accent'}
                testId="meas-vrms"
              />
              <Readout label="频率 f" value={meas && Number.isFinite(meas.freq) ? fmtSI(meas.freq, 'Hz', 4) : '—'} tone="ok" testId="meas-freq" />
              <Readout label="周期 T" value={meas && Number.isFinite(meas.period) ? fmtSI(meas.period, 's', 4) : '—'} testId="meas-period" />
              <Readout
                label="正占空比"
                value={meas && Number.isFinite(meas.duty) ? `${(meas.duty * 100).toFixed(1)}%` : '—'}
                testId="meas-duty"
              />
              <Readout
                label="上升时间 tr"
                value={meas && Number.isFinite(meas.rise) ? `${meas.riseLimited ? '<' : ''}${fmtSI(meas.rise, 's', 3)}` : '—'}
                testId="meas-rise"
              />
              <Readout
                label="下降时间 tf"
                value={meas && Number.isFinite(meas.fall) ? `${meas.fallLimited ? '<' : ''}${fmtSI(meas.fall, 's', 3)}` : '—'}
                testId="meas-fall"
              />
            </div>

            {cursorMode !== 'off' && (
              <div className="osc-subbar" data-testid="cursor-readout">
                <span className="osc-subbar-title">光标测量（可直接拖动屏幕上虚线）</span>
                {(cursorMode === 'time' || cursorMode === 'both') && viewMode === 'yt' && (
                  <>
                    <span className="osc-subbar-kv">
                      X1 <strong>{fmtSI(cursorMetrics.t1, 's', 3)}</strong>
                    </span>
                    <span className="osc-subbar-kv">
                      X2 <strong>{fmtSI(cursorMetrics.t2, 's', 3)}</strong>
                    </span>
                    <span className="osc-subbar-kv">
                      Δt <strong>{fmtSI(cursorMetrics.dt, 's', 4)}</strong>
                    </span>
                    <span className="osc-subbar-kv">
                      1/Δt <strong>{Number.isFinite(cursorMetrics.invDt) ? fmtSI(cursorMetrics.invDt, 'Hz', 4) : '—'}</strong>
                    </span>
                  </>
                )}
                {(cursorMode === 'volt' || cursorMode === 'both') && (
                  <>
                    <span className="osc-subbar-kv">
                      Y1 <strong>{fmtSI(cursorMetrics.v1, 'V', 3)}</strong>
                    </span>
                    <span className="osc-subbar-kv">
                      Y2 <strong>{fmtSI(cursorMetrics.v2, 'V', 3)}</strong>
                    </span>
                    <span className="osc-subbar-kv">
                      ΔV <strong>{fmtSI(cursorMetrics.dv, 'V', 4)}</strong>
                    </span>
                  </>
                )}
              </div>
            )}

            {viewMode === 'xy' && (
              <div className="osc-subbar" data-testid="xy-readout">
                <span className="osc-subbar-title">李萨如分析（sin φ = y0 / ymax）</span>
                <span className="osc-subbar-kv">
                  相位差 φ <strong>{xyPhase?.valid ? `${xyPhase.phaseDeg.toFixed(1)}°` : '—'}</strong>
                </span>
                <span className="osc-subbar-kv">
                  sin φ <strong>{xyPhase?.valid ? xyPhase.sinPhi.toFixed(3) : '—'}</strong>
                </span>
                <span className="osc-subbar-kv">
                  y0 / ymax{' '}
                  <strong>
                    {xyPhase?.valid ? `${fmtSI(xyPhase.y0, 'V', 3)} / ${fmtSI(xyPhase.ymax, 'V', 3)}` : '—'}
                  </strong>
                </span>
                <span className="osc-subbar-kv">
                  频率比 fy:fx{' '}
                  <strong>{xyFreqRatio && Number.isFinite(xyFreqRatio.p) ? `${xyFreqRatio.p}:${xyFreqRatio.q}` : '—'}</strong>
                </span>
              </div>
            )}
          </Panel>

          {/* FFT 实时频谱视图 */}
          <Panel
            title="FFT 实时频谱分析"
            subtitle={
              fftData ? (
                <span className="osc-fft-peak">
                  主峰 <strong>{fmtSI(fftData.peak.freq, 'Hz', 4)}</strong> /{' '}
                  <strong>{fmtSI(fftData.peak.amp, 'V', 3)}</strong> (Δf={fmtSI(fftData.spec.df, 'Hz', 3)})
                </span>
              ) : undefined
            }
            actions={
              <div className="row">
                <Segmented<string>
                  size="sm"
                  value={String(fftSrc)}
                  onChange={(v) => setFftSrc(Number(v))}
                  testId="fft-source"
                  options={[
                    { value: '0', label: 'CH1' },
                    { value: '1', label: 'CH2' },
                    { value: '2', label: 'CH3' },
                    { value: '3', label: 'CH4' },
                    { value: '4', label: 'MATH' },
                  ]}
                />
                <Segmented<'db' | 'lin'>
                  size="sm"
                  value={fftScale}
                  onChange={setFftScale}
                  testId="fft-scale"
                  options={[
                    { value: 'db', label: 'dBV' },
                    { value: 'lin', label: '线性 V' },
                  ]}
                />
              </div>
            }
          >
            <div className="osc-fft-bar">
              <label className="osc-fft-win">
                <span>窗函数</span>
                <select
                  value={fftWin}
                  onChange={(e) => setFftWin(e.target.value as WindowType)}
                  data-testid="fft-window"
                >
                  {(Object.entries(WINDOW_LABELS) as [WindowType, string][]).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <span className="small dim">N = 1024 点基 2 FFT · 相干增益修正单边谱</span>
            </div>
            <EChart option={fftOption} height={225} data-testid="fft-chart" />
          </Panel>
        </div>

        {/* 右侧控制栏 */}
        <div className="osc-right">
          {/* 快捷旋钮卡（始终可见） */}
          <Panel title="快捷调节">
            <div className="stack">
              <div className="osc-stepper">
                <span className="osc-stepper-label">水平时基</span>
                <button
                  type="button"
                  className="osc-step-btn"
                  aria-label="减小时基"
                  onClick={() => setDso((p) => ({ ...p, tdiv: stepValue(TIMEBASES, p.tdiv, -1) }))}
                  data-testid="tdiv-dec"
                >
                  −
                </button>
                <span className="osc-stepper-val" data-testid="tdiv-val">
                  {fmtSI(dso.tdiv, 's/div', 3)}
                </span>
                <button
                  type="button"
                  className="osc-step-btn"
                  aria-label="增大时基"
                  onClick={() => setDso((p) => ({ ...p, tdiv: stepValue(TIMEBASES, p.tdiv, 1) }))}
                  data-testid="tdiv-inc"
                >
                  +
                </button>
              </div>

              <Slider
                label={`触发电平 (${CH_NAMES[dso.trig.source]})`}
                value={dso.trig.level}
                min={-10}
                max={10}
                step={0.05}
                unit="V"
                onChange={(v) => updateTrig({ level: v })}
                testId="quick-trig-level"
              />

              <div className="osc-quick-ch-row">
                {dso.ch.map((ch, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`osc-quick-ch-btn ${ch.on ? 'on' : ''}`}
                    style={ch.on ? { borderColor: palette.series[idx] } : undefined}
                    onClick={() => updateDsoCh(idx, { on: !ch.on })}
                    data-testid={`quick-ch${idx + 1}`}
                  >
                    <span className="osc-ch-dot" style={{ background: palette.series[idx], opacity: ch.on ? 1 : 0.35 }} />
                    {CH_NAMES[idx]}
                  </button>
                ))}
              </div>
            </div>
          </Panel>

          {/* 主控制面板（AWG / DSO / TRIG 分页） */}
          <Panel
            title="仪器控制面板"
            actions={
              <Segmented<CtrlTab>
                size="sm"
                value={ctrlTab}
                onChange={setCtrlTab}
                testId="ctrl-tab"
                options={[
                  { value: 'awg', label: '信号源' },
                  { value: 'dso', label: '示波器' },
                  { value: 'trig', label: '触发' },
                ]}
              />
            }
          >
            {ctrlTab === 'awg' && (
              <div className="stack">
                <div className="osc-ch-tabs">
                  {awg.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`osc-ch-tab ${awgSel === idx ? 'active' : ''} ${!c.enabled ? 'muted-ch' : ''}`}
                      onClick={() => setAwgSel(idx)}
                      data-testid={`awg-tab-${idx + 1}`}
                    >
                      <span className="osc-ch-dot" style={{ background: palette.series[idx] }} />
                      {CH_NAMES[idx]}
                    </button>
                  ))}
                </div>

                <div className="row">
                  <Toggle
                    label={`${CH_NAMES[awgSel]} 输出使能`}
                    checked={curAwg.enabled}
                    onChange={(v) => updateAwg(awgSel, { enabled: v })}
                    testId="awg-enable"
                  />
                  <span className="spacer" />
                  <Button
                    variant="ghost"
                    onClick={() => updateAwg(awgSel, defaultAwgChannel({ enabled: true }))}
                  >
                    重置通道
                  </Button>
                </div>

                <Select<WaveType>
                  label="波形类型"
                  value={curAwg.type}
                  options={WAVE_LABELS}
                  onChange={(v) => updateAwg(awgSel, { type: v })}
                  testId="awg-type"
                />

                {curAwg.type !== 'dc' && curAwg.type !== 'noise' && (
                  <Slider
                    label="频率 f"
                    value={curAwg.freq}
                    min={10}
                    max={50000}
                    log
                    unit="Hz"
                    format={(v) => fmtSI(v, '', 3).trim()}
                    onChange={(v) => updateAwg(awgSel, { freq: v })}
                    testId="awg-freq"
                  />
                )}

                <Slider
                  label="幅值 A（峰值）"
                  value={curAwg.amp}
                  min={0}
                  max={10}
                  step={0.05}
                  unit="V"
                  onChange={(v) => updateAwg(awgSel, { amp: v })}
                  testId="awg-amp"
                />

                <Slider
                  label="直流偏置"
                  value={curAwg.offset}
                  min={-5}
                  max={5}
                  step={0.05}
                  unit="V"
                  onChange={(v) => updateAwg(awgSel, { offset: v })}
                  testId="awg-offset"
                />

                {curAwg.type !== 'dc' && curAwg.type !== 'noise' && (
                  <Slider
                    label="初相位"
                    value={curAwg.phase}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(v) => updateAwg(awgSel, { phase: v })}
                    testId="awg-phase"
                  />
                )}

                {(curAwg.type === 'square' || curAwg.type === 'pulse') && (
                  <Slider
                    label="占空比"
                    value={Math.round(curAwg.duty * 100)}
                    min={5}
                    max={95}
                    step={1}
                    unit="%"
                    onChange={(v) => updateAwg(awgSel, { duty: v / 100 })}
                    testId="awg-duty"
                  />
                )}

                <ControlGroup title="调制与噪声">
                  <Segmented<ModType>
                    size="sm"
                    value={curAwg.mod}
                    onChange={(v) => updateAwg(awgSel, { mod: v })}
                    testId="awg-mod"
                    options={[
                      { value: 'none', label: '无调制' },
                      { value: 'am', label: 'AM 调幅' },
                      { value: 'fm', label: 'FM 调频' },
                    ]}
                  />

                  {curAwg.mod === 'am' && (
                    <>
                      <Slider
                        label="AM 调制深度 m"
                        value={curAwg.amDepth}
                        min={0}
                        max={1}
                        step={0.02}
                        onChange={(v) => updateAwg(awgSel, { amDepth: v })}
                        testId="awg-am-depth"
                      />
                      <Slider
                        label="AM 调制频率"
                        value={curAwg.amFreq}
                        min={10}
                        max={2000}
                        log
                        unit="Hz"
                        format={(v) => fmtSI(v, '', 3).trim()}
                        onChange={(v) => updateAwg(awgSel, { amFreq: v })}
                        testId="awg-am-freq"
                      />
                    </>
                  )}

                  {curAwg.mod === 'fm' && (
                    <>
                      <Slider
                        label="FM 最大频偏 Δf"
                        value={curAwg.fmDev}
                        min={10}
                        max={5000}
                        log
                        unit="Hz"
                        format={(v) => fmtSI(v, '', 3).trim()}
                        onChange={(v) => updateAwg(awgSel, { fmDev: v })}
                        testId="awg-fm-dev"
                      />
                      <Slider
                        label="FM 调制频率"
                        value={curAwg.fmFreq}
                        min={10}
                        max={1000}
                        log
                        unit="Hz"
                        format={(v) => fmtSI(v, '', 3).trim()}
                        onChange={(v) => updateAwg(awgSel, { fmFreq: v })}
                        testId="awg-fm-freq"
                      />
                    </>
                  )}

                  <Slider
                    label="高斯噪声 σ"
                    value={curAwg.noise}
                    min={0}
                    max={2}
                    step={0.01}
                    unit="Vrms"
                    onChange={(v) => updateAwg(awgSel, { noise: v })}
                    testId="awg-noise"
                  />
                </ControlGroup>
              </div>
            )}

            {ctrlTab === 'dso' && (
              <div className="stack">
                <ControlGroup title="垂直系统（CH1 ~ CH4）">
                  <div className="osc-ch-tabs">
                    {dso.ch.map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`osc-ch-tab ${dsoSel === idx ? 'active' : ''} ${!c.on ? 'muted-ch' : ''}`}
                        onClick={() => setDsoSel(idx)}
                        data-testid={`dso-tab-${idx + 1}`}
                      >
                        <span className="osc-ch-dot" style={{ background: palette.series[idx] }} />
                        {CH_NAMES[idx]}
                      </button>
                    ))}
                  </div>

                  <div className="row">
                    <Toggle
                      label={`显示 ${CH_NAMES[dsoSel]}`}
                      checked={curDsoCh.on}
                      onChange={(v) => updateDsoCh(dsoSel, { on: v })}
                      testId="dso-ch-on"
                    />
                    <Toggle
                      label="反相"
                      checked={curDsoCh.invert}
                      onChange={(v) => updateDsoCh(dsoSel, { invert: v })}
                      testId="dso-ch-invert"
                    />
                  </div>

                  <div className="osc-stepper">
                    <span className="osc-stepper-label">灵敏度</span>
                    <button
                      type="button"
                      className="osc-step-btn"
                      aria-label="减小 V/div"
                      onClick={() => updateDsoCh(dsoSel, { vdiv: stepValue(VOLTS_PER_DIV, curDsoCh.vdiv, -1) })}
                      data-testid="vdiv-dec"
                    >
                      −
                    </button>
                    <span className="osc-stepper-val" data-testid="vdiv-val">
                      {fmtSI(curDsoCh.vdiv, 'V/div', 3)}
                    </span>
                    <button
                      type="button"
                      className="osc-step-btn"
                      aria-label="增大 V/div"
                      onClick={() => updateDsoCh(dsoSel, { vdiv: stepValue(VOLTS_PER_DIV, curDsoCh.vdiv, 1) })}
                      data-testid="vdiv-inc"
                    >
                      +
                    </button>
                  </div>

                  <Slider
                    label="垂直位置"
                    value={curDsoCh.pos}
                    min={-4}
                    max={4}
                    step={0.1}
                    unit="div"
                    onChange={(v) => updateDsoCh(dsoSel, { pos: v })}
                    testId="dso-ch-pos"
                  />

                  <div className="row">
                    <span className="small dim">耦合</span>
                    <Segmented<Coupling>
                      size="sm"
                      value={curDsoCh.coupling}
                      onChange={(v) => updateDsoCh(dsoSel, { coupling: v })}
                      testId="dso-ch-coupling"
                      options={[
                        { value: 'DC', label: 'DC' },
                        { value: 'AC', label: 'AC' },
                        { value: 'GND', label: 'GND' },
                      ]}
                    />
                  </div>

                  <Select<string>
                    label="带宽限制"
                    value={String(curDsoCh.bwLimit)}
                    options={BW_OPTIONS}
                    onChange={(v) => updateDsoCh(dsoSel, { bwLimit: Number(v) })}
                    testId="dso-ch-bw"
                  />
                </ControlGroup>

                <ControlGroup title="水平位置">
                  <Slider
                    label="水平偏移 H-Pos"
                    value={dso.hpos}
                    min={-5}
                    max={5}
                    step={0.1}
                    unit="div"
                    onChange={(v) => setDso((p) => ({ ...p, hpos: v }))}
                    testId="dso-hpos"
                  />
                </ControlGroup>

                <ControlGroup title="MATH 运算通道">
                  <div className="row">
                    <Toggle
                      label="开启 MATH"
                      checked={mathCfg.on}
                      onChange={(v) => setMathCfg((m) => ({ ...m, on: v }))}
                      testId="math-on"
                    />
                    <Segmented<MathOp>
                      size="sm"
                      value={mathCfg.op}
                      onChange={(v) => setMathCfg((m) => ({ ...m, op: v }))}
                      testId="math-op"
                      options={[
                        { value: 'add', label: '1+2' },
                        { value: 'sub', label: '1−2' },
                        { value: 'mul', label: '1×2' },
                      ]}
                    />
                  </div>
                  {mathCfg.on && (
                    <>
                      <div className="osc-stepper">
                        <span className="osc-stepper-label">MATH 刻度</span>
                        <button
                          type="button"
                          className="osc-step-btn"
                          onClick={() => setMathCfg((m) => ({ ...m, vdiv: stepValue(VOLTS_PER_DIV, m.vdiv, -1) }))}
                        >
                          −
                        </button>
                        <span className="osc-stepper-val">{fmtSI(mathCfg.vdiv, 'V/div', 3)}</span>
                        <button
                          type="button"
                          className="osc-step-btn"
                          onClick={() => setMathCfg((m) => ({ ...m, vdiv: stepValue(VOLTS_PER_DIV, m.vdiv, 1) }))}
                        >
                          +
                        </button>
                      </div>
                      <Slider
                        label="MATH 位置"
                        value={mathCfg.pos}
                        min={-4}
                        max={4}
                        step={0.1}
                        unit="div"
                        onChange={(v) => setMathCfg((m) => ({ ...m, pos: v }))}
                      />
                    </>
                  )}
                </ControlGroup>

                {viewMode === 'xy' && (
                  <ControlGroup title="XY 通道映射">
                    <div className="grid-2">
                      <Select<string>
                        label="X 轴"
                        value={String(xySource[0])}
                        options={CH_NAMES.map((l, i) => ({ value: String(i), label: l }))}
                        onChange={(v) => setXySource([Number(v), xySource[1]])}
                      />
                      <Select<string>
                        label="Y 轴"
                        value={String(xySource[1])}
                        options={CH_NAMES.map((l, i) => ({ value: String(i), label: l }))}
                        onChange={(v) => setXySource([xySource[0], Number(v)])}
                      />
                    </div>
                  </ControlGroup>
                )}
              </div>
            )}

            {ctrlTab === 'trig' && (
              <div className="stack">
                <Select<string>
                  label="触发源"
                  value={String(dso.trig.source)}
                  options={CH_NAMES.map((l, i) => ({ value: String(i), label: l }))}
                  onChange={(v) => updateTrig({ source: Number(v) })}
                  testId="trig-source"
                />

                <div className="row">
                  <span className="small dim">触发沿</span>
                  <Segmented<TrigSlope>
                    size="sm"
                    value={dso.trig.slope}
                    onChange={(v) => updateTrig({ slope: v })}
                    testId="trig-slope"
                    options={[
                      { value: 'rise', label: '↗ 上升沿' },
                      { value: 'fall', label: '↘ 下降沿' },
                    ]}
                  />
                </div>

                <div className="row">
                  <span className="small dim">触发模式</span>
                  <Segmented<TrigMode>
                    size="sm"
                    value={dso.trig.mode}
                    onChange={(v) => {
                      updateTrig({ mode: v });
                      if (v !== 'single' && !running) {
                        engineRef.current?.arm(simTimeRef.current);
                        setRunning(true);
                      }
                    }}
                    testId="trig-mode"
                    options={[
                      { value: 'auto', label: '自动' },
                      { value: 'normal', label: '常规' },
                      { value: 'single', label: '单次' },
                    ]}
                  />
                </div>

                <Slider
                  label="触发电平"
                  value={dso.trig.level}
                  min={-10}
                  max={10}
                  step={0.05}
                  unit="V"
                  onChange={(v) => updateTrig({ level: v })}
                  testId="trig-level"
                />

                <div className="row">
                  <Button
                    variant="default"
                    onClick={() => {
                      const y = record?.data[dso.trig.source];
                      if (!y || y.length < 2) return;
                      let lo = Infinity;
                      let hi = -Infinity;
                      for (let i = 0; i < y.length; i++) {
                        if (y[i] < lo) lo = y[i];
                        if (y[i] > hi) hi = y[i];
                      }
                      updateTrig({ level: Number(((lo + hi) / 2).toPrecision(3)) });
                    }}
                  >
                    电平 50% 归中
                  </Button>
                  <Button variant="ghost" onClick={() => updateTrig({ level: 0 })}>
                    清零 (0 V)
                  </Button>
                </div>

                <Slider
                  label="滞回（抗噪声）"
                  value={dso.trig.hyst}
                  min={0}
                  max={0.5}
                  step={0.02}
                  unit="div"
                  onChange={(v) => updateTrig({ hyst: v })}
                  testId="trig-hyst"
                />

                <Slider
                  label="触发释抑"
                  value={dso.trig.holdoff * 1000}
                  min={0}
                  max={20}
                  step={0.1}
                  unit="ms"
                  onChange={(v) => updateTrig({ holdoff: v / 1000 })}
                  testId="trig-holdoff"
                />
              </div>
            )}
          </Panel>

          {/* 信号源理论参数速览 */}
          <Panel title="信号源理论值速览">
            <table className="osc-theory-table">
              <thead>
                <tr>
                  <th>通道</th>
                  <th>波形</th>
                  <th>理论 Vpp</th>
                  <th>理论 Vrms</th>
                </tr>
              </thead>
              <tbody>
                {awg.map((ch, idx) => (
                  <tr key={idx} style={{ opacity: ch.enabled ? 1 : 0.42 }}>
                    <td>
                      <span className="osc-ch-dot" style={{ display: 'inline-block', background: palette.series[idx], marginRight: 5 }} />
                      {CH_NAMES[idx]}
                    </td>
                    <td>{ch.enabled ? WAVE_LABELS[ch.type] : '关闭'}</td>
                    <td>{ch.enabled && Number.isFinite(awgTheoryVpp(ch)) ? fmtSI(awgTheoryVpp(ch), 'V', 3) : '—'}</td>
                    <td>{ch.enabled ? fmtSI(awgTheoryRms(ch), 'V', 3) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      </div>
    </LabPage>
  );
}
