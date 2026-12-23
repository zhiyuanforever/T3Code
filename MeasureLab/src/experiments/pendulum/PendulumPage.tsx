import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart, type ChartOption } from '@/components/EChart';
import { axis, baseOption, fmtNum, line } from '@/components/chart';
import { Badge, Button, ControlGroup, Led, Panel, Readout, ReadoutGrid, Segmented, Slider, Toggle } from '@/components/ui';
import { useAnimationFrame, useParams } from '@/hooks';
import { useTheme } from '@/theme';
import type { Complex } from '@/lib/math/complex';
import type { RecordSnapshot } from '@/lib/data/store';
import {
  DEFAULT_PARAMS,
  energy,
  linearize,
  smallAnglePeriodLocked,
  wrapPi,
  type CartPoleParams,
} from '@/lib/physics/cartpole';
import {
  createSim,
  DEFAULT_PID,
  DEFAULT_SWING,
  pidClosedLoop,
  simStep,
  type CtrlConfig,
  type CtrlMode,
  type PidGains,
  type SimState,
  type SwingGains,
} from '@/lib/physics/controllers';
import { eigvals } from '@/lib/physics/linalg';
import { lqrDiag } from '@/lib/physics/lqr';
import { PendulumScene, type SceneView } from './PendulumScene';
import { pendulumDoc } from './pendulumDoc';
import './pendulum.css';

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;
const H_STEP = 0.001; // 固定 1 ms RK4 积分步长
const SAMPLE_DT = 0.02; // 50 Hz 历史采样
const WINDOW_SEC = 15; // 滚动窗口 15 s
const MAX_PTS = Math.round(WINDOW_SEC / SAMPLE_DT) + 1;

interface LqrWeights {
  qx: number;
  qxd: number;
  qth: number;
  qthd: number;
  r: number;
}

const DEFAULT_LQR: LqrWeights = { qx: 10, qxd: 1, qth: 100, qthd: 1, r: 0.1 };

interface HistBuf {
  t: number[];
  thDeg: number[];
  thdDeg: number[];
  x: number[];
  xd: number[];
  xRef: number[];
  F: number[];
  Fraw: number[];
  T: number[];
  V: number[];
  E: number[];
}

function emptyHist(): HistBuf {
  return { t: [], thDeg: [], thdDeg: [], x: [], xd: [], xRef: [], F: [], Fraw: [], T: [], V: [], E: [] };
}

function pushHist(h: HistBuf, sim: SimState, p: CartPoleParams, xRef: number) {
  const [x, xd, th, thd] = sim.s;
  const en = energy(p, sim.s);
  h.t.push(sim.t);
  h.thDeg.push(wrapPi(th) * DEG);
  h.thdDeg.push(thd * DEG);
  h.x.push(x);
  h.xd.push(xd);
  h.xRef.push(xRef);
  h.F.push(sim.u);
  h.Fraw.push(sim.uRaw);
  h.T.push(en.T);
  h.V.push(en.V);
  h.E.push(en.E);
  if (h.t.length > MAX_PTS) {
    h.t.shift();
    h.thDeg.shift();
    h.thdDeg.shift();
    h.x.shift();
    h.xd.shift();
    h.xRef.shift();
    h.F.shift();
    h.Fraw.shift();
    h.T.shift();
    h.V.shift();
    h.E.shift();
  }
}

function fmtPole(z: Complex): string {
  const re = Math.abs(z.re) < 1e-4 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-4 ? 0 : z.im;
  if (im === 0) return re.toFixed(3);
  return `${re.toFixed(3)} ${im >= 0 ? '+' : '−'} ${Math.abs(im).toFixed(3)}j`;
}

function sortPoles(poles: Complex[]): Complex[] {
  return poles.slice().sort((a, b) => b.re - a.re || Math.abs(b.im) - Math.abs(a.im));
}

const MODE_OPTIONS: { value: CtrlMode; label: string }[] = [
  { value: 'lqr', label: 'LQR' },
  { value: 'pid', label: '双环 PID' },
  { value: 'swingup', label: '能量起摆' },
  { value: 'free', label: '无控制' },
];

