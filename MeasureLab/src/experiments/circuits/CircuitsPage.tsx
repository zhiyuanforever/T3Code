import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart, type ChartOption } from '@/components/EChart';
import { axis, baseOption, fmtAxis, fmtNum, fmtSI, line, zip } from '@/components/chart';
import { Badge, Button, ControlGroup, Led, Panel, Readout, Segmented, Select, Slider, Toggle } from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import type { RecordSnapshot } from '@/lib/data/store';
import { cabs, carg } from '@/lib/math/complex';
import {
  DAMPING_LABELS,
  FILTER_LABELS,
  OUTPUT_OPTIONS,
  TOPOLOGY_LABELS,
  bode,
  characteristics,
  criticalR,
  cutoffFrequencies,
  freqRange,
  hasC,
  hasL,
  isSecondOrder,
  outputOption,
  peakResponse,
  phasors,
  sinePower,
  type CircuitParams,
  type Damping,
  type OutputNode,
  type Outputs,
  type State,
  type Topology,
} from '@/lib/circuits/model';
import { SOURCE_LABELS, defaultSource, sourceRms, type SourceParams, type SourceType } from '@/lib/circuits/source';
import {
  CircuitEngine,
  autoWindow,
  maxNormError,
  meanOf,
  rmsOf,
  stepMeasure,
  wholePeriodRange,
  type SeriesData,
} from '@/lib/circuits/engine';
import { CircuitSchematic } from './CircuitSchematic';
import { PhasorDiagram } from './PhasorDiagram';
import { circuitsDoc } from './circuitsDoc';
import './circuits.css';

type TimeView = 'vi' | 'energy' | 'error';
type RunMode = 'auto' | 'scroll';

const DAMPING_TONE: Record<Damping, 'accent' | 'ok' | 'warn' | 'danger' | 'mute'> = {
  first: 'accent',
  over: 'mute',
  critical: 'ok',
  under: 'warn',
  lossless: 'danger',
};

const TOPO_OPTIONS: { value: Topology; label: string }[] = [
  { value: 'rc', label: 'RC 串' },
  { value: 'rl', label: 'RL 串' },
  { value: 'rlc', label: 'RLC 串' },
  { value: 'rlcp', label: 'RLC 并' },
];

const TIME_VIEW_OPTIONS: { value: TimeView; label: string }[] = [
  { value: 'vi', label: '电压与电流' },
  { value: 'energy', label: '瞬时储能与功率' },
  { value: 'error', label: 'RK4 − 解析误差' },
];

interface Preset {
  label: string;
  params: CircuitParams;
  output: OutputNode;
  source: SourceParams;
  x0?: State;
  view?: TimeView;
}

const PRESETS: Preset[] = [
  {
    label: '欠阻尼谐振',
    params: { topology: 'rlc', R: 35, L: 0.01, C: 1e-6 },
    output: 'C',
    source: defaultSource({ type: 'step', amp: 5, freq: 1592, on: true }),
    x0: [0, 0],
    view: 'vi',
  },
  {
    label: '临界阻尼',
    params: { topology: 'rlc', R: 200, L: 0.01, C: 1e-6 },
    output: 'C',
    source: defaultSource({ type: 'step', amp: 5, freq: 1592, on: true }),
    x0: [0, 0],
    view: 'vi',
  },
  {
    label: '无损 LC 振荡',
    params: { topology: 'rlc', R: 0, L: 0.01, C: 1e-6 },
    output: 'C',
    source: defaultSource({ type: 'step', amp: 5, freq: 1592, on: false }),
    x0: [5, 0],
    view: 'energy',
  },
  {
    label: '正弦串联谐振',
    params: { topology: 'rlc', R: 30, L: 0.01, C: 1e-6 },
    output: 'R',
    source: defaultSource({ type: 'sine', amp: 5, freq: 1592, on: true }),
    x0: [0, 0],
    view: 'vi',
  },
  {
    label: 'RC 方波积分',
    params: { topology: 'rc', R: 1000, L: 0.01, C: 1e-6 },
    output: 'C',
    source: defaultSource({ type: 'square', amp: 5, freq: 400, duty: 0.5, on: true }),
    x0: [0, 0],
    view: 'vi',
  },
  {
    label: 'RLC 并联选频',
    params: { topology: 'rlcp', R: 500, L: 0.01, C: 1e-6 },
    output: 'C',
    source: defaultSource({ type: 'sine', amp: 5, freq: 1592, on: true }),
    x0: [0, 0],
    view: 'vi',
  },
];

