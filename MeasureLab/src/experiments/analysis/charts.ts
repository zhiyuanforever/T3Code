/**
 * 控制系统四大核心图表 ECharts 配置构造器
 * 颜色全部取自 useTheme().palette，深浅主题一致。
 */
import type { Palette } from '@/theme';
import type { ChartOption } from '@/components/EChart';
import { baseOption, axis, line, fmtNum } from '@/components/chart';
import type { BodeResult, NyquistResult, RootLocusResult, TimeDomainResult } from '@/lib/control/analysis';

const MONO = '"JetBrains Mono", "Cascadia Mono", Consolas, "Courier New", monospace';

/* --------------------------------- 1. 伯德图 --------------------------------- */

export function buildBodeOption(p: Palette, bode: BodeResult): ChartOption {
  const { points, margins, wMin, wMax } = bode;
  const magData = points.map((pt) => [pt.w, pt.magDb]);
  const phaseData = points.map((pt) => [pt.w, pt.phaseDeg]);

  const magMarks: Record<string, unknown>[] = [];
  const phaseMarks: Record<string, unknown>[] = [];

  if (Number.isFinite(margins.wc)) {
    magMarks.push({
      name: 'ωc',
      coord: [margins.wc, 0],
      value: `ωc=${fmtNum(margins.wc, 3)}`,
      symbol: 'circle',
      symbolSize: 8,
      itemStyle: { color: p.ok },
      label: { color: p.ok, fontSize: 10, fontFamily: MONO, position: 'top', formatter: () => `ωc=${fmtNum(margins.wc, 3)}` },
    });
    const pmPhase = -180 + margins.pmDeg;
    phaseMarks.push({
      name: 'PM',
      coord: [margins.wc, pmPhase],
      symbol: 'circle',
      symbolSize: 8,
      itemStyle: { color: margins.pmDeg > 0 ? p.ok : p.danger },
      label: {
        color: margins.pmDeg > 0 ? p.ok : p.danger,
        fontSize: 10,
        fontFamily: MONO,
        position: 'top',
        formatter: () => `PM=${fmtNum(margins.pmDeg, 3)}°`,
      },
    });
  }

  if (Number.isFinite(margins.wg) && Number.isFinite(margins.gmDb)) {
    magMarks.push({
      name: 'GM',
      coord: [margins.wg, -margins.gmDb],
      symbol: 'diamond',
      symbolSize: 9,
      itemStyle: { color: margins.gmDb > 0 ? p.accent2 : p.danger },
      label: {
        color: margins.gmDb > 0 ? p.accent2 : p.danger,
        fontSize: 10,
        fontFamily: MONO,
        position: 'bottom',
        formatter: () => `GM=${fmtNum(margins.gmDb, 3)} dB`,
      },
    });
    phaseMarks.push({
      name: 'ωg',
      coord: [margins.wg, -180],
      symbol: 'diamond',
      symbolSize: 8,
      itemStyle: { color: p.accent2 },
      label: { color: p.accent2, fontSize: 10, fontFamily: MONO, position: 'bottom', formatter: () => `ωg=${fmtNum(margins.wg, 3)}` },
    });
  }

  return {
    ...baseOption(p),
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      backgroundColor: p.panel2,
      borderColor: p.border,
      textStyle: { color: p.text, fontSize: 11, fontFamily: MONO },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        if (!list.length) return '';
        const w = list[0]?.value?.[0];
        const lines = [`ω = ${fmtNum(w, 4)} rad/s`];
        for (const it of list) {
          const unit = it.seriesName.includes('幅值') ? ' dB' : '°';
          lines.push(`${it.marker}${it.seriesName}: ${fmtNum(it.value?.[1], 4)}${unit}`);
        }
        return lines.join('<br/>');
      },
    },
    grid: [
      { left: 56, right: 18, top: 14, height: '40%' },
      { left: 56, right: 18, top: '57%', height: '31%' },
    ],
    xAxis: [
      {
        ...axis(p, { type: 'log', min: wMin, max: wMax }),
        gridIndex: 0,
        axisLabel: { show: false },
      },
      {
        ...axis(p, { type: 'log', min: wMin, max: wMax, name: '频率 ω (rad/s)', nameGap: 24 }),
        gridIndex: 1,
      },
    ],
    yAxis: [
      {
        ...axis(p, { name: '幅值 (dB)', nameGap: 38, scale: true }),
        gridIndex: 0,
      },
      {
        ...axis(p, { name: '相位 (°)', nameGap: 38, scale: true }),
        gridIndex: 1,
      },
    ],
    series: [
      {
        ...line('幅值 (dB)', magData, p.series[1], { xAxisIndex: 0, yAxisIndex: 0, lineStyle: { width: 2, color: p.series[1] } }),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed', color: p.gridStrong, width: 1 },
          label: { show: false },
          data: [{ yAxis: 0 }],
        },
        markPoint: magMarks.length ? { data: magMarks, silent: true } : undefined,
      },
      {
        ...line('相位 (°)', phaseData, p.series[0], { xAxisIndex: 1, yAxisIndex: 1, lineStyle: { width: 2, color: p.series[0] } }),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { type: 'dashed', color: p.danger, width: 1, opacity: 0.7 },
          label: { show: true, position: 'insideEndTop', formatter: '-180°', color: p.danger, fontSize: 10, fontFamily: MONO },
          data: [{ yAxis: -180 }],
        },
        markPoint: phaseMarks.length ? { data: phaseMarks, silent: true } : undefined,
      },
    ],
  };
}

