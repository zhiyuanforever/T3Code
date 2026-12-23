/** 零极点图：单位圆 + 零点(o) + 极点(×)，等比例坐标，重根标注重数 */
import { useMemo } from 'react';
import { EChart } from '@/components/EChart';
import { baseOption, axis } from '@/components/chart';
import { useElementSize } from '@/hooks';
import { useTheme } from '@/theme';
import { cabs, type Complex } from '@/lib/math/complex';

const CROSS = 'path://M2,0L5,3L8,0L10,2L7,5L10,8L8,10L5,7L2,10L0,8L3,5L0,2Z';

/** 将相近的根合并并计数 */
function cluster(rs: Complex[], tol = 1e-5): { z: Complex; m: number }[] {
  const out: { z: Complex; m: number }[] = [];
  for (const r of rs) {
    const hit = out.find((c) => Math.hypot(c.z.re - r.re, c.z.im - r.im) < tol * Math.max(1, cabs(r)));
    if (hit) hit.m++;
    else out.push({ z: r, m: 1 });
  }
  return out;
}

export function ZPlane({ zeros, poles }: { zeros: Complex[]; poles: Complex[] }) {
  const { palette: p } = useTheme();
  const [ref, size] = useElementSize<HTMLDivElement>();
  const H = Math.max(240, Math.min(340, size.width || 320));

  const option = useMemo(() => {
    const zc = cluster(zeros);
    const pc = cluster(poles);
    const rMax = Math.max(1, ...zeros.map(cabs), ...poles.map(cabs));
    const R = Math.min(4, Math.ceil(rMax * 1.15 * 4) / 4 + 0.05);
    const top = 14;
    const bottom = 34;
    const plot = H - top - bottom;
    const width = size.width || H;
    const side = Math.max(40, (width - plot) / 2);
    const circle: number[][] = [];
    for (let i = 0; i <= 256; i++) {
      const t = (2 * Math.PI * i) / 256;
      circle.push([Math.cos(t), Math.sin(t)]);
    }
    const inside = (z: Complex) => cabs(z) < 1;
    const lbl = (m: number) => (m > 1 ? String(m) : '');
    const fmt = (v: number) => (Math.abs(v) < 1e-9 ? '0' : String(Number(v.toFixed(2))));
    return {
      ...baseOption(p, { grid: { left: side, right: side, top, bottom } }),
      tooltip: {
        trigger: 'item',
        backgroundColor: p.panel2,
        borderColor: p.border,
        textStyle: { color: p.text, fontSize: 11 },
        formatter: (it: { seriesName: string; data: { value: number[]; m: number } }) => {
          if (!it.data || !it.data.value) return '';
          const [x, y] = it.data.value;
          return `${it.seriesName}${it.data.m > 1 ? ` ×${it.data.m}` : ''}<br/>${x.toFixed(4)} ${y >= 0 ? '+' : '−'} j${Math.abs(y).toFixed(4)}<br/>|z| = ${Math.hypot(x, y).toFixed(4)}`;
        },
      },
      xAxis: { ...axis(p, { name: 'Re(z)', min: -R, max: R, nameGap: 22, formatter: fmt }), splitNumber: 4 },
      yAxis: { ...axis(p, { name: 'Im(z)', min: -R, max: R, nameGap: 30, formatter: fmt }), splitNumber: 4 },
      series: [
        {
          name: '单位圆',
          type: 'line',
          data: circle,
          showSymbol: false,
          silent: true,
          lineStyle: { color: p.textDim, width: 1.2, type: 'dashed' },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: p.gridStrong, width: 1, type: 'solid' },
            data: [{ xAxis: 0 }, { yAxis: 0 }],
          },
        },
        {
          name: '零点',
          type: 'scatter',
          symbol: 'circle',
          symbolSize: 10,
          z: 4,
          itemStyle: { color: 'transparent', borderColor: p.series[1], borderWidth: 2 },
          label: { show: true, position: 'right', color: p.series[1], fontSize: 11, formatter: (d: { data: { m: number } }) => lbl(d.data.m) },
          data: zc.map((c) => ({ value: [c.z.re, c.z.im], m: c.m })),
        },
        {
          name: '极点',
          type: 'scatter',
          symbol: CROSS,
          symbolSize: 10,
          z: 5,
          label: { show: true, position: 'left', color: p.series[2], fontSize: 11, formatter: (d: { data: { m: number } }) => lbl(d.data.m) },
          data: pc.map((c) => ({ value: [c.z.re, c.z.im], m: c.m, itemStyle: { color: inside(c.z) ? p.series[2] : p.danger } })),
        },
      ],
    };
  }, [zeros, poles, p, H, size.width]);

  return (
    <div ref={ref} className="flt-zplane" data-testid="zplane">
      <EChart option={option} height={H} />
    </div>
  );
}