export default function CircuitsPage() {
  const { palette } = useTheme();

  // 电路与激励参数
  const [params, setParams] = useState<CircuitParams>({ topology: 'rlc', R: 35, L: 0.01, C: 1e-6 });
  const [outputNode, setOutputNode] = useState<OutputNode>('C');
  const [source, setSource] = useState<SourceParams>(() => defaultSource({ type: 'step', amp: 5, freq: 1592, on: true }));
  const [initState, setInitState] = useState<State>([0, 0]);

  // 仿真视图与运行控制
  const [running, setRunning] = useState(true);
  const [runMode, setRunMode] = useState<RunMode>('auto');
  const [speed, setSpeed] = useState(1.0);
  const [showAnalytic, setShowAnalytic] = useState(true);
  const [timeView, setTimeView] = useState<TimeView>('vi');
  const [phasorSpin, setPhasorSpin] = useState(true);

  // 确保输出节点对当前拓扑始终有效
  const safeOut = useMemo(() => outputOption(params.topology, outputNode).value, [params.topology, outputNode]);
  const outMeta = useMemo(() => outputOption(params.topology, safeOut), [params.topology, safeOut]);

  // 特征参数与时间窗
  const ch = useMemo(() => characteristics(params), [params]);
  const Tw = useMemo(() => autoWindow(params, source), [params, source]);

  // 实时仿真引擎（保存在 ref 中避免重渲染重建）
  const engineRef = useRef<CircuitEngine | null>(null);
  if (!engineRef.current) {
    const e = new CircuitEngine(params, source, Tw, 600, initState);
    e.advance(Tw, Tw);
    engineRef.current = e;
  }

  // 渲染快照状态（节流到 ~25Hz）
  const [snap, setSnap] = useState<{
    series: SeriesData;
    live: Outputs;
    method: 'rk4' | 'exp';
    h: number;
    tNow: number;
    particlePhase: { main: number; L: number; C: number };
    phasorAngle: number;
  }>(() => {
    const e = engineRef.current!;
    return {
      series: e.series(),
      live: e.last,
      method: e.method,
      h: e.h,
      tNow: e.t,
      particlePhase: { main: 0, L: 0, C: 0 },
      phasorAngle: 0,
    };
  });

  const phaseRef = useRef({ main: 0, L: 0, C: 0, phasor: 0, lastPush: 0 });
  const prevTopoRef = useRef(params.topology);

  // 参数或激励变化时同步仿真引擎
  useEffect(() => {
    const e = engineRef.current!;
    const topoChanged = prevTopoRef.current !== params.topology;
    prevTopoRef.current = params.topology;

    const isStepAuto = source.type === 'step' && runMode === 'auto' && params.R > 0;
    if (topoChanged || isStepAuto) {
      // 拓扑切换或阶跃自动视图：立即重新从初始状态仿真完整时间窗，拖动滑块可即时观察响应变化
      e.p = params;
      e.src = source;
      e.Tw = Tw;
      e.dtS = Tw / e.N;
      e.reset(initState);
      e.advance(Tw, Tw);
    } else {
      // 连续滚动模式：保持状态连续，仅更新参数与解析解锚点
      e.configure(params, source, Tw);
      if (e.length < 10) e.advance(Tw * 0.5);
    }

    setSnap((prev) => ({
      ...prev,
      series: e.series(),
      live: e.last,
      method: e.method,
      h: e.h,
      tNow: e.t,
    }));
  }, [params, source, Tw, runMode, initState]);

  // 重置并重新触发动画
  const handleReset = useCallback(
    (customX0?: State) => {
      const e = engineRef.current!;
      const x0 = customX0 ?? initState;
      e.p = params;
      e.src = source;
      e.Tw = Tw;
      e.dtS = Tw / e.N;
      e.reset(x0);
      if (source.type === 'step' && runMode === 'auto' && params.R > 0) {
        // 阶跃从 0 开始播放一次暂态动画
        e.advance(Tw * 0.04, Tw);
      } else {
        e.advance(Tw * 0.25);
      }
      setRunning(true);
      setSnap((prev) => ({
        ...prev,
        series: e.series(),
        live: e.last,
        method: e.method,
        h: e.h,
        tNow: e.t,
      }));
    },
    [params, source, Tw, runMode, initState],
  );

  // 实时动画帧循环（固定节流 ~25Hz 更新 React 图表状态）
  useAnimationFrame((dt, now) => {
    const e = engineRef.current;
    if (!e) return;

    const isStepAuto = source.type === 'step' && runMode === 'auto' && params.R > 0;
    const dtSim = dt * (Tw / 3.2) * speed;

    let advanced = false;
    if (isStepAuto) {
      if (e.t < Tw - e.dtS * 0.5) {
        e.advance(dtSim, Tw);
        advanced = true;
      }
    } else {
      e.advance(dtSim);
      advanced = true;
    }

    // 推进电流粒子相位（速度与瞬时电流方向、大小平滑联动）
    const iScale = Math.max(1e-4, source.amp / Math.max(10, params.R || 50));
    const vMain = Math.tanh(e.last.i / iScale) * 0.65 * speed;
    const vL = Math.tanh(e.last.iL / iScale) * 0.65 * speed;
    const vC = Math.tanh(e.last.iC / iScale) * 0.65 * speed;
    phaseRef.current.main = (((phaseRef.current.main + vMain * dt) % 1) + 1) % 1;
    phaseRef.current.L = (((phaseRef.current.L + vL * dt) % 1) + 1) % 1;
    phaseRef.current.C = (((phaseRef.current.C + vC * dt) % 1) + 1) % 1;

    if (phasorSpin) {
      phaseRef.current.phasor = (phaseRef.current.phasor + dt * 1.45 * speed) % (2 * Math.PI);
    }

    if (now - phaseRef.current.lastPush >= 40) {
      phaseRef.current.lastPush = now;
      setSnap({
        series: advanced ? e.series() : snap.series,
        live: e.last,
        method: e.method,
        h: e.h,
        tNow: e.t,
        particlePhase: {
          main: phaseRef.current.main,
          L: phaseRef.current.L,
          C: phaseRef.current.C,
        },
        phasorAngle: phasorSpin ? phaseRef.current.phasor : 0,
      });
    }
  }, running);

  // 相量参考频率（阶跃时取谐振频率 f0 或截止频率 fc 作为演示参考）
  const refFreq = useMemo(() => {
    if (source.type !== 'step') return source.freq;
    return Number.isFinite(ch.f0) ? ch.f0 : ch.fc;
  }, [source.type, source.freq, ch.f0, ch.fc]);

  // 频率响应与截止点、谐振峰
  const freqData = useMemo(() => {
    const [fmin, fmax] = freqRange(params);
    const b = bode(params, safeOut, fmin, fmax, 420);
    const cuts = cutoffFrequencies(params, safeOut, fmin, fmax);
    const peak = peakResponse(params, safeOut, fmin, fmax);
    return { fmin, fmax, bode: b, cuts, peak };
  }, [params, safeOut]);

  // 阶跃实测超调（仅在二阶欠阻尼且 R > 0 时计算）
  const stepStats = useMemo(() => {
    if (params.R === 0) return null;
    return stepMeasure(params, source.amp, autoWindow(params, defaultSource({ type: 'step', amp: source.amp })), 1200);
  }, [params, source.amp]);

  // 实时窗口测量值（有效值、功率、RK4-解析误差）
  const metrics = useMemo(() => {
    const s = snap.series;
    const isPeriodic = source.type !== 'step';
    const [i0, i1] = wholePeriodRange(s.t, isPeriodic ? source.freq : null);
    const vOutArr =
      safeOut === 'R'
        ? s.vR
        : safeOut === 'L'
          ? s.vL
          : safeOut === 'C'
            ? s.vC
            : Float64Array.from(s.vL, (v, k) => v + s.vC[k]);

    const vOutRms = rmsOf(vOutArr, i0, i1);
    const iRms = rmsOf(s.i, i0, i1);
    const pAvg = meanOf(s.pS, i0, i1);
    const pwr = sinePower(params, source.amp, 2 * Math.PI * refFreq);

    // 计算主状态变量的数值与解析最大归一化误差
    const errC = hasC(params.topology) ? maxNormError(s.vC, s.avC) : 0;
    const errL = hasL(params.topology) ? maxNormError(s.iL, s.aiL) : 0;
    const maxErr = Math.max(errC, errL);

    return {
      vOutRms,
      iRms,
      pAvg,
      pwr,
      maxErr,
      vsRms: sourceRms(source),
    };
  }, [snap.series, source, params, safeOut, refFreq]);

  // 切换拓扑
  const handleTopologyChange = (topology: Topology) => {
    setInitState([0, 0]);
    setParams((p) => ({
      ...p,
      topology,
      R: topology !== 'rlc' && p.R === 0 ? 100 : p.R,
    }));
    const valid = OUTPUT_OPTIONS[topology];
    if (!valid.some((o) => o.value === outputNode)) {
      setOutputNode(valid[0].value);
    }
  };

  // 应用预设
  const applyPreset = (preset: Preset) => {
    setParams(preset.params);
    setOutputNode(preset.output);
    setSource(preset.source);
    setInitState(preset.x0 ?? [0, 0]);
    if (preset.view) setTimeView(preset.view);
    setRunMode(preset.params.R === 0 ? 'scroll' : 'auto');
    setRunning(true);
  };

  // 点击原理图开关
  const handleToggleStepSwitch = () => {
    setRunMode('scroll');
    setSource((s) => ({ ...s, on: !s.on }));
    setRunning(true);
  };

  /* ------------------------------- ECharts 配置 ------------------------------- */

  // 1. 时域仿真图表
  const timeOption: ChartOption = useMemo(() => {
    const s = snap.series;
    const tMs = Float64Array.from(s.t, (v) => v * 1000);
    const tUnit = Tw < 2e-3 ? 'µs' : Tw < 2 ? 'ms' : 's';
    const tScale = tUnit === 'µs' ? 1e6 : tUnit === 'ms' ? 1e3 : 1;
    const tArr = tUnit === 'ms' ? tMs : Float64Array.from(s.t, (v) => v * tScale);

    if (timeView === 'energy') {
      const wTotal = Float64Array.from(s.wC, (v, k) => v + s.wL[k]);
      const series = [
        hasC(params.topology) && line('电容储能 wC (J)', zip(tArr, s.wC), palette.series[1]),
        hasL(params.topology) && line('电感储能 wL (J)', zip(tArr, s.wL), palette.series[2]),
        line('总储能 wC+wL (J)', zip(tArr, wTotal), palette.series[0], { lineStyle: { width: 2.2, color: palette.series[0] } }),
        line('电阻耗散功率 pR (W)', zip(tArr, s.pR), palette.series[3], { yAxisIndex: 1, lineStyle: { width: 1.4, type: 'dashed', color: palette.series[3] } }),
      ].filter(Boolean);

      return {
        ...baseOption(palette, { legend: true, grid: { left: 64, right: 64, top: 38, bottom: 42 } }),
        xAxis: axis(palette, { name: `时间 t (${tUnit})`, min: tArr[0], max: tArr[tArr.length - 1] }),
        yAxis: [
          axis(palette, { name: '瞬时储能 (J)', nameGap: 44 }),
          { ...axis(palette, { name: '功率 pR (W)', nameGap: 44 }), splitLine: { show: false } },
        ],
        series,
      };
    }

    if (timeView === 'error') {
      const errArr = hasC(params.topology)
        ? Float64Array.from(s.vC, (v, k) => (Number.isFinite(s.avC[k]) ? v - s.avC[k] : 0))
        : Float64Array.from(s.iL, (v, k) => (Number.isFinite(s.aiL[k]) ? v - s.aiL[k] : 0));
      const label = hasC(params.topology) ? 'vC 数值误差 (V)' : 'iL 数值误差 (A)';
      return {
        ...baseOption(palette, { legend: true, grid: { left: 68, right: 24, top: 38, bottom: 42 } }),
        xAxis: axis(palette, { name: `时间 t (${tUnit})`, min: tArr[0], max: tArr[tArr.length - 1] }),
        yAxis: axis(palette, { name: label, nameGap: 48 }),
        series: [line(`${snap.method.toUpperCase()} − 解析解`, zip(tArr, errArr), palette.danger)],
      };
    }

    // 默认视图：电压与电流 + 解析解虚线叠加
    const series: Record<string, unknown>[] = [
      line('激励 vs(t)', zip(tArr, s.vs), palette.series[0], { lineStyle: { width: 1.5, color: palette.series[0], opacity: 0.85 } }),
      line('电阻 vR', zip(tArr, s.vR), palette.series[3]),
    ];
    if (hasL(params.topology)) {
      series.push(line('电感 vL', zip(tArr, s.vL), palette.series[2]));
    }
    if (hasC(params.topology)) {
      series.push(line('电容 vC', zip(tArr, s.vC), palette.series[1], { lineStyle: { width: 2.1, color: palette.series[1] } }));
    }
    if (showAnalytic) {
      if (hasC(params.topology)) {
        series.push(
          line('解析解 vC*', zip(tArr, s.avC), palette.text, {
            lineStyle: { width: 1.4, type: 'dashed', color: palette.text, opacity: 0.75 },
          }),
        );
      } else {
        series.push(
          line('解析解 iL*', zip(tArr, s.aiL), palette.text, {
            yAxisIndex: 1,
            lineStyle: { width: 1.4, type: 'dashed', color: palette.text, opacity: 0.75 },
          }),
        );
      }
    }
    // 电源电流绘制在右侧 Y 轴（单位 mA）
    const iMilli = Float64Array.from(s.i, (v) => v * 1000);
    series.push(
      line('电流 i (mA)', zip(tArr, iMilli), palette.accent2, {
        yAxisIndex: 1,
        lineStyle: { width: 1.5, color: palette.accent2, type: 'dotted' },
      }),
    );

    return {
      ...baseOption(palette, { legend: true, grid: { left: 58, right: 62, top: 38, bottom: 42 } }),
      xAxis: axis(palette, { name: `时间 t (${tUnit})`, min: tArr[0], max: tArr[tArr.length - 1] }),
      yAxis: [
        axis(palette, { name: '电压 (V)', nameGap: 38 }),
        { ...axis(palette, { name: '电流 (mA)', nameGap: 42 }), splitLine: { show: false } },
      ],
      series,
    };
  }, [snap.series, snap.method, params.topology, Tw, timeView, showAnalytic, palette]);

  // 2. 伯德图（幅频 dB + 相频 ° 联动双子图）
  const bodeOption: ChartOption = useMemo(() => {
    const { bode: b, cuts, peak, fmin, fmax } = freqData;
    const peakDb = 20 * Math.log10(Math.max(1e-10, peak.mag));
    const showPeakPoint = isSecondOrder(params.topology) && peakDb > 0.3 && peak.f > fmin * 1.05 && peak.f < fmax * 0.95;

    const magMarks: Record<string, unknown>[] = [];
    if (Number.isFinite(ch.f0)) {
      magMarks.push({
        xAxis: ch.f0,
        lineStyle: { color: palette.warn, type: 'dashed', width: 1.2 },
        label: {
          show: !showPeakPoint,
          formatter: `f0=${fmtSI(ch.f0, 'Hz', 3)}`,
          color: palette.warn,
          fontSize: 10,
          position: 'insideEndTop',
        },
      });
    }
    cuts.forEach((fc, idx) => {
      magMarks.push({
        xAxis: fc,
        lineStyle: { color: palette.ok, type: 'dotted', width: 1.2 },
        label: {
          formatter: `−3dB ${fmtSI(fc, 'Hz', 3)}`,
          color: palette.ok,
          fontSize: 9.5,
          position: idx === 0 ? 'insideMiddleBottom' : 'insideEndBottom',
        },
      });
    });
    if (source.type !== 'step') {
      magMarks.push({
        xAxis: source.freq,
        lineStyle: { color: palette.accent, type: 'solid', width: 1.3 },
        label: { formatter: `f=${fmtSI(source.freq, 'Hz', 3)}`, color: palette.accent, fontSize: 10, position: 'insideMiddleTop' },
      });
    }

    return {
      ...baseOption(palette),
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [
        { left: 56, right: 18, top: 26, height: '40%' },
        { left: 56, right: 18, top: '63%', height: '27%' },
      ],
      xAxis: [
        {
          ...axis(palette, { type: 'log', min: fmin, max: fmax, formatter: (v) => fmtAxis(v) }),
          gridIndex: 0,
          axisLabel: { show: false },
        },
        {
          ...axis(palette, { name: '频率 f (Hz)', type: 'log', min: fmin, max: fmax, nameGap: 26, formatter: (v) => fmtAxis(v) }),
          gridIndex: 1,
        },
      ],
      yAxis: [
        {
          ...axis(palette, {
            name: '|H| (dB)',
            nameGap: 38,
            max: (v) => Math.ceil((v.max + 12) / 10) * 10,
          }),
          gridIndex: 0,
        },
        { ...axis(palette, { name: '∠H (°)', min: -180, max: 180, interval: 90, nameGap: 38 }), gridIndex: 1 },
      ],
      series: [
        {
          ...line('幅频 20lg|H| (dB)', zip(b.f, b.mag), palette.series[1]),
          xAxisIndex: 0,
          yAxisIndex: 0,
          markLine: { silent: true, symbol: 'none', data: magMarks },
          markPoint: showPeakPoint
            ? {
                symbol: 'circle',
                symbolSize: 7,
                itemStyle: { color: palette.warn },
                label: {
                  formatter: `f0=${fmtSI(peak.f, 'Hz', 3)} (+${peakDb.toFixed(1)} dB)`,
                  color: palette.warn,
                  fontSize: 10,
                  position: 'top',
                },
                data: [{ coord: [peak.f, peakDb] }],
              }
            : undefined,
        },
        {
          ...line('相频 ∠H (°)', zip(b.f, b.phase), palette.series[2]),
          xAxisIndex: 1,
          yAxisIndex: 1,
          markLine:
            source.type !== 'step'
              ? { silent: true, symbol: 'none', data: [{ xAxis: source.freq, lineStyle: { color: palette.accent, width: 1.2 } }] }
              : undefined,
        },
      ],
    };
  }, [freqData, ch.f0, params.topology, source.type, source.freq, palette]);

  // 3. 输入阻抗 |Z|(f) 与阻抗角 ∠Z(f) 图表
  const impedanceOption: ChartOption = useMemo(() => {
    const { bode: b, fmin, fmax } = freqData;
    const zPairs: number[][] = [];
    for (let k = 0; k < b.f.length; k++) {
      if (Number.isFinite(b.zMag[k]) && b.zMag[k] > 0) {
        zPairs.push([b.f[k], Math.min(1e9, b.zMag[k])]);
      }
    }
    const zMarks: Record<string, unknown>[] = [];
    if (Number.isFinite(ch.f0)) {
      zMarks.push({
        xAxis: ch.f0,
        lineStyle: { color: palette.warn, type: 'dashed', width: 1.2 },
        label: {
          formatter: params.topology === 'rlc' ? `|Z|min=${fmtSI(params.R, 'Ω', 3)}` : `f0 并联谐振`,
          color: palette.warn,
          fontSize: 10,
          position: 'insideEndTop',
        },
      });
    }
    if (source.type !== 'step') {
      zMarks.push({
        xAxis: source.freq,
        lineStyle: { color: palette.accent, width: 1.3 },
        label: { formatter: `f=${fmtSI(source.freq, 'Hz', 3)}`, color: palette.accent, fontSize: 10, position: 'insideMiddleTop' },
      });
    }

    return {
      ...baseOption(palette),
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [
        { left: 60, right: 18, top: 20, height: '42%' },
        { left: 60, right: 18, top: '62%', height: '28%' },
      ],
      xAxis: [
        {
          ...axis(palette, { type: 'log', min: fmin, max: fmax, formatter: (v) => fmtAxis(v) }),
          gridIndex: 0,
          axisLabel: { show: false },
        },
        {
          ...axis(palette, { name: '频率 f (Hz)', type: 'log', min: fmin, max: fmax, nameGap: 26, formatter: (v) => fmtAxis(v) }),
          gridIndex: 1,
        },
      ],
      yAxis: [
        { ...axis(palette, { name: '|Z| (Ω)', type: 'log', nameGap: 42 }), gridIndex: 0 },
        { ...axis(palette, { name: '∠Z (°)', min: -90, max: 90, interval: 45, nameGap: 42 }), gridIndex: 1 },
      ],
      series: [
        {
          ...line('阻抗模 |Z| (Ω)', zPairs, palette.series[0]),
          xAxisIndex: 0,
          yAxisIndex: 0,
          markLine: { silent: true, symbol: 'none', data: zMarks },
        },
        {
          ...line('阻抗角 ∠Z (°)', zip(b.f, b.zPhase), palette.series[3]),
          xAxisIndex: 1,
          yAxisIndex: 1,
        },
      ],
    };
  }, [freqData, ch.f0, params.topology, params.R, source.type, source.freq, palette]);

  // 导出快照与记录
  const getSnapshot = useCallback((): RecordSnapshot => {
    const s = snap.series;
    const b = freqData.bode;
    const timeRows: number[][] = [];
    for (let k = 0; k < s.t.length; k++) {
      timeRows.push([s.t[k], s.vs[k], s.vR[k], s.vL[k], s.vC[k], s.i[k], s.wC[k], s.wL[k], s.avC[k]]);
    }
    const freqRows: number[][] = [];
    for (let k = 0; k < b.f.length; k++) {
      freqRows.push([b.f[k], b.mag[k], b.phase[k], b.zMag[k], b.zPhase[k]]);
    }
    return {
      params: {
        拓扑: TOPOLOGY_LABELS[params.topology],
        输出节点: outMeta.short,
        'R (Ω)': params.R,
        'L (H)': params.L,
        'C (F)': params.C,
        激励源: SOURCE_LABELS[source.type],
        '幅值 (V)': source.amp,
        '频率 (Hz)': source.freq,
        阻尼状态: DAMPING_LABELS[ch.damping],
      },
      metrics: {
        '时间常数 τ (s)': Number.isFinite(ch.tau) ? fmtNum(ch.tau) : '—',
        '谐振频率 f0 (Hz)': Number.isFinite(ch.f0) ? fmtNum(ch.f0) : '—',
        '阻尼比 ζ': Number.isFinite(ch.zeta) ? fmtNum(ch.zeta) : '—',
        '品质因数 Q': Number.isFinite(ch.Q) ? fmtNum(ch.Q) : ch.damping === 'lossless' ? '∞' : '—',
        '带宽 BW (Hz)': fmtNum(ch.bwHz),
        '超调量 Mp (%)': Number.isFinite(ch.overshoot) ? (ch.overshoot * 100).toFixed(2) : '0',
        'Vout RMS (V)': fmtNum(metrics.vOutRms),
        'I RMS (A)': fmtNum(metrics.iRms),
        '有功功率 P (W)': fmtNum(metrics.pwr.P),
        '功率因数 cosφ': metrics.pwr.pf.toFixed(4),
        'RK4-解析最大误差': metrics.maxErr.toExponential(2),
      },
      series: [
        {
          name: 'time-domain',
          columns: ['t (s)', 'vs (V)', 'vR (V)', 'vL (V)', 'vC (V)', 'i (A)', 'wC (J)', 'wL (J)', 'vC_analytic (V)'],
          rows: timeRows,
        },
        {
          name: 'frequency-response',
          columns: ['f (Hz)', '|H| (dB)', 'phase (deg)', '|Z| (Ohm)', 'angle_Z (deg)'],
          rows: freqRows,
        },
      ],
    };
  }, [snap.series, freqData.bode, params, outMeta.short, source, ch, metrics]);

  const phRef = useMemo(() => phasors(params, 2 * Math.PI * refFreq), [params, refFreq]);
  const zMagAtRef = cabs(phRef.Z);
  const zAngAtRef = (carg(phRef.Z) * 180) / Math.PI;

  return (
    <LabPage id="circuits" doc={circuitsDoc} actions={<RecordActions experimentId="circuits" getSnapshot={getSnapshot} />}>
      <div className="lab-layout">
        {/* ======================== 左侧控制栏 ======================== */}
        <div className="lab-controls">
          <Panel
            title="电路拓扑与预设"
            tag={FILTER_LABELS[outMeta.kind]}
          >
            <div className="stack">
              <Segmented
                value={params.topology}
                options={TOPO_OPTIONS}
                onChange={handleTopologyChange}
                size="sm"
                testId="topo-select"
              />
              <Select
                label="输出观测节点 Vout"
                value={safeOut}
                options={OUTPUT_OPTIONS[params.topology].map((o) => ({ value: o.value, label: o.label }))}
                onChange={setOutputNode}
                testId="output-node"
              />
              <div className="ckt-damping-row" data-testid="damping-badge">
                <Badge tone={DAMPING_TONE[ch.damping]}>{DAMPING_LABELS[ch.damping]}</Badge>
                <span className="ckt-damping-meta">
                  {ch.order === 1 ? `τ = ${fmtSI(ch.tau, 's', 3)}` : `ζ = ${fmtNum(ch.zeta, 3)} · Q = ${fmtNum(ch.Q, 3)}`}
                </span>
              </div>
              <ControlGroup title="典型实验预设">
                <div className="ckt-presets">
                  {PRESETS.map((pr) => (
                    <button key={pr.label} type="button" className="ckt-chip" onClick={() => applyPreset(pr)}>
                      {pr.label}
                    </button>
                  ))}
                </div>
              </ControlGroup>
            </div>
          </Panel>

          <Panel title="元件参数 (对数调节)">
            <div className="stack">
              <Slider
                label="电阻 R"
                value={params.R === 0 ? 1 : params.R}
                min={1}
                max={100000}
                log
                unit={params.R === 0 ? 'Ω (无损)' : 'Ω'}
                format={(v) => (params.R === 0 ? '0' : fmtNum(v, 3))}
                disabled={params.R === 0}
                onChange={(R) => setParams((p) => ({ ...p, R }))}
                testId="slider-R"
              />
              {hasL(params.topology) && (
                <Slider
                  label="电感 L"
                  value={params.L}
                  min={1e-5}
                  max={1}
                  log
                  format={(v) => fmtSI(v, 'H', 3)}
                  onChange={(L) => setParams((p) => ({ ...p, L }))}
                  testId="slider-L"
                />
              )}
              {hasC(params.topology) && (
                <Slider
                  label="电容 C"
                  value={params.C}
                  min={1e-9}
                  max={1e-3}
                  log
                  format={(v) => fmtSI(v, 'F', 3)}
                  onChange={(C) => setParams((p) => ({ ...p, C }))}
                  testId="slider-C"
                />
              )}
              {isSecondOrder(params.topology) && (
                <div className="row">
                  <Button
                    variant="default"
                    className="small"
                    data-testid="btn-critical-R"
                    onClick={() => {
                      const rc = criticalR(params.topology, params.L, params.C);
                      setParams((p) => ({ ...p, R: Math.min(100000, Math.max(1, Number(rc.toPrecision(4)))) }));
                    }}
                  >
                    设为临界阻尼 ({fmtSI(criticalR(params.topology, params.L, params.C), 'Ω', 3)})
                  </Button>
                </div>
              )}
              {params.topology === 'rlc' && (
                <Toggle
                  label="无损 LC 模式 (R = 0 Ω)"
                  checked={params.R === 0}
                  onChange={(lossless) => {
                    if (lossless) {
                      setParams((p) => ({ ...p, R: 0 }));
                      setSource((s) => ({ ...s, type: 'step', on: false }));
                      setInitState([source.amp, 0]);
                      setRunMode('scroll');
                      setTimeView('energy');
                    } else {
                      setParams((p) => ({ ...p, R: 35 }));
                      setSource((s) => ({ ...s, on: true }));
                      setInitState([0, 0]);
                    }
                  }}
                  testId="toggle-lossless"
                />
              )}
            </div>
          </Panel>

          <Panel title="激励信号源">
            <div className="stack">
              <Select<SourceType>
                label="激励波形"
                value={source.type}
                options={SOURCE_LABELS}
                onChange={(type) => {
                  setSource((s) => ({ ...s, type, on: true }));
                  if (type !== 'step') setInitState([0, 0]);
                }}
                testId="source-type"
              />
              <Slider
                label={source.type === 'step' ? '阶跃幅值 E' : '信号峰值 A'}
                value={source.amp}
                min={0.5}
                max={20}
                step={0.5}
                unit="V"
                onChange={(amp) => setSource((s) => ({ ...s, amp }))}
                testId="slider-amp"
              />
              {source.type !== 'step' && (
                <>
                  <Slider
                    label="激励频率 f"
                    value={source.freq}
                    min={10}
                    max={100000}
                    log
                    format={(v) => fmtSI(v, 'Hz', 3)}
                    onChange={(freq) => setSource((s) => ({ ...s, freq }))}
                    testId="slider-freq"
                  />
                  {isSecondOrder(params.topology) && (
                    <Button
                      variant="default"
                      data-testid="btn-set-f0"
                      onClick={() => setSource((s) => ({ ...s, freq: Math.min(100000, Math.max(10, Number(ch.f0.toPrecision(4)))) }))}
                    >
                      对齐谐振频率 f₀ ({fmtSI(ch.f0, 'Hz', 3)})
                    </Button>
                  )}
                </>
              )}
              {(source.type === 'square' || source.type === 'pulse') && (
                <Slider
                  label="占空比 D"
                  value={Math.round(source.duty * 100)}
                  min={5}
                  max={95}
                  step={1}
                  unit="%"
                  onChange={(d) => setSource((s) => ({ ...s, duty: d / 100 }))}
                  testId="slider-duty"
                />
              )}
              {source.type === 'step' && (
                <Button variant={source.on ? 'primary' : 'default'} onClick={handleToggleStepSwitch} data-testid="btn-step-switch">
                  {source.on ? '开关 S：闭合充电（点击断开）' : '开关 S：短路放电（点击闭合）'}
                </Button>
              )}
            </div>
          </Panel>

          <Panel title="仿真控制">
            <div className="stack">
              <div className="ckt-sim-bar">
                <Button
                  variant={running ? 'default' : 'primary'}
                  icon={running ? 'pause' : 'play'}
                  onClick={() => setRunning((r) => !r)}
                  data-testid="btn-play"
                >
                  {running ? '暂停' : '运行'}
                </Button>
                <Button variant="default" icon="reset" onClick={() => handleReset()} data-testid="btn-reset">
                  重置触发
                </Button>
              </div>
              <Slider
                label="动画倍率"
                value={speed}
                min={0.1}
                max={4}
                step={0.1}
                unit="×"
                onChange={setSpeed}
                testId="slider-speed"
              />
              <Toggle label="叠加解析解虚线对照" checked={showAnalytic} onChange={setShowAnalytic} testId="toggle-analytic" />
              <Toggle
                label="连续滚动模式"
                checked={runMode === 'scroll'}
                onChange={(v) => setRunMode(v ? 'scroll' : 'auto')}
                testId="toggle-scroll"
              />
            </div>
          </Panel>
        </div>

        {/* ======================== 右侧主显示区 ======================== */}
        <div className="lab-main">
          {/* 顶部：动态电路原理图 + 正弦稳态旋转相量图 */}
          <div className="ckt-top-grid">
            <Panel
              title={`动态电路原理图 · ${TOPOLOGY_LABELS[params.topology]}`}
              subtitle={source.type === 'step' ? '点击开关 S 可切换充放电' : `当前激励：${SOURCE_LABELS[source.type]}`}
              actions={<Led on={running} tone="ok" label={running ? 'RUN' : 'HOLD'} />}
              pad={false}
            >
              <CircuitSchematic
                params={params}
                source={source}
                outputNode={safeOut}
                live={snap.live}
                particlePhase={snap.particlePhase}
                onToggleStepSwitch={handleToggleStepSwitch}
              />
            </Panel>

            <Panel
              title="正弦稳态相量图"
              subtitle={`|Z|=${fmtSI(zMagAtRef, 'Ω', 3)} ∠${zAngAtRef.toFixed(1)}°`}
              actions={
                <Button variant="ghost" className="small" onClick={() => setPhasorSpin((v) => !v)}>
                  {phasorSpin ? '静止' : '旋转'}
                </Button>
              }
              pad={false}
            >
              <PhasorDiagram
                params={params}
                outputNode={safeOut}
                amp={source.amp}
                freq={refFreq}
                angle={snap.phasorAngle}
              />
            </Panel>
          </div>

          {/* 仪器级数字读数栏 */}
          <div className="ckt-readout-section">
            <Readout
              label={ch.order === 1 ? '时间常数 τ' : '谐振频率 f₀'}
              value={ch.order === 1 ? fmtSI(ch.tau, 's', 4) : fmtSI(ch.f0, 'Hz', 4)}
              sub={ch.order === 1 ? `fc = ${fmtSI(ch.fc, 'Hz', 3)}` : `ω₀ = ${fmtSI(ch.w0, 'rad/s', 3)}`}
              tone="accent"
              testId="readout-tau-f0"
            />
            <Readout
              label={ch.order === 1 ? '一阶衰减 α' : '阻尼比 ζ / 品质因数 Q'}
              value={ch.order === 1 ? fmtSI(ch.alpha, '1/s', 3) : `ζ = ${fmtNum(ch.zeta, 3)}`}
              sub={ch.order === 1 ? DAMPING_LABELS[ch.damping] : `Q = ${ch.damping === 'lossless' ? '∞' : fmtNum(ch.Q, 3)} · ${DAMPING_LABELS[ch.damping]}`}
              tone={ch.damping === 'under' ? 'warn' : ch.damping === 'critical' ? 'ok' : 'ch1'}
              testId="readout-zeta-q"
            />
            <Readout
              label="带宽 BW / 超调 Mp"
              value={fmtSI(ch.bwHz, 'Hz', 3)}
              sub={
                ch.order === 2 && ch.overshoot > 0
                  ? `Mp ${(ch.overshoot * 100).toFixed(1)}%${stepStats ? ` (实测 ${(stepStats.overshoot * 100).toFixed(1)}%)` : ''}`
                  : `调节时间 ts ≈ ${fmtSI(ch.tSettle, 's', 3)}`
              }
              tone="ch2"
              testId="readout-bw-mp"
            />
            <Readout
              label={`有效值 ${outMeta.short} / I`}
              value={fmtSI(metrics.vOutRms, 'V', 3)}
              sub={`Irms = ${fmtSI(metrics.iRms, 'A', 3)}`}
              tone="ch3"
              testId="readout-rms"
            />
            <Readout
              label="正弦功率 P / S"
              value={`${fmtSI(metrics.pwr.P, 'W', 3)}`}
              sub={`Q=${fmtSI(metrics.pwr.Q, 'var', 2)} · PF=${metrics.pwr.pf.toFixed(3)}`}
              tone="ok"
              testId="readout-power"
            />
            <Readout
              label={`${snap.method.toUpperCase()} 数值误差`}
              value={metrics.maxErr < 1e-12 ? '< 1e-12' : metrics.maxErr.toExponential(2)}
              sub={`步长 h = ${fmtSI(snap.h, 's', 2)}`}
              tone={metrics.maxErr < 1e-4 ? 'ok' : 'warn'}
              testId="readout-err"
            />
          </div>

          {/* 时域仿真示波器面板 */}
          <Panel
            title="时域动态仿真波形"
            subtitle={`时间窗 Tw = ${fmtSI(Tw, 's', 3)} · 数值解与解析解实时对照`}
            actions={
              <div className="row">
                <span className="ckt-status-pill">
                  {snap.method.toUpperCase()} · {snap.series.t.length} pts
                </span>
                <Segmented value={timeView} options={TIME_VIEW_OPTIONS} onChange={setTimeView} size="sm" testId="time-view" />
              </div>
            }
          >
            <div className="screen-frame">
              <EChart option={timeOption} height={320} data-testid="chart-time" />
            </div>
          </Panel>

          {/* 频域分析：伯德图 + 阻抗曲线 */}
          <div className="ckt-freq-grid">
            <Panel
              title={`伯德图 · H(jω) = ${outMeta.short} / vs`}
              subtitle={
                freqData.cuts.length > 0
                  ? `−3 dB：${freqData.cuts.map((c) => fmtSI(c, 'Hz', 3)).join(' / ')}`
                  : `${FILTER_LABELS[outMeta.kind]}滤波特性`
              }
            >
              <EChart option={bodeOption} height={330} data-testid="chart-bode" />
            </Panel>

            <Panel
              title="输入阻抗特性 |Z|(f) 与 ∠Z(f)"
              subtitle={`f=${fmtSI(refFreq, 'Hz', 3)} 时 |Z|=${fmtSI(zMagAtRef, 'Ω', 3)}, cosφ=${metrics.pwr.pf.toFixed(3)}`}
            >
              <EChart option={impedanceOption} height={330} data-testid="chart-impedance" />
            </Panel>
          </div>
        </div>
      </div>
    </LabPage>
  );
}