/* -------------------------------- 2. 奈奎斯特图 ------------------------------- */

export function buildNyquistOption(p: Palette, nyq: NyquistResult): ChartOption {
  // 单位圆
  const circle: [number, number][] = [];
  for (let i = 0; i <= 120; i++) {
    const th = (2 * Math.PI * i) / 120;
    circle.push([Math.cos(th), Math.sin(th)]);
  }

  // 计算坐标轴范围，确保 (-1, 0) 与单位圆清晰居中
  let xMin = -1.8;
  let xMax = 1.6;
  let yMax = 1.6;
  for (const [re, im] of nyq.posBranch) {
    xMin = Math.min(xMin, re);
    xMax = Math.max(xMax, re);
    yMax = Math.max(yMax, Math.abs(im));
  }
  const padX = Math.max(0.4, (xMax - xMin) * 0.12);
  const padY = Math.max(0.4, yMax * 0.15);

  return {
    ...baseOption(p, { legend: true, grid: { left: 54, right: 18, top: 34, bottom: 38 } }),
    legend: {
      type: 'scroll',
      top: 4,
      right: 10,
      left: 10,
      itemGap: 10,
      itemWidth: 14,
      itemHeight: 3,
      icon: 'rect',
      textStyle: { color: p.textDim, fontSize: 10.5 },
      pageIconColor: p.accent,
      pageTextStyle: { color: p.textDim, fontSize: 10 },
    },
    tooltip: {
      trigger: 'item',
      backgroundColor: p.panel2,
      borderColor: p.border,
      textStyle: { color: p.text, fontSize: 11, fontFamily: MONO },
      formatter: (params: unknown) => {
        const it = params as { seriesName?: string; value?: number[] };
        if (!it.value || it.value.length < 2) return it.seriesName ?? '';
        return `${it.seriesName}<br/>Re = ${fmtNum(it.value[0], 4)}<br/>Im = ${fmtNum(it.value[1], 4)}`;
      },
    },
    xAxis: axis(p, {
      name: '实部 Re[L(jω)]',
      nameGap: 24,
      min: Number((xMin - padX).toFixed(2)),
      max: Number((xMax + padX).toFixed(2)),
    }),
    yAxis: axis(p, {
      name: '虚部 Im[L(jω)]',
      nameGap: 36,
      min: Number((-(yMax + padY)).toFixed(2)),
      max: Number((yMax + padY).toFixed(2)),
    }),
    series: [
      {
        ...line('单位圆', circle, p.textMute, {
          lineStyle: { width: 1, type: 'dotted', color: p.textMute },
          sampling: undefined,
          silent: true,
        }),
      },
      {
        ...line('ω > 0', nyq.posBranch, p.series[1], {
          lineStyle: { width: 2, color: p.series[1] },
          sampling: undefined,
        }),
      },
      {
        ...line('ω < 0', nyq.negBranch, p.series[1], {
          lineStyle: { width: 1.4, type: 'dashed', color: p.series[1], opacity: 0.55 },
          sampling: undefined,
        }),
      },
      {
        name: '临界点 (-1, j0)',
        type: 'scatter',
        data: [[-1, 0]],
        symbol: 'path://M-6,-6 L6,6 M6,-6 L-6,6',
        symbolSize: 12,
        itemStyle: { color: p.danger, borderColor: p.danger, borderWidth: 2 },
        label: {
          show: true,
          position: 'bottom',
          formatter: '(-1, j0)',
          color: p.danger,
          fontSize: 10,
          fontFamily: MONO,
        },
        z: 10,
      },
    ],
  };
}

