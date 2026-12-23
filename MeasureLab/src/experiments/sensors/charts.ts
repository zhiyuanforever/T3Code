/** 本实验图表的通用构造工具（基于全局 chart.ts，随主题变化） */
import { axis, baseOption, type AxisOpts } from '@/components/chart';
import type { Palette } from '@/theme';

export function xyOption(
  p: Palette,
  o: { x: AxisOpts; y: AxisOpts; y2?: AxisOpts; series: unknown[]; legend?: boolean; grid?: Record<string, number | string> },
) {
  const base = baseOption(p, { legend: o.legend, grid: { left: 64, right: o.y2 ? 64 : 18, bottom: 40, ...o.grid } });
  const y = axis(p, { nameGap: 48, scale: true, ...o.y });
  return {
    ...base,
    xAxis: axis(p, { nameGap: 26, ...o.x }),
    yAxis: o.y2 ? [y, { ...axis(p, { nameGap: 48, scale: true, ...o.y2 }), splitLine: { show: false } }] : y,
    series: o.series,
  };
}

/** 工作点标记：散点 + 竖直虚线 */
export function opMarker(p: Palette, x0: number, y0: number, color: string, yAxisIndex = 0) {
  return {
    name: '工作点',
    type: 'scatter',
    data: [[x0, y0]],
    yAxisIndex,
    symbolSize: 11,
    z: 10,
    itemStyle: { color, borderColor: p.panel, borderWidth: 2 },
    markLine: {
      silent: true,
      symbol: 'none',
      label: { show: false },
      lineStyle: { color, type: 'dashed', width: 1, opacity: 0.7 },
      data: [{ xAxis: x0 }],
    },
  };
}

export function scatter(name: string, data: number[][], color: string, opts: Record<string, unknown> = {}) {
  return { name, type: 'scatter', data, symbolSize: 6, itemStyle: { color }, ...opts };
}

/** 按数据跨度确定小数位的坐标轴格式化（避免相近数值刻度标签重复） */
export function spreadFmt(spread: number) {
  const dec = Math.max(0, Math.min(8, 2 - Math.floor(Math.log10(Math.abs(spread) || 1))));
  return (v: number) => v.toFixed(dec);
}

/** 依据量程给出表格显示的小数位 */
export function fixedBy(yFS: number) {
  const dec = Math.max(0, Math.min(8, 4 - Math.floor(Math.log10(Math.abs(yFS) || 1))));
  return (v: number) => (Number.isFinite(v) ? v.toFixed(dec) : '—');
}