export default function PendulumPage() {
  const { palette } = useTheme();

  // 物理参数
  const [phys, setPhys, setPhysAll] = useParams<CartPoleParams>({ ...DEFAULT_PARAMS, cartLocked: false });
  // 控制器与交互参数
  const [mode, setMode] = useState<CtrlMode>('lqr');
  const [lqrW, setLqrW] = useParams<LqrWeights>(DEFAULT_LQR);
  const [pidG, setPidG] = useParams<PidGains>(DEFAULT_PID);
  const [swingG, setSwingG] = useParams<SwingGains>(DEFAULT_SWING);

  const [running, setRunning] = useState(true);
  const [theta0Deg, setTheta0Deg] = useState(15);
  const [xRef, setXRef] = useState(0);
  const [Fmax, setFmax] = useState(25);
  const [TsMs, setTsMs] = useState(5);
  const [wind, setWind] = useState(0);
  const [tipForce, setTipForce] = useState(8);
  const [kbdForce, setKbdForce] = useState(10);

  // 线性化、LQR 求解与极点分析
  const modelInfo = useMemo(() => {
    const { A, B } = linearize(phys);
    const openPoles = sortPoles(eigvals(A));
    let K = [0, 0, 0, 0];
    let residual = 0;
    let signIters = 0;
    let newtonIters = 0;
    let lqrErr: string | null = null;
    let lqrPoles: Complex[] = [];
    try {
      const res = lqrDiag(A, B, [lqrW.qx, lqrW.qxd, lqrW.qth, lqrW.qthd], lqrW.r);
      K = res.K[0];
      residual = res.residual;
      signIters = res.signIters;
      newtonIters = res.newtonIters;
      const Acl = A.map((row, i) => row.map((v, j) => v - B[i][0] * K[j]));
      lqrPoles = sortPoles(eigvals(Acl));
    } catch (e) {
      lqrErr = (e as Error).message;
    }
    let pidPoles: Complex[] = [];
    try {
      pidPoles = sortPoles(eigvals(pidClosedLoop(A, B, pidG)));
    } catch {
      pidPoles = [];
    }
    const T0Locked = smallAnglePeriodLocked(phys);
    return { openPoles, lqrPoles, pidPoles, K, residual, signIters, newtonIters, lqrErr, T0Locked };
  }, [phys, lqrW, pidG]);

  // 仿真可变引用（避免 60Hz 重渲染）
  const simRef = useRef<SimState>(createSim([0, 0, 15 * RAD, 0]));
  const histRef = useRef<HistBuf>(emptyHist());
  const accRef = useRef(0);
  const lastSampleRef = useRef(0);
  const e0Ref = useRef(energy(DEFAULT_PARAMS, [0, 0, 15 * RAD, 0]).E);
  const maxDriftRef = useRef(0);
  const tipPulseRef = useRef<{ force: number; rem: number }>({ force: 0, rem: 0 });
  const kbdDirRef = useRef(0);

  const viewRef = useRef<SceneView>({
    x: 0,
    th: 15 * RAD,
    F: 0,
    wind: 0,
    tip: 0,
    xRef: 0,
    showRef: true,
    L: DEFAULT_PARAMS.L,
  });

  // 最新参数引用供动画循环读取
  const cfgRef = useRef<{ phys: CartPoleParams; ctrl: CtrlConfig; Ts: number; wind: number; kbdForce: number }>({
    phys,
    ctrl: { mode, K: modelInfo.K, pid: pidG, swing: swingG, Fmax, xRef },
    Ts: TsMs / 1000,
    wind,
    kbdForce,
  });
  cfgRef.current = {
    phys,
    ctrl: { mode, K: modelInfo.K, pid: pidG, swing: swingG, Fmax, xRef },
    Ts: TsMs / 1000,
    wind,
    kbdForce,
  };

  // UI 节流快照状态（~25 Hz）
  const [tick, setTick] = useState(0);
  const lastUiRef = useRef(0);

  // 初始化记录首帧
  useEffect(() => {
    const s0 = [0, 0, theta0Deg * RAD, 0];
    simRef.current = createSim(s0);
    histRef.current = emptyHist();
    e0Ref.current = energy(phys, s0).E;
    maxDriftRef.current = 0;
    pushHist(histRef.current, simRef.current, phys, xRef);
    setTick((v) => v + 1);
    // 仅在首次挂载时初始化
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 键盘 ←/→ 控制小车推力
  useEffect(() => {
    const isInput = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onDown = (e: KeyboardEvent) => {
      if (isInput(e.target)) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        kbdDirRef.current = -1;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        kbdDirRef.current = 1;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && kbdDirRef.current === -1) kbdDirRef.current = 0;
      if (e.key === 'ArrowRight' && kbdDirRef.current === 1) kbdDirRef.current = 0;
    };
    const onBlur = () => {
      kbdDirRef.current = 0;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const resetSim = useCallback(
    (overrideDeg?: number, overridePhys?: CartPoleParams) => {
      const deg = overrideDeg ?? theta0Deg;
      const p = overridePhys ?? phys;
      const s0 = [0, 0, deg * RAD, 0];
      simRef.current = createSim(s0);
      histRef.current = emptyHist();
      accRef.current = 0;
      lastSampleRef.current = 0;
      tipPulseRef.current = { force: 0, rem: 0 };
      e0Ref.current = energy(p, s0).E;
      maxDriftRef.current = 0;
      pushHist(histRef.current, simRef.current, p, xRef);
      viewRef.current = {
        x: 0,
        th: deg * RAD,
        F: 0,
        wind,
        tip: 0,
        xRef,
        showRef: mode !== 'free' && !p.cartLocked,
        L: p.L,
      };
      setTick((v) => v + 1);
    },
    [theta0Deg, phys, xRef, wind, mode],
  );

  // 模式切换自动调整初始角
  const handleModeChange = (next: CtrlMode) => {
    setMode(next);
    if (next === 'swingup') {
      setTheta0Deg(180);
      resetSim(180);
    } else if ((next === 'lqr' || next === 'pid') && Math.abs(theta0Deg) > 45) {
      setTheta0Deg(15);
      resetSim(15);
    }
  };

  // 施加 0.1 s 顶端冲击扰动
  const triggerPush = (dir: -1 | 1) => {
    tipPulseRef.current = { force: dir * tipForce, rem: 0.1 };
    if (!running) setRunning(true);
  };

  // 实时物理积分循环
  useAnimationFrame((dt, now) => {
    const { phys: p, ctrl, Ts, wind: w, kbdForce: kf } = cfgRef.current;
    const sim = simRef.current;
    const safeDt = Math.max(0, dt);
    accRef.current += safeDt;
    let steps = 0;
    const maxSteps = 55;
    while (accRef.current >= H_STEP && steps < maxSteps) {
      let tip = 0;
      if (tipPulseRef.current.rem > 0) {
        tip = tipPulseRef.current.force;
        tipPulseRef.current.rem = Math.max(0, tipPulseRef.current.rem - H_STEP);
        if (tipPulseRef.current.rem <= 0) tipPulseRef.current.force = 0;
      }
      const manual = kbdDirRef.current * kf;
      simStep(sim, p, ctrl, H_STEP, Ts, { manual, wind: w, tip });
      accRef.current -= H_STEP;
      steps++;

      // 记录无阻尼无控制时的机械能相对漂移
      const en = energy(p, sim.s);
      const scale = Math.max(Math.abs(e0Ref.current), p.m * (p.L / 2) * p.g, 1e-6);
      const drift = Math.abs(en.E - e0Ref.current) / scale;
      if (drift > maxDriftRef.current) maxDriftRef.current = drift;

      if (sim.t - lastSampleRef.current >= SAMPLE_DT - 1e-6) {
        lastSampleRef.current = sim.t;
        pushHist(histRef.current, sim, p, ctrl.xRef);
      }
    }

    // 同步 3D 视图数据（60 Hz，不触发 React 重渲染）
    const manualNow = kbdDirRef.current * kf;
    const tipNow = tipPulseRef.current.rem > 0 ? tipPulseRef.current.force : 0;
    viewRef.current = {
      x: sim.s[0],
      th: sim.s[2],
      F: sim.u + manualNow,
      wind: w,
      tip: tipNow,
      xRef: ctrl.xRef,
      showRef: ctrl.mode !== 'free' && !p.cartLocked,
      L: p.L,
    };

    // 节流刷新 React UI 与图表 (~25 Hz)
    if (now - lastUiRef.current >= 40) {
      lastUiRef.current = now;
      setTick((v) => v + 1);
    }
  }, running);

  // 暂停时同步静态预览参数到 3D 场景
  useEffect(() => {
    if (!running) {
      const sim = simRef.current;
      viewRef.current = {
        x: sim.s[0],
        th: sim.s[2],
        F: sim.u,
        wind,
        tip: 0,
        xRef,
        showRef: mode !== 'free' && !phys.cartLocked,
        L: phys.L,
      };
    }
  }, [running, wind, xRef, mode, phys.L, phys.cartLocked, tick]);

  // 当前瞬时读数
  const sim = simRef.current;
  const hist = histRef.current;
  const curX = sim.s[0];
  const curXd = sim.s[1];
  const curThDeg = wrapPi(sim.s[2]) * DEG;
  const curThdDeg = sim.s[3] * DEG;
  const curF = sim.u + kbdDirRef.current * kbdForce;
  const curEn = energy(phys, sim.s);
  const isSaturated = Math.abs(sim.uRaw) > Fmax + 1e-6 && mode !== 'free';

  // 稳定状态判断
  const statusInfo = useMemo(() => {
    const absTh = Math.abs(curThDeg);
    if (mode === 'free') return { label: phys.cartLocked ? '物理摆自由振荡' : '自由摆动', tone: 'accent' as const };
    if (mode === 'swingup' && sim.ctrl.phase === 'swing') return { label: '能量起摆中', tone: 'warn' as const };
    if (absTh < 3 && Math.abs(curThdDeg) < 15) return { label: '竖直稳摆', tone: 'ok' as const };
    if (absTh < 25) return { label: '调节收敛中', tone: 'warn' as const };
    return { label: '大幅偏离 / 失稳', tone: 'danger' as const };
  }, [curThDeg, curThdDeg, mode, phys.cartLocked, sim.ctrl.phase]);

  const thTone = Math.abs(curThDeg) < 8 ? 'ok' : Math.abs(curThDeg) < 25 ? 'warn' : 'danger';

  // 当前有效闭环极点
  const closedPoles = mode === 'pid' ? modelInfo.pidPoles : mode === 'free' ? [] : modelInfo.lqrPoles;
  const closedStable = closedPoles.length > 0 && closedPoles.every((z) => z.re < 0);

  /* ----------------------------- ECharts 配置 ----------------------------- */

  // 1. 摆角 θ (°) & 小车位置 x (m) 滚动曲线
  const motionOption = useMemo<ChartOption>(() => {
    const base = baseOption(palette, { legend: true, grid: { left: 52, right: 52, top: 34, bottom: 38 } });
    const tArr = hist.t;
    const tEnd = tArr.length ? tArr[tArr.length - 1] : 0;
    const tMax = Math.max(4, tEnd);
    const tMin = Math.max(0, tMax - WINDOW_SEC);
    const thPts = tArr.map((t, i) => [t, hist.thDeg[i]]);
    const xPts = tArr.map((t, i) => [t, hist.x[i]]);
    const refPts = tArr.map((t, i) => [t, hist.xRef[i]]);
    return {
      ...base,
      xAxis: axis(palette, { name: 't (s)', min: tMin, max: tMax, nameGap: 24 }),
      yAxis: [
        axis(palette, { name: 'θ (°)', nameGap: 36, scale: true }),
        {
          ...axis(palette, { name: 'x (m)', min: -Math.max(1, phys.trackHalf), max: Math.max(1, phys.trackHalf), nameGap: 36 }),
          splitLine: { show: false },
        },
      ],
      series: [
        line('摆角 θ (°)', thPts, palette.series[0], { yAxisIndex: 0 }),
        line('小车位置 x (m)', xPts, palette.series[1], { yAxisIndex: 1 }),
        line('目标 x_ref (m)', refPts, palette.ok, { yAxisIndex: 1, lineStyle: { width: 1.3, type: 'dashed', color: palette.ok } }),
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, tick, phys.trackHalf]);

  // 2. 控制力 F (N) 滚动曲线
  const forceOption = useMemo<ChartOption>(() => {
    const base = baseOption(palette, { legend: true, grid: { left: 52, right: 20, top: 34, bottom: 38 } });
    const tArr = hist.t;
    const tEnd = tArr.length ? tArr[tArr.length - 1] : 0;
    const tMax = Math.max(4, tEnd);
    const tMin = Math.max(0, tMax - WINDOW_SEC);
    const fPts = tArr.map((t, i) => [t, hist.F[i]]);
    const fBound = Math.max(5, Math.ceil((Fmax * 1.15) / 5) * 5);
    return {
      ...base,
      xAxis: axis(palette, { name: 't (s)', min: tMin, max: tMax, nameGap: 24 }),
      yAxis: axis(palette, { name: 'F (N)', min: -fBound, max: fBound, nameGap: 36 }),
      series: [
        {
          ...line('控制力 F (N)', fPts, palette.series[2]),
          areaStyle: { color: palette.series[2], opacity: 0.12 },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: palette.danger, width: 1, opacity: 0.65 },
            data: [
              { yAxis: Fmax, name: `+Fmax`, label: { position: 'insideEndTop', color: palette.textMute, fontSize: 10, formatter: '{b}' } },
              { yAxis: -Fmax, name: `−Fmax`, label: { position: 'insideEndBottom', color: palette.textMute, fontSize: 10, formatter: '{b}' } },
            ],
          },
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, tick, Fmax]);

  // 3. 相平面图 (θ, θ̇)
  const phaseOption = useMemo<ChartOption>(() => {
    const base = baseOption(palette, { legend: false, grid: { left: 56, right: 20, top: 20, bottom: 40 } });
    const pts = hist.thDeg.map((th, i) => [th, hist.thdDeg[i]]);
    const lastPt = pts.length ? [pts[pts.length - 1]] : [];
    return {
      ...base,
      tooltip: { ...base.tooltip, trigger: 'item' },
      xAxis: axis(palette, { name: '摆角 θ (°)', scale: true, nameGap: 26 }),
      yAxis: axis(palette, { name: '角速度 θ̇ (°/s)', scale: true, nameGap: 40 }),
      series: [
        line('相轨迹', pts, palette.accent, { sampling: undefined, lineStyle: { width: 1.5, color: palette.accent } }),
        {
          name: '当前状态',
          type: 'scatter',
          data: lastPt,
          symbolSize: 8,
          itemStyle: { color: palette.warn, borderColor: palette.panel, borderWidth: 1.5 },
          z: 5,
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, tick]);

  // 4. 机械能曲线（动能 T、势能 V、总能量 E）
  const energyOption = useMemo<ChartOption>(() => {
    const base = baseOption(palette, { legend: true, grid: { left: 54, right: 20, top: 34, bottom: 38 } });
    const tArr = hist.t;
    const tEnd = tArr.length ? tArr[tArr.length - 1] : 0;
    const tMax = Math.max(4, tEnd);
    const tMin = Math.max(0, tMax - WINDOW_SEC);
    return {
      ...base,
      xAxis: axis(palette, { name: 't (s)', min: tMin, max: tMax, nameGap: 24 }),
      yAxis: axis(palette, { name: '能量 (J)', scale: true, nameGap: 38 }),
      series: [
        line('动能 T', tArr.map((t, i) => [t, hist.T[i]]), palette.series[1]),
        line('势能 V', tArr.map((t, i) => [t, hist.V[i]]), palette.series[3]),
        line('总能量 E', tArr.map((t, i) => [t, hist.E[i]]), palette.series[0], { lineStyle: { width: 2, color: palette.series[0] } }),
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, tick]);

  // 5. s 复平面开环/闭环极点图
  const poleOption = useMemo<ChartOption>(() => {
    const base = baseOption(palette, { legend: true, grid: { left: 52, right: 20, top: 34, bottom: 38 } });
    const openData = modelInfo.openPoles.map((z) => [z.re, z.im]);
    const closedData = closedPoles.map((z) => [z.re, z.im]);
    return {
      ...base,
      tooltip: {
        ...base.tooltip,
        trigger: 'item',
        formatter: (params: { seriesName: string; value: number[] }) => {
          const [re, im] = params.value;
          return `${params.seriesName}<br/>${re.toFixed(3)} ${im >= 0 ? '+' : '−'} ${Math.abs(im).toFixed(3)}j`;
        },
      },
      xAxis: axis(palette, { name: 'Re(s)', scale: true, nameGap: 24 }),
      yAxis: axis(palette, { name: 'Im(s)', scale: true, nameGap: 36 }),
      series: [
        {
          name: '开环极点',
          type: 'scatter',
          symbol: 'path://M-5,-5L5,5M5,-5L-5,5',
          symbolSize: 10,
          data: openData,
          itemStyle: { color: palette.danger, borderColor: palette.danger, borderWidth: 1.8 },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { type: 'dashed', color: palette.textMute, width: 1 },
            label: { show: false },
            data: [{ xAxis: 0 }, { yAxis: 0 }],
          },
        },
        ...(closedData.length
          ? [
              {
                name: mode === 'pid' ? 'PID 闭环极点' : 'LQR 闭环极点',
                type: 'scatter',
                symbol: 'circle',
                symbolSize: 9,
                data: closedData,
                itemStyle: { color: closedStable ? palette.ok : palette.warn },
              },
            ]
          : []),
      ],
    };
  }, [palette, modelInfo.openPoles, closedPoles, mode, closedStable]);

  // 实验记录快照（保存轨迹、物理参数与 LQR 增益 K）
  const getSnapshot = useCallback((): RecordSnapshot => {
    const h = histRef.current;
    const s = simRef.current;
    const en = energy(phys, s.s);
    const rows = h.t.map((t, i) => [
      Number(t.toFixed(4)),
      Number(h.thDeg[i].toFixed(3)),
      Number(h.thdDeg[i].toFixed(3)),
      Number(h.x[i].toFixed(4)),
      Number(h.xd[i].toFixed(4)),
      Number(h.F[i].toFixed(3)),
      Number(h.T[i].toFixed(5)),
      Number(h.V[i].toFixed(5)),
      Number(h.E[i].toFixed(5)),
    ]);
    return {
      params: {
        控制模式: mode,
        'M (kg)': phys.M,
        'm (kg)': phys.m,
        'L (m)': phys.L,
        'g (m/s²)': phys.g,
        'b (N·s/m)': phys.b,
        'c (N·m·s/rad)': phys.c,
        '轨道半长 (m)': phys.trackHalf,
        恢复系数: phys.restitution,
        锁定小车: phys.cartLocked ? '是' : '否',
        'F_max (N)': Fmax,
        'T_s (ms)': TsMs,
        'x_ref (m)': xRef,
        'θ₀ (°)': theta0Deg,
        '风力 (N)': wind,
        'Q_diag': `[${lqrW.qx}, ${lqrW.qxd}, ${lqrW.qth}, ${lqrW.qthd}]`,
        R: lqrW.r,
        LQR增益K: `[${modelInfo.K.map((v) => v.toFixed(4)).join(', ')}]`,
      },
      metrics: {
        '仿真时刻 t (s)': Number(s.t.toFixed(3)),
        '当前摆角 θ (°)': Number((wrapPi(s.s[2]) * DEG).toFixed(3)),
        '当前位置 x (m)': Number(s.s[0].toFixed(4)),
        '控制力 F (N)': Number(s.u.toFixed(3)),
        '总机械能 E (J)': Number(en.E.toFixed(5)),
        最大能量漂移: Number(maxDriftRef.current.toExponential(2)),
        限位撞击次数: s.hits,
        K1: Number(modelInfo.K[0].toFixed(4)),
        K2: Number(modelInfo.K[1].toFixed(4)),
        K3: Number(modelInfo.K[2].toFixed(4)),
        K4: Number(modelInfo.K[3].toFixed(4)),
      },
      series: [
        {
          name: '倒立摆仿真轨迹',
          columns: ['t (s)', 'θ (°)', 'θ̇ (°/s)', 'x (m)', 'ẋ (m/s)', 'F (N)', 'T (J)', 'V (J)', 'E (J)'],
          rows,
        },
      ],
    };
  }, [phys, mode, Fmax, TsMs, xRef, theta0Deg, wind, lqrW, modelInfo.K]);

  const applyZeroDamping = () => {
    const next: CartPoleParams = { ...phys, b: 0, c: 0 };
    setPhysAll(next);
    setMode('free');
    setTheta0Deg(30);
    resetSim(30, next);
  };

  const resetAllParams = () => {
    const next: CartPoleParams = { ...DEFAULT_PARAMS, cartLocked: false };
    setPhysAll(next);
    setLqrW('qx', DEFAULT_LQR.qx);
    setLqrW('qxd', DEFAULT_LQR.qxd);
    setLqrW('qth', DEFAULT_LQR.qth);
    setLqrW('qthd', DEFAULT_LQR.qthd);
    setLqrW('r', DEFAULT_LQR.r);
    setFmax(25);
    setTsMs(5);
    setWind(0);
    setXRef(0);
    setTheta0Deg(15);
    resetSim(15, next);
  };

  const xRefLim = Math.max(0.2, Number((phys.trackHalf - 0.15).toFixed(2)));

  return (
    <LabPage id="pendulum" doc={pendulumDoc} actions={<RecordActions experimentId="pendulum" getSnapshot={getSnapshot} />}>
      <div className="lab-layout">
        {/* =========================== 左侧控制栏 =========================== */}
        <div className="lab-controls">
          <Panel title="仿真控制" tag={running ? <Led on tone="ok" label="RUN" /> : <Led on={false} tone="warn" label="PAUSE" />}>
            <div className="pdl-btn-row">
              <Button
                variant={running ? 'default' : 'primary'}
                icon={running ? 'pause' : 'play'}
                onClick={() => setRunning((r) => !r)}
                data-testid="pdl-toggle-run"
              >
                {running ? '暂停' : '开始'}
              </Button>
              <Button icon="reset" onClick={() => resetSim()} data-testid="pdl-reset">
                复位
              </Button>
            </div>
            <div className="stack" style={{ marginTop: 10 }}>
              <Slider
                label="初始摆角 θ₀"
                value={theta0Deg}
                min={-180}
                max={180}
                step={1}
                unit="°"
                testId="pdl-theta0"
                onChange={(v) => {
                  setTheta0Deg(v);
                  resetSim(v);
                }}
              />
              <Slider
                label="目标位置 x_ref"
                value={Math.max(-xRefLim, Math.min(xRefLim, xRef))}
                min={-xRefLim}
                max={xRefLim}
                step={0.05}
                unit="m"
                disabled={mode === 'free' || !!phys.cartLocked}
                testId="pdl-xref"
                onChange={setXRef}
              />
            </div>
          </Panel>

          <Panel title="控制器设置" className="pdl-mode">
            <Segmented value={mode} options={MODE_OPTIONS} size="sm" onChange={handleModeChange} testId="pdl-mode" />
            <div className="stack" style={{ marginTop: 10 }}>
              <Slider label="力饱和 F_max" value={Fmax} min={2} max={60} step={1} unit="N" disabled={mode === 'free'} testId="pdl-fmax" onChange={setFmax} />
              <Slider label="控制周期 T_s" value={TsMs} min={1} max={50} step={1} unit="ms" disabled={mode === 'free'} testId="pdl-ts" onChange={setTsMs} />
            </div>

            {(mode === 'lqr' || mode === 'swingup') && (
              <ControlGroup title={mode === 'swingup' ? '稳摆阶段 LQR 权重' : 'LQR 权重 (Q, R)'}>
                <Slider label="位置权重 q_x" value={lqrW.qx} min={0.01} max={1000} log testId="pdl-qx" onChange={(v) => setLqrW('qx', v)} />
                <Slider label="速度权重 q_ẋ" value={lqrW.qxd} min={0.01} max={1000} log testId="pdl-qxd" onChange={(v) => setLqrW('qxd', v)} />
                <Slider label="摆角权重 q_θ" value={lqrW.qth} min={0.01} max={1000} log testId="pdl-qth" onChange={(v) => setLqrW('qth', v)} />
                <Slider label="角速权重 q_θ̇" value={lqrW.qthd} min={0.01} max={1000} log testId="pdl-qthd" onChange={(v) => setLqrW('qthd', v)} />
                <Slider label="控制代价 R" value={lqrW.r} min={0.01} max={100} log testId="pdl-r" onChange={(v) => setLqrW('r', v)} />
                {modelInfo.lqrErr ? (
                  <div className="hint" style={{ color: 'var(--danger)' }}>
                    {modelInfo.lqrErr}
                  </div>
                ) : (
                  <>
                    <div className="pdl-kvec" data-testid="pdl-kvec">
                      {(['K₁(x)', 'K₂(ẋ)', 'K₃(θ)', 'K₄(θ̇)'] as const).map((lbl, i) => (
                        <div key={lbl}>
                          <small>{lbl}</small>
                          <b>{modelInfo.K[i].toFixed(2)}</b>
                        </div>
                      ))}
                    </div>
                    <div className="pdl-meta">
                      <span>残差 {modelInfo.residual.toExponential(1)}</span>
                      <span>Sign {modelInfo.signIters} / Kleinman {modelInfo.newtonIters}</span>
                    </div>
                  </>
                )}
              </ControlGroup>
            )}

            {mode === 'pid' && (
              <ControlGroup title="双环 PID 参数">
                <Slider label="摆角比例 K_pθ" value={pidG.kpTh} min={5} max={200} step={1} unit="N/rad" testId="pdl-kpth" onChange={(v) => setPidG('kpTh', v)} />
                <Slider label="摆角积分 K_iθ" value={pidG.kiTh} min={0} max={100} step={1} unit="N/rad·s" testId="pdl-kith" onChange={(v) => setPidG('kiTh', v)} />
                <Slider label="摆角微分 K_dθ" value={pidG.kdTh} min={0} max={40} step={0.5} unit="N·s/rad" testId="pdl-kdth" onChange={(v) => setPidG('kdTh', v)} />
                <Slider label="位置比例 K_px" value={pidG.kpX} min={0} max={0.5} step={0.01} unit="rad/m" testId="pdl-kpx" onChange={(v) => setPidG('kpX', v)} />
                <Slider label="位置微分 K_dx" value={pidG.kdX} min={0} max={0.5} step={0.01} unit="rad·s/m" testId="pdl-kdx" onChange={(v) => setPidG('kdX', v)} />
                <Slider
                  label="角设定限幅 θ_ref"
                  value={Math.round(pidG.thRefMax * DEG)}
                  min={2}
                  max={25}
                  step={1}
                  unit="°"
                  onChange={(v) => setPidG('thRefMax', v * RAD)}
                />
              </ControlGroup>
            )}

            {mode === 'swingup' && (
              <ControlGroup title="能量起摆参数">
                <Slider label="能量增益 k_E" value={swingG.kE} min={0.1} max={3} step={0.05} testId="pdl-ke" onChange={(v) => setSwingG('kE', v)} />
                <Slider label="起摆加速度 a_max" value={swingG.aMax} min={1} max={10} step={0.2} unit="m/s²" onChange={(v) => setSwingG('aMax', v)} />
                <Slider
                  label="切换角 θ_sw"
                  value={Math.round(swingG.switchAngle * DEG)}
                  min={5}
                  max={45}
                  step={1}
                  unit="°"
                  onChange={(v) => setSwingG('switchAngle', v * RAD)}
                />
                <Slider label="回中比例 k_x" value={swingG.kx} min={0} max={5} step={0.1} onChange={(v) => setSwingG('kx', v)} />
                <Slider label="回中阻尼 k_v" value={swingG.kv} min={0} max={5} step={0.1} onChange={(v) => setSwingG('kv', v)} />
              </ControlGroup>
            )}

            {mode === 'free' && (
              <ControlGroup title="自由摆实验快捷操作">
                <Button onClick={applyZeroDamping} style={{ width: '100%', justifyContent: 'center' }} data-testid="pdl-zero-damp">
                  置零阻尼验证能量守恒 (b=0, c=0)
                </Button>
                <div className="pdl-meta">
                  <span>理论锁定周期 T₀ = {modelInfo.T0Locked.toFixed(4)} s</span>
                </div>
              </ControlGroup>
            )}
          </Panel>

          <Panel title="外部扰动">
            <div className="pdl-btn-row">
              <Button onClick={() => triggerPush(-1)} data-testid="pdl-push-left">
                ← 向左推一下
              </Button>
              <Button onClick={() => triggerPush(1)} data-testid="pdl-push-right">
                向右推一下 →
              </Button>
            </div>
            <div className="stack" style={{ marginTop: 10 }}>
              <Slider label="冲击力 F_p (0.1s)" value={tipForce} min={0} max={30} step={0.5} unit="N" testId="pdl-tip-force" onChange={setTipForce} />
              <Slider label="持续风力 F_w" value={wind} min={-5} max={5} step={0.1} unit="N" testId="pdl-wind" onChange={setWind} />
              <Slider label="键盘推力 F_k" value={kbdForce} min={0} max={20} step={1} unit="N" onChange={setKbdForce} />
            </div>
            <div className="pdl-kbd-hint hint">
              <span>按住</span>
              <span className="kbd">←</span>
              <span className="kbd">→</span>
              <span>直接向小车施加水平推力</span>
            </div>
          </Panel>

          <Panel
            title="物理参数"
            actions={
              <Button variant="ghost" onClick={resetAllParams} style={{ padding: '2px 8px', fontSize: 12 }}>
                默认
              </Button>
            }
          >
            <div className="stack">
              <Slider label="小车质量 M" value={phys.M} min={0.2} max={5} step={0.1} unit="kg" testId="pdl-M" onChange={(v) => setPhys('M', v)} />
              <Slider label="摆杆质量 m" value={phys.m} min={0.05} max={2} step={0.05} unit="kg" testId="pdl-m" onChange={(v) => setPhys('m', v)} />
              <Slider label="摆杆全长 L" value={phys.L} min={0.2} max={1.2} step={0.05} unit="m" testId="pdl-L" onChange={(v) => setPhys('L', v)} />
              <Slider label="重力加速度 g" value={phys.g} min={1} max={25} step={0.01} unit="m/s²" testId="pdl-g" onChange={(v) => setPhys('g', v)} />
              <Slider label="小车摩擦 b" value={phys.b} min={0} max={3} step={0.02} unit="N·s/m" testId="pdl-b" onChange={(v) => setPhys('b', v)} />
              <Slider label="摆轴阻尼 c" value={phys.c} min={0} max={0.05} step={0.001} unit="N·m·s/rad" testId="pdl-c" onChange={(v) => setPhys('c', v)} />
              <Slider label="轨道半长 X_max" value={phys.trackHalf} min={0.4} max={1.0} step={0.05} unit="m" testId="pdl-track" onChange={(v) => setPhys('trackHalf', v)} />
              <Slider label="碰撞恢复系数 e" value={phys.restitution} min={0} max={1} step={0.05} onChange={(v) => setPhys('restitution', v)} />
              <Toggle
                label="锁定小车（物理摆周期实验）"
                checked={!!phys.cartLocked}
                testId="pdl-lock-cart"
                onChange={(v) => {
                  const next = { ...phys, cartLocked: v };
                  setPhysAll(next);
                  resetSim(undefined, next);
                }}
              />
            </div>
          </Panel>
        </div>

        {/* =========================== 右侧主展示区 =========================== */}
        <div className="lab-main">
          {/* 三维倒立摆实时视图 */}
          <Panel
            title="三维倒立摆实验台"
            subtitle={`RK4 固定步长 1 ms · 轨道 ±${phys.trackHalf.toFixed(2)} m`}
            tag={<Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>}
            pad={false}
          >
            <div className="pdl-scene-wrap">
              <div className="pdl-hud">
                <div className="pdl-hud-group">
                  <span className="pdl-chip">
                    t <b>{sim.t.toFixed(2)} s</b>
                  </span>
                  <span className={`pdl-chip ${thTone}`}>
                    θ <b>{curThDeg.toFixed(2)}°</b>
                  </span>
                  <span className="pdl-chip">
                    x <b>{curX.toFixed(3)} m</b>
                  </span>
                  <span className={`pdl-chip ${isSaturated ? 'warn' : 'accent'}`}>
                    F <b>{curF.toFixed(2)} N</b>
                  </span>
                </div>
                <div className="pdl-hud-group">
                  {mode === 'swingup' && (
                    <span className={`pdl-chip ${sim.ctrl.phase === 'balance' ? 'ok' : 'warn'}`}>
                      阶段 <b>{sim.ctrl.phase === 'balance' ? 'LQR 稳摆' : '能量起摆'}</b>
                    </span>
                  )}
                  {sim.hits > 0 && (
                    <span className="pdl-chip danger">
                      限位撞击 <b>{sim.hits}</b>
                    </span>
                  )}
                </div>
              </div>
              <PendulumScene viewRef={viewRef} palette={palette} height={400} />
              <div className="pdl-foot">
                <span>拖拽旋转视角 · 滚轮缩放 · 右键平移</span>
                <span>按住 ← / → 施加小车推力 · 橙箭头=推力 / 红箭头=冲击 / 蓝箭头=风力</span>
              </div>
            </div>
          </Panel>

          {/* 实时数字读数 */}
          <ReadoutGrid cols={5}>
            <Readout
              label="摆角 θ"
              value={curThDeg.toFixed(2)}
              unit="°"
              tone={thTone}
              sub={`θ̇ = ${curThdDeg.toFixed(1)} °/s`}
              testId="pdl-readout-theta"
            />
            <Readout
              label="小车位置 x"
              value={curX.toFixed(3)}
              unit="m"
              tone="ch2"
              sub={`ẋ = ${curXd.toFixed(2)} m/s · 目标 ${xRef.toFixed(2)}`}
              testId="pdl-readout-x"
            />
            <Readout
              label="控制力 F"
              value={curF.toFixed(2)}
              unit="N"
              tone={isSaturated ? 'warn' : 'ch3'}
              sub={isSaturated ? `已饱和 (±${Fmax} N)` : `限幅 ±${Fmax} N`}
              testId="pdl-readout-f"
            />
            <Readout
              label="总机械能 E"
              value={fmtNum(curEn.E, 4)}
              unit="J"
              tone="ch1"
              sub={
                mode === 'free' && phys.b === 0 && phys.c === 0
                  ? `漂移 ${maxDriftRef.current.toExponential(1)}`
                  : `T ${curEn.T.toFixed(3)} / V ${curEn.V.toFixed(3)}`
              }
              testId="pdl-readout-energy"
            />
            <Readout
              label="稳定状态"
              value={statusInfo.label}
              tone={statusInfo.tone}
              sub={mode === 'free' ? `锁定周期 T₀=${modelInfo.T0Locked.toFixed(3)}s` : `采样 Ts=${TsMs}ms · 撞击 ${sim.hits}`}
              testId="pdl-readout-status"
            />
          </ReadoutGrid>

          {/* 实时滚动曲线：摆角/位置 + 控制力 */}
          <div className="grid-2">
            <Panel title="摆角 θ 与小车位置 x" subtitle={`最近 ${WINDOW_SEC} s`}>
              <EChart option={motionOption} height={240} data-testid="pdl-chart-motion" />
            </Panel>
            <Panel title="控制力 F (N)" subtitle={isSaturated ? '输出饱和' : '零阶保持输出'}>
              <EChart option={forceOption} height={240} data-testid="pdl-chart-force" />
            </Panel>
          </div>

          {/* 相平面图 + 能量曲线 */}
          <div className="grid-2">
            <Panel title="相平面图 (θ, θ̇)" subtitle="状态演化轨迹">
              <EChart option={phaseOption} height={240} data-testid="pdl-chart-phase" />
            </Panel>
            <Panel title="系统机械能曲线" subtitle="动能 T · 势能 V · 总能量 E">
              <EChart option={energyOption} height={240} data-testid="pdl-chart-energy" />
            </Panel>
          </div>

          {/* 开环与闭环极点分析 */}
          <Panel
            title="线性化系统极点分析"
            subtitle="竖直平衡点 θ = 0 线性化 (A, B)"
            tag={
              mode === 'free' ? (
                <Badge tone="danger">开环不稳定</Badge>
              ) : (
                <Badge tone={closedStable ? 'ok' : 'danger'}>{closedStable ? '闭环稳定' : '闭环不稳定'}</Badge>
              )
            }
          >
            <div className="grid-2">
              <EChart option={poleOption} height={220} data-testid="pdl-chart-poles" />
              <div className="pdl-poles" data-testid="pdl-poles-list">
                <div>
                  <h5>开环极点 eig(A)</h5>
                  <ul>
                    {modelInfo.openPoles.map((z, i) => (
                      <li key={i} className={z.re > 1e-6 ? 'unstable' : z.re < -1e-6 ? 'stable' : ''}>
                        p{i + 1} = {fmtPole(z)}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h5>{mode === 'pid' ? 'PID 闭环极点 (5 阶)' : mode === 'free' ? '闭环极点（无控制）' : 'LQR 闭环极点 eig(A−BK)'}</h5>
                  {closedPoles.length > 0 ? (
                    <ul>
                      {closedPoles.map((z, i) => (
                        <li key={i} className={z.re >= 0 ? 'unstable' : 'stable'}>
                          λ{i + 1} = {fmtPole(z)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="hint">当前为无控制模式，系统仅受开环动力学支配。</div>
                  )}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </LabPage>
  );
}