/* -------------------------------- 3. 根轨迹图 -------------------------------- */

export function buildRootLocusOption(p: Palette, rl: RootLocusResult): ChartOption {
  const { bounds } = rl;
  const series: Record<string, unknown>[] = [];

  // 渐近线
  if (rl.asymptotes && rl.asymptotes.excess > 0) {
    const L = Math.max(bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin) * 1.4;
    const asympData: (number[] | null)[] = [];
    for (const ang of rl.asymptotes.anglesRad) {
      asympData.push([rl.asymptotes.centroid, 0]);
      asympData.push([rl.asymptotes.centroid + L * Math.cos(ang), L * Math.sin(ang)]);
      asympData.push(null);
    }
    series.push({
      name: '渐近线',
      type: 'line',
      data: asympData,
      showSymbol: false,
      lineStyle: { width: 1, type: 'dashed', color: p.textMute, opacity: 0.7 },
      itemStyle: { color: p.textMute },
      silent: true,
      z: 1,
    });
  }

  // 连续匹配的根轨迹分支
  rl.branches.forEach((br, idx) => {
    const color = p.series[idx % p.series.length];
    series.push({
      name: `分支 ${idx + 1}`,
      type: 'line',
      data: br.map(([re, im, k]) => [re, im, k]),
      showSymbol: false,
      lineStyle: { width: 2, color },
      itemStyle: { color },
      emphasis: { disabled: true },
      z: 3,
    });
  });

  // 开环极点 ×
  if (rl.poles.length) {
    series.push({
      name: '开环极点 ×',
      type: 'scatter',
      data: rl.poles.map((r) => [r.re, r.im]),
      symbol: 'path://M-5,-5 L5,5 M5,-5 L-5,5',
      symbolSize: 11,
      itemStyle: { color: p.text, borderColor: p.text, borderWidth: 1.8 },
      z: 6,
    });
  }

  // 开环零点 ○
  if (rl.zeros.length) {
    series.push({
      name: '开环零点 ○',
      type: 'scatter',
      data: rl.zeros.map((r) => [r.re, r.im]),
      symbol: 'emptyCircle',
      symbolSize: 10,
      itemStyle: { color: p.accent, borderColor: p.accent, borderWidth: 2 },
      z: 6,
    });
  }

  // 虚轴交点
  if (rl.jwCrossings.length) {
    const pts: number[][] = [];
    for (const c of rl.jwCrossings) {
      pts.push([0, c.omega, c.Kc]);
      pts.push([0, -c.omega, c.Kc]);
    }
    series.push({
      name: '虚轴交点',
      type: 'scatter',
      data: pts,
      symbol: 'diamond',
      symbolSize: 9,
      itemStyle: { color: p.warn },
      z: 7,
    });
  }

  // 当前 K 闭环极点
  if (rl.currentPoles.length) {
    series.push({
      name: '当前闭环极点',
      type: 'scatter',
      data: rl.currentPoles.map((r) => [r.re, r.im]),
      symbol: 'circle',
      symbolSize: 10,
      itemStyle: { color: p.danger, borderColor: p.panel, borderWidth: 1.5 },
      z: 10,
    });
  }

  return {
    ...baseOption(p, { legend: true, grid: { left: 54, right: 18, top: 34, bottom: 38 } }),
    legend: {
      type: 'scroll',
      top: 4,
      right: 10,
      left: 10,
      itemGap: 10,
      itemWidth: 14,
      itemHeight: 3,
      icon: 'rect',
      textStyle: { color: p.textDim, fontSize: 10.5 },
      pageIconColor: p.accent,
      pageTextStyle: { color: p.textDim, fontSize: 10 },
    },
    tooltip: {
      trigger: 'item',
      backgroundColor: p.panel2,
      borderColor: p.border,
      textStyle: { color: p.text, fontSize: 11, fontFamily: MONO },
      formatter: (params: unknown) => {
        const it = params as { seriesName?: string; value?: number[] };
        if (!it.value || it.value.length < 2) return it.seriesName ?? '';
        const [re, im, k] = it.value;
        const kStr = k !== undefined ? `<br/>K = ${fmtNum(k, 4)}` : '';
        return `${it.seriesName}<br/>s = ${fmtNum(re, 4)} ${im >= 0 ? '+' : '−'} j${fmtNum(Math.abs(im), 4)}${kStr}`;
      },
    },
    xAxis: axis(p, {
      name: '实轴 σ',
      nameGap: 24,
      min: Number(bounds.xMin.toFixed(2)),
      max: Number(bounds.xMax.toFixed(2)),
    }),
    yAxis: axis(p, {
      name: '虚轴 jω',
      nameGap: 36,
      min: Number(bounds.yMin.toFixed(2)),
      max: Number(bounds.yMax.toFixed(2)),
    }),
    series: series.map((s, idx) =>
      idx === 0
        ? {
            ...s,
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: p.gridStrong, width: 1.2, type: 'solid' },
              label: { show: false },
              data: [{ xAxis: 0 }, { yAxis: 0 }],
            },
          }
        : s,
    ),
  };
}

