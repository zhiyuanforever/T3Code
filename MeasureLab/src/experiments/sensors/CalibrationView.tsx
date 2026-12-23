/** 虚拟标定实验视图：多循环正反行程标定、散点与拟合直线、残差迟滞图、静态特性指标与数据表 */
import { useMemo } from 'react';
import { EChart } from '@/components/EChart';
import { fmtNum, line, zip } from '@/components/chart';
import { Badge, Panel, Readout, ReadoutGrid } from '@/components/ui';
import { useTheme } from '@/theme';
import type { SensorSpec } from '@/lib/sensors/models';
import type { CalibrationResult, StaticIndices } from '@/lib/sensors/statics';
import { fixedBy, scatter, spreadFmt, xyOption } from './charts';

interface Props {
  spec: SensorSpec;
  cal: CalibrationResult;
  idx: StaticIndices;
  cycles: number;
}

export function CalibrationView({ spec, cal, idx, cycles }: Props) {
  const { palette } = useTheme();
  const fmtY = useMemo(() => fixedBy(idx.yFS), [idx.yFS]);
  const sUnit = `${spec.output.unit}/${spec.input.unit}`;

  const calOption = useMemo(() => {
    const upPts: number[][] = [];
    const dnPts: number[][] = [];
    for (let j = 0; j < cal.up.length; j++) {
      for (let i = 0; i < cal.x.length; i++) {
        upPts.push([cal.x[i], cal.up[j][i]]);
        dnPts.push([cal.x[i], cal.down[j][i]]);
      }
    }
    const lsLine = [
      [cal.x[0], idx.sensitivity * cal.x[0] + idx.intercept],
      [cal.x[cal.x.length - 1], idx.sensitivity * cal.x[cal.x.length - 1] + idx.intercept],
    ];
    const epLine = [
      [cal.x[0], idx.epSlope * cal.x[0] + idx.epIntercept],
      [cal.x[cal.x.length - 1], idx.epSlope * cal.x[cal.x.length - 1] + idx.epIntercept],
    ];
    const xSpread = cal.x[cal.x.length - 1] - cal.x[0];
    return xyOption(palette, {
      legend: true,
      grid: { top: 48 },
      x: { name: `${spec.input.name} (${spec.input.unit})`, min: cal.x[0], max: cal.x[cal.x.length - 1], formatter: spreadFmt(xSpread) },
      y: { name: `${spec.output.name} (${spec.output.unit})`, formatter: spreadFmt(idx.yFS) },
      series: [
        scatter('正行程测点', upPts, palette.series[0], { symbolSize: 6, itemStyle: { color: palette.series[0], opacity: 0.72 } }),
        scatter('反行程测点', dnPts, palette.series[2], { symbol: 'diamond', symbolSize: 6, itemStyle: { color: palette.series[2], opacity: 0.72 } }),
        line('正行程均值', zip(cal.x, idx.meanUp), palette.series[0], { lineStyle: { width: 1.6, color: palette.series[0] } }),
        line('反行程均值', zip(cal.x, idx.meanDown), palette.series[2], { lineStyle: { width: 1.6, color: palette.series[2] } }),
        line('最小二乘直线', lsLine, palette.series[1], { lineStyle: { width: 2, type: 'dashed', color: palette.series[1] } }),
        line('端基参考线', epLine, palette.series[3], { lineStyle: { width: 1.2, type: 'dotted', color: palette.series[3] } }),
      ],
    });
  }, [palette, spec, cal, idx]);

  const resOption = useMemo(() => {
    const hystDiff = idx.meanUp.map((u, i) => u - idx.meanDown[i]);
    const resPct = idx.residualLS.map((r) => (idx.yFS > 0 ? (r / idx.yFS) * 100 : 0));
    const hystPct = hystDiff.map((d) => (idx.yFS > 0 ? (d / idx.yFS) * 100 : 0));
    const xSpread = cal.x[cal.x.length - 1] - cal.x[0];
    const maxAbs = Math.max(...resPct.map(Math.abs), ...hystPct.map(Math.abs), 0.05);
    return xyOption(palette, {
      legend: true,
      grid: { top: 48 },
      x: { name: `${spec.input.name} (${spec.input.unit})`, min: cal.x[0], max: cal.x[cal.x.length - 1], formatter: spreadFmt(xSpread) },
      y: { name: '相对满量程偏差 (%FS)', formatter: spreadFmt(maxAbs * 2) },
      series: [
        line('拟合残差 (ȳ − y_LS)', zip(cal.x, resPct), palette.series[1], {
          showSymbol: true,
          symbolSize: 6,
          lineStyle: { width: 1.8, color: palette.series[1] },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { width: 1, type: 'dashed', color: palette.gridStrong },
            data: [{ yAxis: 0 }],
          },
        }),
        line('正反行程差 (ȳ_up − ȳ_down)', zip(cal.x, hystPct), palette.series[2], {
          showSymbol: true,
          symbol: 'diamond',
          symbolSize: 6,
          lineStyle: { width: 1.8, color: palette.series[2] },
        }),
      ],
    });
  }, [palette, spec, cal.x, idx]);

  return (
    <div className="stack">
      <ReadoutGrid cols={4}>
        <Readout label="标定灵敏度 S" value={fmtNum(idx.sensitivity, 4)} unit={sUnit} tone="accent" testId="cal-sens" sub={`R² = ${idx.r2.toFixed(6)}`} />
        <Readout label="线性度 δ_L (LS)" value={fmtNum(idx.linearityLS, 3)} unit="%FS" tone="ch2" testId="cal-lin" sub={`端基法 ${fmtNum(idx.linearityEndpoint, 3)} %FS`} />
        <Readout label="迟滞 δ_H" value={fmtNum(idx.hysteresis, 3)} unit="%FS" tone="ch3" testId="cal-hyst" sub="max|ȳ_up − ȳ_down| / Y_FS" />
        <Readout label="重复性 δ_R" value={fmtNum(idx.repeatability, 3)} unit="%FS" tone="ch1" testId="cal-rep" sub={`系数 c = ${Number.isFinite(idx.coef) ? idx.coef.toFixed(2) : '—'}`} />
      </ReadoutGrid>

      <ReadoutGrid cols={4}>
        <Readout label="综合静态误差" value={fmtNum(idx.accuracy, 3)} unit="%FS" tone="ok" sub="√(δ_L² + δ_H² + δ_R²)" />
        <Readout label="最大实验标准差 σ_max" value={fmtNum(idx.sigmaMax, 4)} unit={spec.output.unit} sub={`合并 σ = ${fmtNum(idx.sigmaPooled, 4)}`} />
        <Readout label="零点漂移 D₀" value={fmtNum(idx.zeroDrift, 3)} unit="%FS" sub={`Δy₀ = ${fmtNum(idx.zeroDriftAbs, 4)} ${spec.output.unit}`} />
        <Readout
          label="分辨力 Δx_min"
          value={idx.resolution > 0 ? fmtNum(idx.resolution, 4) : '连续'}
          unit={idx.resolution > 0 ? spec.input.unit : undefined}
          sub={idx.resolutionPct > 0 ? `${fmtNum(idx.resolutionPct, 3)} %FS` : '未设量化步长'}
        />
      </ReadoutGrid>

      <div className="grid-2">
        <Panel
          title="多循环正反行程标定曲线"
          subtitle={`${cal.x.length} 点 × ${cycles} 循环（正/反行程共 ${cal.x.length * cycles * 2} 个读数）`}
        >
          <EChart option={calOption} height={300} data-testid="chart-cal" />
        </Panel>
        <Panel title="拟合残差与迟滞回差分析" subtitle="分别表征非线性误差与正反行程不重合度">
          <EChart option={resOption} height={300} data-testid="chart-cal-res" />
        </Panel>
      </div>

      <Panel
        title="静态标定汇总数据表"
        subtitle={`拟合方程：y = ${fmtNum(idx.sensitivity, 5)}·x ${idx.intercept >= 0 ? '+' : '−'} ${fmtNum(Math.abs(idx.intercept), 5)} (${spec.output.unit})`}
        actions={<Badge tone="accent">Y_FS = {fmtNum(idx.yFS, 4)} {spec.output.unit}</Badge>}
      >
        <div className="sen-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>序号</th>
                <th>输入 {spec.input.name} ({spec.input.unit})</th>
                <th>正行程均值 ({spec.output.unit})</th>
                <th>反行程均值 ({spec.output.unit})</th>
                <th>总均值 ȳ ({spec.output.unit})</th>
                <th>LS 残差 ({spec.output.unit})</th>
                <th>迟滞差 ΔH ({spec.output.unit})</th>
                <th>s_up / s_down</th>
              </tr>
            </thead>
            <tbody className="mono">
              {cal.x.map((xi, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{fmtNum(xi, 4)}</td>
                  <td>{fmtY(idx.meanUp[i])}</td>
                  <td>{fmtY(idx.meanDown[i])}</td>
                  <td>{fmtY(idx.mean[i])}</td>
                  <td>{fmtY(idx.residualLS[i])}</td>
                  <td>{fmtY(idx.meanUp[i] - idx.meanDown[i])}</td>
                  <td>
                    {fmtNum(idx.sUp[i], 3)} / {fmtNum(idx.sDown[i], 3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
