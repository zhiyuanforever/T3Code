import { useCallback, useMemo, useRef, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtAxis, fmtNum, fmtSI, line } from '@/components/chart';
import { Badge, Button, ControlGroup, Led, Panel, Readout, ReadoutGrid, Segmented, Slider, Toggle } from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import {
  aliasFrequency,
  butterworthMag,
  evalSignal,
  filterComponents,
  imageFrequencies,
  isInvertedZone,
  lsb,
  nyquistZone,
  quantizeArray,
  RECON_LABELS,
  reconstruct,
  rmsDiff,
  sqnrMeasured,
  sqnrTheory,
  sqnrTheoryForPower,
  type ReconMethod,
  type SineComponent,
} from '@/lib/spectral/sampling';
import type { RecordSnapshot } from '@/lib/data/store';
import { samplingDoc } from './doc';
import './sampling.css';

type QuantChartView = 'error' | 'sqnr';

export default function SamplingPage() {
  const { palette } = useTheme();

  // 输入信号参数
  const [f1, setF1] = useState(850);
  const [a1, setA1] = useState(1.0);
  const [ph1Deg, setPh1Deg] = useState(0);
  const [useSecond, setUseSecond] = useState(false);
  const [f2, setF2] = useState(820);
  const [a2, setA2] = useState(0.6);

  // 采样与抗混叠滤波器
  const [fs, setFs] = useState(1000);
  const [aafOn, setAafOn] = useState(false);
  const [aafFc, setAafFc] = useState(450);
  const [aafOrder, setAafOrder] = useState(4);

  // 重建与 ADC 量化
  const [reconMethod, setReconMethod] = useState<ReconMethod>('sinc');
  const [quantOn, setQuantOn] = useState(true);
  const [bits, setBits] = useState(6);
  const [vref, setVref] = useState(1.2);
  const [showAliasOverlay, setShowAliasOverlay] = useState(true);
  const [quantView, setQuantView] = useState<QuantChartView>('error');

  // 实时动画状态
  const [running, setRunning] = useState(false);
  const [animSpeed, setAnimSpeed] = useState(0.6);
  const [tOffset, setTOffset] = useState(0);
  const animRef = useRef({ t: 0, acc: 0 });

  useAnimationFrame(
    (dt) => {
      const s = animRef.current;
      // 观测窗口 20 ms，每秒推进 ~8 ms * speed
      s.t += dt * 0.008 * animSpeed;
      s.acc += dt;
      if (s.acc >= 0.04) {
        s.acc = 0;
        setTOffset(s.t);
      }
    },
    running,
  );

  // 快捷预设
  const applyPreset = useCallback((kind: 'alias' | 'critical' | 'normal' | 'aaf') => {
    if (kind === 'alias') {
      setF1(850);
      setA1(1.0);
      setPh1Deg(0);
      setUseSecond(false);
      setFs(1000);
      setAafOn(false);
      setReconMethod('sinc');
      setShowAliasOverlay(true);
    } else if (kind === 'critical') {
      setF1(500);
      setA1(1.0);
      setPh1Deg(45);
      setUseSecond(false);
      setFs(1000);
      setAafOn(false);
      setReconMethod('sinc');
    } else if (kind === 'normal') {
      setF1(120);
      setA1(1.0);
      setPh1Deg(0);
      setUseSecond(false);
      setFs(1000);
      setAafOn(false);
      setReconMethod('sinc');
    } else if (kind === 'aaf') {
      setF1(150);
      setA1(0.8);
      setPh1Deg(0);
      setUseSecond(true);
      setF2(820);
      setA2(0.6);
      setFs(1000);
      setAafFc(420);
      setAafOrder(4);
      setAafOn(true);
      setReconMethod('sinc');
    }
  }, []);

  // 构造原始分量与经抗混叠滤波后的分量
  const rawComps: SineComponent[] = useMemo(() => {
    const list: SineComponent[] = [{ freq: f1, amp: a1, phase: (ph1Deg * Math.PI) / 180 }];
    if (useSecond && a2 > 0) list.push({ freq: f2, amp: a2, phase: 0 });
    return list;
  }, [f1, a1, ph1Deg, useSecond, f2, a2]);

  const effectiveComps: SineComponent[] = useMemo(() => {
    return aafOn ? filterComponents(rawComps, aafFc, aafOrder) : rawComps;
  }, [rawComps, aafOn, aafFc, aafOrder]);

  // 混叠分析
  const fNyq = fs / 2;
  const f1Alias = aliasFrequency(f1, fs);
  const f1Zone = nyquistZone(f1, fs);
  const f1Inverted = isInvertedZone(f1, fs);
  const maxFreq = useSecond && a2 > 0 ? Math.max(f1, f2) : f1;
  const isAliased = maxFreq > fNyq + 1e-6;
  const isCritical = !isAliased && Math.abs(maxFreq - fNyq) < 1e-3;

  // 时域采样、量化与三种重建计算
  const sim = useMemo(() => {
    const winSec = Math.min(0.05, Math.max(0.012, 4 / Math.max(80, Math.min(f1, fs / 2))));
    const Ts = 1 / fs;
    // 两侧多采 60 点用于 sinc 截断边界精度
    const pad = 60;
    const kMin = Math.floor(tOffset / Ts) - pad;
    const kMax = Math.ceil((tOffset + winSec) / Ts) + pad;
    const M = kMax - kMin + 1;
    const tStart = kMin * Ts;

    const sampleTimes = new Float64Array(M);
    const sampleRaw = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const tk = tStart + i * Ts;
      sampleTimes[i] = tk;
      sampleRaw[i] = evalSignal(effectiveComps, tk);
    }
    const sampleQuant = quantOn ? quantizeArray(sampleRaw, bits, vref) : sampleRaw;

    // 连续观测网格（600 点）
    const gridN = 600;
    const tGrid = new Float64Array(gridN);
    const yOrig = new Float64Array(gridN);
    const yFilt = new Float64Array(gridN);
    const yAlias = new Float64Array(gridN);
    const aliasPhase = f1Inverted ? Math.PI - (ph1Deg * Math.PI) / 180 : (ph1Deg * Math.PI) / 180;
    const a1Eff = effectiveComps[0].amp;
    const ph1Eff = effectiveComps[0].phase ?? 0;
    const aliasPhaseEff = f1Inverted ? Math.PI - ph1Eff : ph1Eff;

    for (let i = 0; i < gridN; i++) {
      const ti = tOffset + (winSec * i) / (gridN - 1);
      tGrid[i] = ti;
      yOrig[i] = evalSignal(rawComps, ti);
      yFilt[i] = evalSignal(effectiveComps, ti);
      // 单音混叠参考波
      yAlias[i] = a1Eff * Math.sin(2 * Math.PI * f1Alias * ti + (aafOn ? aliasPhaseEff : aliasPhase));
    }

    const reconZoh = reconstruct(sampleQuant, tStart, Ts, tGrid, 'zoh');
    const reconLin = reconstruct(sampleQuant, tStart, Ts, tGrid, 'linear');
    const reconSinc = reconstruct(sampleQuant, tStart, Ts, tGrid, 'sinc');

    const reconCur = reconMethod === 'zoh' ? reconZoh : reconMethod === 'linear' ? reconLin : reconSinc;
    const rmsZoh = rmsDiff(reconZoh, yFilt);
    const rmsLin = rmsDiff(reconLin, yFilt);
    const rmsSinc = rmsDiff(reconSinc, yFilt);
    const rmsCur = reconMethod === 'zoh' ? rmsZoh : reconMethod === 'linear' ? rmsLin : rmsSinc;

    // 信号 RMS，用于相对误差计算
    let s2 = 0;
    for (let i = 0; i < gridN; i++) s2 += yFilt[i] * yFilt[i];
    const sigRms = Math.sqrt(s2 / gridN);

    // 窗口内的离散采样点
    const visSamples: { tMs: number; t: number; raw: number; q: number; err: number }[] = [];
    for (let i = 0; i < M; i++) {
      const tk = sampleTimes[i];
      if (tk >= tOffset - 1e-9 && tk <= tOffset + winSec + 1e-9) {
        visSamples.push({
          tMs: (tk - tOffset) * 1000,
          t: tk,
          raw: sampleRaw[i],
          q: sampleQuant[i],
          err: sampleQuant[i] - sampleRaw[i],
        });
      }
    }

    // 量化误差与高精度 SQNR 实测（用 4096 点非相干采样避免小样本偏差）
    const sqnrN = 4096;
    const sqnrSig = new Float64Array(sqnrN);
    const dtSqnr = 1 / Math.max(fs * 4.137, maxFreq * 11.31);
    for (let i = 0; i < sqnrN; i++) sqnrSig[i] = evalSignal(effectiveComps, i * dtSqnr);
    const sqnrRes = sqnrMeasured(sqnrSig, bits, vref);
    const sqnrThFull = sqnrTheory(bits);
    const sqnrThPow = sqnrTheoryForPower(sqnrRes.signalPower, bits, vref);
    const lsbVal = lsb(bits, vref);

    // 连续网格上的量化误差波形（用于直观展示锯齿边界 ±Δ/2）
    const qGrid = quantizeArray(yFilt, bits, vref);
    const qErrGrid = new Float64Array(gridN);
    for (let i = 0; i < gridN; i++) qErrGrid[i] = qGrid[i] - yFilt[i];

    return {
      winSec,
      tGrid,
      yOrig,
      yFilt,
      yAlias,
      reconCur,
      rmsZoh,
      rmsLin,
      rmsSinc,
      rmsCur,
      sigRms,
      visSamples,
      sqnrSig,
      sqnrRes,
      sqnrThFull,
      sqnrThPow,
      lsbVal,
      qErrGrid,
    };
  }, [rawComps, effectiveComps, fs, tOffset, f1, f1Alias, f1Inverted, ph1Deg, aafOn, quantOn, bits, vref, reconMethod, maxFreq]);

  // SQNR vs 位数 N (1..16 bit) 曲线数据
  const sqnrSweep = useMemo(() => {
    const thPts: number[][] = [];
    const thPowPts: number[][] = [];
    const measPts: number[][] = [];
    for (let b = 1; b <= 16; b++) {
      const m = sqnrMeasured(sim.sqnrSig, b, vref);
      thPts.push([b, sqnrTheory(b)]);
      thPowPts.push([b, sqnrTheoryForPower(m.signalPower, b, vref)]);
      measPts.push([b, m.sqnr]);
    }
    return { thPts, thPowPts, measPts };
  }, [sim.sqnrSig, vref]);

  // 图表 1：时域采样与重建对比
  const timeOption = useMemo(() => {
    const winMs = sim.winSec * 1000;
    const origPts: number[][] = [];
    const filtPts: number[][] = [];
    const reconPts: number[][] = [];
    const aliasPts: number[][] = [];
    for (let i = 0; i < sim.tGrid.length; i++) {
      const tMs = (sim.tGrid[i] - tOffset) * 1000;
      origPts.push([tMs, sim.yOrig[i]]);
      if (aafOn) filtPts.push([tMs, sim.yFilt[i]]);
      reconPts.push([tMs, sim.reconCur[i]]);
      if (showAliasOverlay && !useSecond && f1 > fNyq) aliasPts.push([tMs, sim.yAlias[i]]);
    }
    const samplePts = sim.visSamples.map((s) => [s.tMs, s.q]);

    const series: Record<string, unknown>[] = [
      line('原始连续信号 x(t)', origPts, palette.textMute, {
        sampling: undefined,
        lineStyle: { width: 1.3, color: palette.textMute, type: aafOn ? 'dotted' : 'dashed' },
      }),
    ];
    if (aafOn) {
      series.push(
        line('抗混叠滤波后 x_aaf(t)', filtPts, palette.series[3], {
          sampling: undefined,
          lineStyle: { width: 1.4, color: palette.series[3], type: 'dashed' },
        }),
      );
    }
    series.push(
      line(`重建信号 (${RECON_LABELS[reconMethod]})`, reconPts, palette.series[1], {
        sampling: undefined,
        lineStyle: { width: 2.1, color: palette.series[1] },
      }),
    );
    if (showAliasOverlay && !useSecond && f1 > fNyq) {
      series.push(
        line(`混叠等效正弦 (${fmtAxis(f1Alias)} Hz)`, aliasPts, palette.danger, {
          sampling: undefined,
          lineStyle: { width: 1.3, color: palette.danger, type: 'dashed' },
        }),
      );
    }
    series.push({
      name: quantOn ? `量化采样点 (${bits} bit)` : '理想采样点',
      type: 'scatter',
      data: samplePts,
      symbolSize: 7,
      itemStyle: {
        color: palette.series[0],
        borderColor: palette.screen,
        borderWidth: 1.2,
      },
      z: 12,
    });

    const yLim = Math.max(1.2, (a1 + (useSecond ? a2 : 0)) * 1.25);
    return {
      ...baseOption(palette, { legend: true, grid: { left: 54, right: 18, top: 34, bottom: 38 } }),
      xAxis: axis(palette, { name: '相对时间 t (ms)', min: 0, max: Number(winMs.toFixed(2)), nameGap: 25 }),
      yAxis: axis(palette, { name: '幅值 (V)', min: -yLim, max: yLim, nameGap: 38 }),
      series,
    };
  }, [sim, tOffset, aafOn, reconMethod, showAliasOverlay, useSecond, f1, fNyq, f1Alias, quantOn, bits, a1, a2, palette]);

  // 图表 2：频谱折叠与抗混叠滤波器响应
  const foldingOption = useMemo(() => {
    const fMaxAxis = Math.max(fs * 2.5, maxFreq * 1.25, 1500);
    const maxAmp = Math.max(1, a1, useSecond ? a2 : 0) * 1.2;

    // 原始谱线与滤波后谱线
    const origStems: number[][] = rawComps.map((c) => [c.freq, c.amp]);
    const aliasStems: number[][] = [];
    const imageStems: number[][] = [];

    effectiveComps.forEach((c) => {
      const fa = aliasFrequency(c.freq, fs);
      if (c.freq > fNyq + 1e-6) {
        aliasStems.push([fa, c.amp]);
      }
      for (const im of imageFrequencies(c.freq, fs, fMaxAxis)) {
        // 排除原频点与第一区混叠点，避免重叠遮挡
        if (Math.abs(im.freq - c.freq) < 1e-3) continue;
        if (c.freq > fNyq + 1e-6 && Math.abs(im.freq - fa) < 1e-3) continue;
        imageStems.push([im.freq, c.amp * 0.85]);
      }
    });

    // 抗混叠滤波器幅频响应曲线（映射到 [0, maxAmp*0.92] 以便同图观察）
    const aafPts: number[][] = [];
    if (aafOn) {
      const steps = 200;
      for (let i = 0; i <= steps; i++) {
        const f = (fMaxAxis * i) / steps;
        aafPts.push([f, butterworthMag(f, aafFc, aafOrder) * maxAmp * 0.92]);
      }
    }

    const nyqLines: Record<string, unknown>[] = [
      {
        xAxis: fNyq,
        lineStyle: { color: palette.accent, width: 1.6, type: 'dashed' },
        label: { formatter: `f_s/2 = ${fmtAxis(fNyq)}Hz`, color: palette.accent, fontSize: 10, position: 'insideEndTop' },
      },
      {
        xAxis: fs,
        lineStyle: { color: palette.gridStrong, width: 1, type: 'dotted' },
        label: { formatter: `f_s = ${fmtAxis(fs)}Hz`, color: palette.textMute, fontSize: 10, position: 'insideEndTop' },
      },
    ];
    if (fs * 1.5 < fMaxAxis) {
      nyqLines.push({
        xAxis: fs * 1.5,
        lineStyle: { color: palette.gridStrong, width: 1, type: 'dotted' },
        label: { formatter: '1.5 f_s', color: palette.textMute, fontSize: 10, position: 'insideEndTop' },
      });
    }
    if (aafOn && aafFc < fMaxAxis) {
      nyqLines.push({
        xAxis: aafFc,
        lineStyle: { color: palette.ok, width: 1.2, type: 'dashed' },
        label: { formatter: `f_c = ${fmtAxis(aafFc)}Hz`, color: palette.ok, fontSize: 10, position: 'insideStartTop' },
      });
    }

    const series: Record<string, unknown>[] = [
      {
        name: '镜像谱 k·f_s ± f',
        type: 'bar',
        barWidth: 3,
        data: imageStems,
        itemStyle: { color: palette.textMute, opacity: 0.4 },
      },
      {
        name: '输入信号频谱',
        type: 'bar',
        barWidth: 6,
        data: origStems,
        itemStyle: { color: palette.series[0] },
        markArea: {
          silent: true,
          itemStyle: { color: palette.accent, opacity: 0.06 },
          label: { show: true, position: 'insideTopLeft', offset: [4, 2], formatter: '第1奈奎斯特区', color: palette.textDim, fontSize: 10 },
          data: [[{ xAxis: 0 }, { xAxis: fNyq }]],
        },
        markLine: { silent: true, symbol: 'none', data: nyqLines },
      },
    ];

    if (aliasStems.length > 0) {
      series.push({
        name: '混叠折返谱线',
        type: 'bar',
        barWidth: 7,
        data: aliasStems,
        itemStyle: { color: palette.danger },
      });
    }

    if (aafOn) {
      series.push(
        line(`抗混叠滤波器 |H(f)| (${aafOrder}阶)`, aafPts, palette.ok, {
          sampling: undefined,
          lineStyle: { width: 1.8, color: palette.ok },
          areaStyle: { color: palette.ok, opacity: 0.06 },
        }),
      );
    }

    return {
      ...baseOption(palette, { legend: true, grid: { left: 54, right: 18, top: 34, bottom: 38 } }),
      xAxis: axis(palette, { name: '频率 f (Hz)', min: 0, max: Math.ceil(fMaxAxis / 100) * 100, nameGap: 25 }),
      yAxis: axis(palette, { name: '幅值 (V)', min: 0, max: Number(maxAmp.toFixed(2)), nameGap: 38 }),
      series,
    };
  }, [rawComps, effectiveComps, fs, fNyq, maxFreq, a1, a2, useSecond, aafOn, aafFc, aafOrder, palette]);

  // 图表 3：量化误差波形 / SQNR vs 位数 N
  const quantOption = useMemo(() => {
    if (quantView === 'error') {
      const halfLsb = sim.lsbVal / 2;
      const errPts: number[][] = [];
      for (let i = 0; i < sim.tGrid.length; i++) {
        errPts.push([(sim.tGrid[i] - tOffset) * 1000, sim.qErrGrid[i]]);
      }
      const sampErrPts = sim.visSamples.map((s) => [s.tMs, s.err]);
      const yLim = Math.max(halfLsb * 1.6, ...sim.visSamples.map((s) => Math.abs(s.err) * 1.2), 1e-6);
      return {
        ...baseOption(palette, { legend: true, grid: { left: 60, right: 18, top: 32, bottom: 36 } }),
        xAxis: axis(palette, { name: '相对时间 t (ms)', min: 0, max: Number((sim.winSec * 1000).toFixed(2)), nameGap: 24 }),
        yAxis: axis(palette, { name: '量化误差 e_q (V)', min: -yLim, max: yLim, nameGap: 44 }),
        series: [
          line('连续量化误差 Q(x)−x', errPts, palette.series[2], {
            sampling: undefined,
            lineStyle: { width: 1.3, color: palette.series[2] },
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: palette.warn, type: 'dashed', width: 1 },
              label: { color: palette.warn, fontSize: 10, position: 'insideEndTop' },
              data: [
                { yAxis: halfLsb, label: { formatter: `+Δ/2 (${fmtSI(halfLsb, 'V', 3)})`, position: 'insideEndTop' } },
                { yAxis: -halfLsb, label: { formatter: '−Δ/2', position: 'insideStartBottom' } },
              ],
            },
          }),
          {
            name: '采样点量化误差',
            type: 'scatter',
            data: sampErrPts,
            symbolSize: 5,
            itemStyle: { color: palette.series[0] },
          },
        ],
      };
    }

    // SQNR vs 位数 N (1..16 bit)
    return {
      ...baseOption(palette, { legend: true, grid: { left: 54, right: 18, top: 32, bottom: 36 } }),
      xAxis: axis(palette, { name: 'ADC 位数 N (bit)', min: 1, max: 16, interval: 3, nameGap: 24 }),
      yAxis: axis(palette, { name: 'SQNR (dB)', min: 0, max: 105, nameGap: 38 }),
      series: [
        line('满量程理论 6.02N+1.76', sqnrSweep.thPts, palette.textMute, {
          sampling: undefined,
          lineStyle: { width: 1.4, type: 'dashed', color: palette.textMute },
        }),
        line('当前功率修正理论', sqnrSweep.thPowPts, palette.series[3], {
          sampling: undefined,
          lineStyle: { width: 1.5, type: 'dotted', color: palette.series[3] },
        }),
        line('实测 SQNR', sqnrSweep.measPts, palette.series[1], {
          sampling: undefined,
          showSymbol: true,
          symbol: 'circle',
          symbolSize: 5,
          lineStyle: { width: 2, color: palette.series[1] },
          markLine: {
            silent: true,
            symbol: 'none',
            lineStyle: { color: palette.accent, type: 'dashed', width: 1 },
            data: [{ xAxis: bits, label: { formatter: `当前 ${bits} bit`, color: palette.accent, fontSize: 10 } }],
          },
        }),
      ],
    };
  }, [quantView, sim, tOffset, sqnrSweep, bits, palette]);

  // 导出快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const sampleRows = sim.visSamples.map((s, idx) => [
      idx,
      Number(s.t.toFixed(7)),
      Number(s.raw.toFixed(6)),
      Number(s.q.toFixed(6)),
      Number(s.err.toFixed(6)),
    ]);
    const reconRows: number[][] = [];
    for (let i = 0; i < sim.tGrid.length; i += 2) {
      reconRows.push([
        Number(sim.tGrid[i].toFixed(7)),
        Number(sim.yOrig[i].toFixed(6)),
        Number(sim.yFilt[i].toFixed(6)),
        Number(sim.reconCur[i].toFixed(6)),
        Number((sim.reconCur[i] - sim.yFilt[i]).toFixed(6)),
      ]);
    }
    return {
      params: {
        f1_Hz: f1,
        A1_V: a1,
        f2_Hz: useSecond ? f2 : 0,
        fs_Hz: fs,
        抗混叠滤波: aafOn ? `开启 (${aafFc}Hz, ${aafOrder}阶)` : '关闭',
        重建方式: RECON_LABELS[reconMethod],
        ADC量化: quantOn ? `${bits} bit (±${vref}V)` : '关闭',
      },
      metrics: {
        奈奎斯特频率_Hz: fNyq,
        混叠频率_Hz: Number(f1Alias.toFixed(3)),
        奈奎斯特区: f1Zone,
        重建误差RMS_V: Number(sim.rmsCur.toFixed(6)),
        实测SQNR_dB: Number(sim.sqnrRes.sqnr.toFixed(2)),
        理论SQNR满量程_dB: Number(sim.sqnrThFull.toFixed(2)),
        量化步长LSB_V: Number(sim.lsbVal.toFixed(7)),
      },
      series: [
        { name: 'samples', columns: ['k', 't (s)', 'x_sample (V)', 'x_quantized (V)', 'q_error (V)'], rows: sampleRows },
        {
          name: 'reconstructed',
          columns: ['t (s)', 'x_orig (V)', 'x_filtered (V)', 'x_recon (V)', 'recon_error (V)'],
          rows: reconRows,
        },
      ],
    };
  }, [sim, f1, a1, useSecond, f2, fs, aafOn, aafFc, aafOrder, reconMethod, quantOn, bits, vref, fNyq, f1Alias, f1Zone]);

  const relErrPct = sim.sigRms > 1e-9 ? (sim.rmsCur / sim.sigRms) * 100 : 0;

  return (
    <LabPage id="sampling" doc={samplingDoc} actions={<RecordActions experimentId="sampling" getSnapshot={getSnapshot} />}>
      <div className="lab-layout">
        {/* 左侧控制面板 */}
        <div className="lab-controls">
          <Panel
            title="信号与采样设置"
            tag={running ? 'LIVE' : undefined}
            actions={
              <Button
                variant={running ? 'primary' : 'default'}
                icon={running ? 'pause' : 'play'}
                onClick={() => setRunning((v) => !v)}
                data-testid="samp-live-btn"
              >
                {running ? '暂停' : '动画'}
              </Button>
            }
          >
            <ControlGroup title="快捷实验场景">
              <div className="samp-presets">
                <Button onClick={() => applyPreset('alias')} data-testid="samp-preset-alias">
                  欠采样混叠
                </Button>
                <Button onClick={() => applyPreset('critical')}>奈奎斯特临界</Button>
                <Button onClick={() => applyPreset('normal')} data-testid="samp-preset-normal">
                  正常过采样
                </Button>
                <Button onClick={() => applyPreset('aaf')} data-testid="samp-preset-aaf">
                  双频抗混叠
                </Button>
              </div>
            </ControlGroup>

            <ControlGroup title="输入连续信号">
              <Slider label="主频率 f₁" value={f1} min={20} max={2500} step={5} unit="Hz" onChange={setF1} testId="samp-f1" />
              <Slider label="主幅值 A₁" value={a1} min={0.1} max={2.0} step={0.05} unit="V" onChange={setA1} />
              <Slider label="初相位 φ₁" value={ph1Deg} min={-180} max={180} step={5} unit="°" onChange={setPh1Deg} />
              <Toggle label="叠加第二频率分量" checked={useSecond} onChange={setUseSecond} testId="samp-second-toggle" />
              {useSecond && (
                <>
                  <Slider label="次频率 f₂" value={f2} min={20} max={2500} step={5} unit="Hz" onChange={setF2} />
                  <Slider label="次幅值 A₂" value={a2} min={0} max={1.5} step={0.05} unit="V" onChange={setA2} />
                </>
              )}
            </ControlGroup>

            <ControlGroup title="采样与抗混叠滤波器">
              <Slider label="采样率 f_s" value={fs} min={200} max={4000} step={10} unit="Hz" onChange={setFs} testId="samp-fs" />
              <div className="samp-inline-row">
                <Toggle label="抗混叠低通滤波 (AAF)" checked={aafOn} onChange={setAafOn} testId="samp-aaf-toggle" />
                {aafOn && (
                  <Button className="samp-mini-btn" onClick={() => setAafFc(Math.round(fs * 0.45))}>
                    0.45 f_s
                  </Button>
                )}
              </div>
              {aafOn && (
                <>
                  <Slider
                    label="截止频率 f_c"
                    value={aafFc}
                    min={50}
                    max={2000}
                    step={10}
                    unit="Hz"
                    onChange={setAafFc}
                    testId="samp-aaf-fc"
                  />
                  <Slider label="巴特沃斯阶数 n" value={aafOrder} min={1} max={8} step={1} unit="阶" onChange={setAafOrder} />
                </>
              )}
              {running && (
                <Slider label="动画速度" value={animSpeed} min={0.1} max={2.0} step={0.1} unit="×" onChange={setAnimSpeed} />
              )}
            </ControlGroup>
          </Panel>

          <Panel title="重建与 ADC 量化">
            <ControlGroup title="信号重建插值">
              <Segmented
                size="sm"
                value={reconMethod}
                options={[
                  { value: 'zoh', label: '零阶保持' },
                  { value: 'linear', label: '线性插值' },
                  { value: 'sinc', label: 'sinc 理想' },
                ]}
                onChange={setReconMethod}
                testId="samp-recon-method"
              />
            </ControlGroup>

            <ControlGroup title="ADC 均匀量化">
              <Toggle label="启用 ADC 量化" checked={quantOn} onChange={setQuantOn} testId="samp-quant-toggle" />
              <Slider
                label="量化位数 N"
                value={bits}
                min={1}
                max={16}
                step={1}
                unit="bit"
                disabled={!quantOn}
                onChange={setBits}
                testId="samp-bits"
              />
              <Slider
                label="满量程 ±Vref"
                value={vref}
                min={0.5}
                max={3.0}
                step={0.1}
                unit="V"
                disabled={!quantOn}
                onChange={setVref}
              />
              {quantOn && sim.sqnrRes.clipped && (
                <div className="samp-clip-warn">警告：信号幅值超出 ±{vref.toFixed(1)} V 量程，已发生 ADC 饱和削波！</div>
              )}
            </ControlGroup>
          </Panel>
        </div>

        {/* 右侧主显示区 */}
        <div className="lab-main">
          {/* 采样状态条 */}
          <div className="samp-status-bar">
            <div className="samp-status-left">
              <Badge tone={isAliased ? 'danger' : isCritical ? 'warn' : 'ok'} >
                {isAliased ? '发生频率混叠' : isCritical ? '奈奎斯特临界' : '满足采样定理'}
              </Badge>
              <span>
                f_s / f₁ = <strong>{(fs / f1).toFixed(2)}</strong>
              </span>
              <span>
                第 <strong>{f1Zone}</strong> 奈奎斯特区{f1Inverted ? '（频谱倒置）' : '（正向）'}
              </span>
              {aafOn && (
                <span>
                  AAF 对 f₁ 衰减 <strong>{(20 * Math.log10(butterworthMag(f1, aafFc, aafOrder))).toFixed(1)} dB</strong>
                </span>
              )}
            </div>
            <Led on={running} tone="ok" label={running ? '实时采样中' : '静态视图'} />
          </div>

          {/* 自动读数网格 */}
          <ReadoutGrid cols={5}>
            <Readout
              label="奈奎斯特频率 f_N"
              value={fmtNum(fNyq, 4)}
              unit="Hz"
              tone="accent"
              sub={`采样周期 ${fmtSI(1 / fs, 's', 3)}`}
              testId="samp-fnyq"
            />
            <Readout
              label="主信号混叠频率"
              value={fmtNum(f1Alias, 4)}
              unit="Hz"
              tone={f1 > fNyq ? 'danger' : 'ok'}
              sub={f1 > fNyq ? `由 ${fmtAxis(f1)} Hz 折返` : '无混叠'}
              testId="samp-falias"
            />
            <Readout
              label={`重建误差 RMS (${reconMethod.toUpperCase()})`}
              value={fmtSI(sim.rmsCur, 'V', 3)}
              tone={relErrPct > 15 ? 'danger' : relErrPct > 3 ? 'warn' : 'ch2'}
              sub={`相对误差 ${relErrPct.toFixed(2)} %`}
              testId="samp-rms"
            />
            <Readout
              label="实测 SQNR"
              value={quantOn ? sim.sqnrRes.sqnr.toFixed(2) : '∞'}
              unit="dB"
              tone={sim.sqnrRes.clipped ? 'danger' : 'ch1'}
              sub={quantOn ? `功率修正理论 ${sim.sqnrThPow.toFixed(2)} dB` : '未启用量化'}
              testId="samp-sqnr-meas"
            />
            <Readout
              label="理论 SQNR (满量程)"
              value={sim.sqnrThFull.toFixed(2)}
              unit="dB"
              tone="ch4"
              sub={`LSB Δ = ${fmtSI(sim.lsbVal, 'V', 3)}`}
              testId="samp-sqnr-theory"
            />
          </ReadoutGrid>

          {/* 图表 1：时域采样与重建 */}
          <Panel
            title="时域采样与信号重建"
            subtitle={`f_s = ${fs} Hz · 重建：${RECON_LABELS[reconMethod]}`}
            actions={
              !useSecond && f1 > fNyq ? (
                <Toggle label="叠加混叠等效波" checked={showAliasOverlay} onChange={setShowAliasOverlay} />
              ) : undefined
            }
          >
            <div className="screen-frame">
              <EChart option={timeOption} height={290} data-testid="samp-time-chart" />
            </div>
          </Panel>

          {/* 图表 2：频谱折叠与抗混叠滤波器 */}
          <Panel
            title="频谱折叠与奈奎斯特区"
            subtitle={aafOn ? `已叠加 ${aafOrder} 阶巴特沃斯抗混叠滤波器 (f_c = ${aafFc} Hz)` : '显示输入谱、混叠折返谱与采样镜像谱'}
          >
            <div className="screen-frame">
              <EChart option={foldingOption} height={240} data-testid="samp-fold-chart" />
            </div>
          </Panel>

          {/* 底部双栏：量化误差/SQNR 曲线 + 三种重建方法实时对比 */}
          <div className="grid-2 samp-bottom-grid">
            <Panel
              title={quantView === 'error' ? 'ADC 量化误差' : 'SQNR vs 位数'}
              subtitle={`${bits} bit`}
              actions={
                <Segmented
                  size="sm"
                  value={quantView}
                  options={[
                    { value: 'error', label: '误差波形' },
                    { value: 'sqnr', label: 'SQNR 曲线' },
                  ]}
                  onChange={setQuantView}
                  testId="samp-quant-view"
                />
              }
            >
              <EChart option={quantOption} height={245} data-testid="samp-quant-chart" />
            </Panel>

            <Panel title="重建方法与量化对比" subtitle="点击行切换重建">
              <div className="table-wrap">
                <table className="data-table samp-compact-table" data-testid="samp-recon-table">
                  <thead>
                    <tr>
                      <th>重建方法</th>
                      <th className="num">误差 RMS</th>
                      <th className="num">相对误差</th>
                      <th>特点</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        { id: 'zoh' as ReconMethod, label: 'ZOH 零阶保持', rms: sim.rmsZoh, desc: '阶梯保持，镜像强' },
                        { id: 'linear' as ReconMethod, label: '线性插值', rms: sim.rmsLin, desc: '折线，O((ωTs)²)' },
                        { id: 'sinc' as ReconMethod, label: 'sinc 理想', rms: sim.rmsSinc, desc: '理想低通重建' },
                      ] as const
                    ).map((r) => (
                      <tr
                        key={r.id}
                        className={reconMethod === r.id ? 'samp-recon-active' : ''}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setReconMethod(r.id)}
                      >
                        <td>{r.label}</td>
                        <td className="num">{fmtSI(r.rms, 'V', 3)}</td>
                        <td className="num">{sim.sigRms > 1e-9 ? `${((r.rms / sim.sigRms) * 100).toFixed(1)}%` : '—'}</td>
                        <td>{r.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="samp-recon-table">
                <table className="data-table samp-compact-table">
                  <thead>
                    <tr>
                      <th>量化参数</th>
                      <th className="num">当前数值</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>量化电平数 2ᴺ</td>
                      <td className="num">{Math.pow(2, bits).toLocaleString()}</td>
                    </tr>
                    <tr>
                      <td>量化步长 Δ (LSB)</td>
                      <td className="num">{fmtSI(sim.lsbVal, 'V', 4)}</td>
                    </tr>
                    <tr>
                      <td>理论 SQNR (6.02N + 1.76)</td>
                      <td className="num">{sim.sqnrThFull.toFixed(2)} dB</td>
                    </tr>
                    <tr>
                      <td>实测 SQNR（当前信号）</td>
                      <td className="num">{quantOn ? `${sim.sqnrRes.sqnr.toFixed(2)} dB` : '未启用'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </LabPage>
  );
}
