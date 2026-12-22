/** ECharts 通用样式构造器，保证所有图表风格统一并随主题切换 */
import type { Palette } from '@/theme';

const MONO = '"JetBrains Mono", "Cascadia Mono", Consolas, "Courier New", monospace';

export interface AxisOpts {
  name?: string;
  type?: 'value' | 'log' | 'category';
  min?: number | 'dataMin' | ((v: { min: number; max: number }) => number);
  max?: number | 'dataMax' | ((v: { min: number; max: number }) => number);
  /** 坐标轴数字格式化 */
  formatter?: (v: number) => string;
  inverse?: boolean;
  scale?: boolean;
  interval?: number;
  splitNumber?: number;
  nameGap?: number;
  logBase?: number;
}

export function axis(p: Palette, o: AxisOpts = {}) {
  return {
    type: o.type ?? 'value',
    name: o.name,
    nameLocation: 'middle',
    nameGap: o.nameGap ?? 30,
    nameTextStyle: { color: p.textDim, fontSize: 11 },
    min: o.min,
    max: o.max,
    inverse: o.inverse,
    scale: o.scale,
    interval: o.interval,
    splitNumber: o.splitNumber,
    logBase: o.logBase,
    axisLine: { lineStyle: { color: p.gridStrong } },
    axisTick: { lineStyle: { color: p.gridStrong } },
    axisLabel: {
      color: p.textDim,
      fontFamily: MONO,
      fontSize: 10,
      formatter: o.formatter ?? ((v: number) => fmtAxis(v)),
    },
    splitLine: { lineStyle: { color: p.grid } },
    minorSplitLine: { show: o.type === 'log', lineStyle: { color: p.grid, opacity: 0.5 } },
  };
}

export function baseOption(p: Palette, extra: { legend?: boolean; grid?: Record<string, number | string> } = {}) {
  return {
    backgroundColor: 'transparent',
    animation: false,
    color: p.series,
    textStyle: { fontFamily: '"Inter", "Segoe UI", "Microsoft YaHei", sans-serif', color: p.text },
    grid: { left: 58, right: 20, top: extra.legend ? 34 : 16, bottom: 42, containLabel: false, ...extra.grid },
    legend: extra.legend
      ? { top: 4, right: 10, textStyle: { color: p.textDim, fontSize: 11 }, itemWidth: 16, itemHeight: 3, icon: 'rect' }
      : undefined,
    tooltip: {
      trigger: 'axis',
      backgroundColor: p.panel2,
      borderColor: p.border,
      textStyle: { color: p.text, fontSize: 11, fontFamily: MONO },
      axisPointer: { type: 'cross', lineStyle: { color: p.accent, opacity: 0.6 }, crossStyle: { color: p.accent, opacity: 0.6 }, label: { backgroundColor: p.accent, color: p.mode === 'dark' ? '#000' : '#fff', fontFamily: MONO, fontSize: 10, formatter: (v: { value: number | string }) => (typeof v.value === 'number' ? fmtAxis(v.value) : String(v.value)) } },
      valueFormatter: (v: number) => (typeof v === 'number' ? fmtNum(v) : String(v)),
    },
  };
}

/** 折线序列（xy 二维数据） */
export function line(name: string, data: ArrayLike<number>[] | number[][], color?: string, opts: Record<string, unknown> = {}) {
  return {
    name,
    type: 'line',
    data,
    showSymbol: false,
    symbol: 'none',
    lineStyle: { width: 1.6, color },
    itemStyle: { color },
    emphasis: { disabled: true },
    sampling: 'lttb',
    ...opts,
  };
}

/** 将两个数组合并为 [[x,y],...] */
export function zip(x: ArrayLike<number>, y: ArrayLike<number>): number[][] {
  const n = Math.min(x.length, y.length);
  const out: number[][] = new Array(n);
  for (let i = 0; i < n; i++) out[i] = [x[i], y[i]];
  return out;
}

export function fmtAxis(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-3) return v.toExponential(0);
  if (a >= 1000) return `${Number((v / 1000).toPrecision(3))}k`;
  return String(Number(v.toPrecision(4)));
}

export function fmtNum(v: number, digits = 4): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return v.toExponential(digits - 1);
  return String(Number(v.toPrecision(digits)));
}

/** 工程计数法 + 国际单位前缀，如 0.0012 V -> "1.200 mV" */
export function fmtSI(v: number, unit = '', digits = 4): string {
  if (!Number.isFinite(v)) return `${v > 0 ? '∞' : v < 0 ? '−∞' : '—'} ${unit}`.trim();
  if (v === 0) return `0 ${unit}`.trim();
  const prefixes: [number, string][] = [
    [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'],
  ];
  const a = Math.abs(v);
  for (const [s, pre] of prefixes) {
    if (a >= s * 0.9995) return `${(v / s).toPrecision(digits)} ${pre}${unit}`;
  }
  return `${(v / 1e-12).toPrecision(digits)} p${unit}`;
}