/* -------------------------------- 4. 时域响应 -------------------------------- */

export function buildTimeOption(
  p: Palette,
  time: TimeDomainResult,
  mode: 'step' | 'impulse',
  showOpenLoop: boolean,
): ChartOption {
  const cl = mode === 'step' ? time.closedStep : time.closedImpulse;
  const ol = mode === 'step' ? time.openStep : time.openImpulse;

  const clData = cl.t.map((ti, i) => [ti, cl.y[i]]);
  const olData = ol.t.map((ti, i) => [ti, ol.y[i]]);

  const markLines: Record<string, unknown>[] = [];
  const markPoints: Record<string, unknown>[] = [];

  if (mode === 'step' && time.metrics.stable && Number.isFinite(time.metrics.yss)) {
    const yss = time.metrics.yss;
    markLines.push({
      yAxis: yss,
      lineStyle: { type: 'dashed', color: p.ok, width: 1.2 },
      label: { formatter: `y_ss=${fmtNum(yss, 3)}`, color: p.ok, fontSize: 10, fontFamily: MONO, position: 'insideEndTop' },
    });
    if (Math.abs(yss) > 1e-6) {
      markLines.push(
        { yAxis: yss * 1.02, lineStyle: { type: 'dotted', color: p.textMute, width: 1 }, label: { show: false } },
        { yAxis: yss * 0.98, lineStyle: { type: 'dotted', color: p.textMute, width: 1 }, label: { show: false } },
      );
    }
    if (Number.isFinite(time.metrics.tp) && Number.isFinite(time.metrics.yp)) {
      markPoints.push({
        name: '峰值',
        coord: [time.metrics.tp, time.metrics.yp],
        symbol: 'circle',
        symbolSize: 8,
        itemStyle: { color: p.accent2 },
        label: {
          color: p.accent2,
          fontSize: 10,
          fontFamily: MONO,
          position: 'top',
          formatter: () => `tp=${fmtNum(time.metrics.tp, 3)}s, σ=${fmtNum(time.metrics.overshootPct, 3)}%`,
        },
      });
    }
  }

  const series: Record<string, unknown>[] = [
    {
      ...line(mode === 'step' ? '闭环阶跃 y(t)' : '闭环脉冲 h(t)', clData, p.series[1], {
        lineStyle: { width: 2.1, color: p.series[1] },
      }),
      markLine: markLines.length ? { silent: true, symbol: 'none', data: markLines } : undefined,
      markPoint: markPoints.length ? { silent: true, data: markPoints } : undefined,
    },
  ];

  if (showOpenLoop) {
    series.push({
      ...line(mode === 'step' ? '开环阶跃' : '开环脉冲', olData, p.series[0], {
        lineStyle: { width: 1.5, type: 'dashed', color: p.series[0], opacity: 0.85 },
      }),
    });
  }

  return {
    ...baseOption(p, { legend: true, grid: { left: 54, right: 18, top: 38, bottom: 38 } }),
    xAxis: axis(p, { name: '时间 t (s)', nameGap: 24, min: 0, max: time.tEnd }),
    yAxis: axis(p, { name: mode === 'step' ? '幅值 y(t)' : '幅值 h(t)', nameGap: 36, scale: true }),
    series,
  };
}
