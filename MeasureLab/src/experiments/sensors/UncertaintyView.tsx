/** 测量误差与不确定度分析视图（GUM / JJF 1059.1） */
import { useMemo } from 'react';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtNum, line } from '@/components/chart';
import { Badge, Panel, Readout, ReadoutGrid } from '@/components/ui';
import { useTheme } from '@/theme';
import { plainSym, type SensorSpec } from '@/lib/sensors/models';
import {
  formatResult,
  normalPdf,
  type Histogram,
  type OutlierResult,
  type UncertaintyBudget,
} from '@/lib/sensors/uncertainty';
import { spreadFmt, xyOption } from './charts';

interface Props {
  spec: SensorSpec;
  values: number[];
  trueVal: number;
  pautaRes: OutlierResult;
  grubbsRes: OutlierResult;
  activeCrit: 'grubbs' | 'pauta';
  alpha: number;
  budget: UncertaintyBudget;
  hist: Histogram;
}

export function UncertaintyView({ spec, values, trueVal, pautaRes, grubbsRes, activeCrit, alpha, budget, hist }: Props) {
  const { palette } = useTheme();
  const activeRes = activeCrit === 'grubbs' ? grubbsRes : pautaRes;
  const outlierSet = useMemo(() => new Set(activeRes.outliers), [activeRes.outliers]);
  const unit = spec.output.unit;
  const sym = plainSym(spec.output.sym);
  const expr = formatResult(sym, budget.mean, budget.U, unit, budget.kLabel);

  // 重复测量序列与粗大误差判别图
  const seqOption = useMemo(() => {
    const okPts: number[][] = [];
    const badPts: number[][] = [];
    values.forEach((v, i) => {
      if (outlierSet.has(i)) badPts.push([i + 1, v]);
      else okPts.push([i + 1, v]);
    });
    const spread = Math.max(...values) - Math.min(...values) || budget.s * 4 || 1;
    const upper3 = budget.mean + 3 * budget.s;
    const lower3 = budget.mean - 3 * budget.s;
    return xyOption(palette, {
      legend: true,
      grid: { top: 48 },
      x: { name: '测量序号 i', min: 1, max: values.length, formatter: (v) => String(Math.round(v)) },
      y: { name: `测量值 (${unit})`, formatter: spreadFmt(spread) },
      series: [
        {
          name: '有效测量值',
          type: 'scatter',
          data: okPts,
          symbolSize: 8,
          itemStyle: { color: palette.series[1] },
        },
        {
          name: '剔除异常值',
          type: 'scatter',
          data: badPts,
          symbol: 'triangle',
          symbolSize: 12,
          itemStyle: { color: palette.danger },
        },
        line('有效均值 ȳ', [
          [1, budget.mean],
          [values.length, budget.mean],
        ], palette.ok, { lineStyle: { width: 1.8, color: palette.ok } }),
        line('真值 y(x₀)', [
          [1, trueVal],
          [values.length, trueVal],
        ], palette.series[0], { lineStyle: { width: 1.4, type: 'dotted', color: palette.series[0] } }),
        line('ȳ ± 3s 界限', [
          [1, upper3],
          [values.length, upper3],
          [NaN, NaN],
          [1, lower3],
          [values.length, lower3],
        ], palette.warn, { lineStyle: { width: 1.2, type: 'dashed', color: palette.warn } }),
      ],
    });
  }, [palette, values, outlierSet, budget, trueVal, unit]);

  // 误差分布直方图 + 正态分布概率密度曲线叠加（期望频数同轴叠加）
  const histOption = useMemo(() => {
    const lo = hist.edges[0];
    const hi = hist.edges[hist.edges.length - 1];
    const span = hi - lo || 1;
    const barData = hist.centers.map((c, i) => [c, hist.counts[i]]);
    const pdfPts: number[][] = [];
    const xStart = Math.min(lo, budget.mean - 3.5 * budget.s);
    const xEnd = Math.max(hi, budget.mean + 3.5 * budget.s);
    for (let i = 0; i <= 120; i++) {
      const x = xStart + ((xEnd - xStart) * i) / 120;
      const expectedCount = budget.s > 0 ? normalPdf(x, budget.mean, budget.s) * budget.n * hist.width : 0;
      pdfPts.push([x, expectedCount]);
    }
    const base = baseOption(palette, { legend: true, grid: { left: 56, right: 20, bottom: 42 } });
    return {
      ...base,
      xAxis: axis(palette, { name: `有效测量值 (${unit})`, min: xStart, max: xEnd, formatter: spreadFmt(span) }),
      yAxis: axis(palette, { name: '频数 / 期望频数', min: 0 }),
      series: [
        {
          name: '测量值直方图',
          type: 'bar',
          data: barData,
          barWidth: '88%',
          itemStyle: { color: palette.accent, opacity: 0.45, borderColor: palette.accent, borderWidth: 1 },
        },
        line('正态分布拟合曲线', pdfPts, palette.series[0], { lineStyle: { width: 2.2, color: palette.series[0] } }),
      ],
    };
  }, [palette, hist, budget, unit]);

  return (
    <div className="stack">
      <div className="sen-expr" data-testid="gum-result">
        <div>
          <div className="sen-expr-label">标准测量结果表达式（JJF 1059.1 / GUM 自动有效数字修约）</div>
          <div className="sen-expr-value">{expr}</div>
        </div>
        <div className="row">
          <Badge tone={activeRes.outliers.length > 0 ? 'danger' : 'ok'}>
            {activeCrit === 'grubbs' ? `格拉布斯 α=${alpha}` : '拉依达 3σ'}：剔除 {activeRes.outliers.length} 点
          </Badge>
          <Badge tone="accent">有效样本 n = {budget.n}</Badge>
        </div>
      </div>

      <ReadoutGrid cols={4}>
        <Readout label="样本均值 ȳ" value={fmtNum(budget.mean, 6)} unit={unit} tone="accent" testId="gum-mean" sub={`真值 ${fmtNum(trueVal, 6)}`} />
        <Readout label="实验标准差 s" value={fmtNum(budget.s, 4)} unit={unit} tone="ch1" testId="gum-s" sub="贝塞尔公式" />
        <Readout label="A 类不确定度 u_A" value={fmtNum(budget.uA, 4)} unit={unit} tone="ch2" testId="gum-ua" sub="u_A = s / √n" />
        <Readout label="B 类不确定度 u_B" value={fmtNum(budget.uB, 4)} unit={unit} tone="ch3" testId="gum-ub" sub="仪器允差评定" />
      </ReadoutGrid>

      <ReadoutGrid cols={4}>
        <Readout label="合成不确定度 u_c" value={fmtNum(budget.uc, 4)} unit={unit} tone="ok" testId="gum-uc" sub="√(u_A² + u_B²)" />
        <Readout label="扩展不确定度 U" value={fmtNum(budget.U, 4)} unit={unit} tone="warn" testId="gum-u" sub={budget.kLabel} />
        <Readout label="相对扩展不确定度" value={Number.isFinite(budget.Urel) ? fmtNum(budget.Urel * 100, 3) : '—'} unit="%" sub="U / |ȳ| × 100%" />
        <Readout
          label="有效自由度 ν_eff"
          value={Number.isFinite(budget.nuEff) ? Math.floor(budget.nuEff) : '∞'}
          sub="Welch–Satterthwaite"
        />
      </ReadoutGrid>

      <div className="grid-2">
        <Panel title="重复测量序列与粗大误差判别" subtitle="红色三角标记当前准则判定的粗大误差点">
          <EChart option={seqOption} height={280} data-testid="chart-seq" />
        </Panel>
        <Panel title="有效测量误差分布直方图与正态曲线" subtitle="剔除异常值后按 N(ȳ, s²) 叠加期望频数曲线">
          <EChart option={histOption} height={280} data-testid="chart-hist" />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel
          title="3σ 准则 vs 格拉布斯准则判别对比"
          subtitle={`拉依达剔除 ${pautaRes.outliers.length} 点 · 格拉布斯(α=${alpha}) 剔除 ${grubbsRes.outliers.length} 点`}
        >
          <div className="sen-table-wrap">
            <table className="data-table sen-compact-table">
              <thead>
                <tr>
                  <th>准则</th>
                  <th>轮次 (n)</th>
                  <th>可疑点</th>
                  <th>统计量 / 临界值</th>
                  <th>结论</th>
                </tr>
              </thead>
              <tbody className="mono">
                {grubbsRes.steps.map((st, idx) => (
                  <tr key={`g-${idx}`} className={st.rejected ? 'sen-row-outlier' : ''}>
                    <td>Grubbs</td>
                    <td>{idx + 1} (n={st.n})</td>
                    <td>#{st.index + 1}</td>
                    <td>G={st.stat.toFixed(3)} / {st.limit.toFixed(3)}</td>
                    <td>{st.rejected ? '剔除' : '保留'}</td>
                  </tr>
                ))}
                {pautaRes.steps.map((st, idx) => (
                  <tr key={`p-${idx}`} className={st.rejected ? 'sen-row-outlier' : ''}>
                    <td>3σ</td>
                    <td>{idx + 1} (n={st.n})</td>
                    <td>#{st.index + 1}</td>
                    <td>|v|={fmtNum(st.stat, 3)} / {fmtNum(st.limit, 3)}</td>
                    <td>{st.rejected ? '剔除' : '保留'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {values.length <= 10 && (
            <p className="sen-note" style={{ marginTop: 8 }}>
              注：当前 n = {values.length} ≤ 10，由数学极值定理 |v_max|/s ≤ (n−1)/√n &lt; 3，拉依达 3σ 准则理论上永不检出粗大误差，小样本应采用格拉布斯准则。
            </p>
          )}
        </Panel>

        <Panel title="重复测量数据明细" subtitle={`共 ${values.length} 次读数（按当前准则标记异常值）`}>
          <div className="sen-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>序号</th>
                  <th>测量值 ({unit})</th>
                  <th>残差 v_i ({unit})</th>
                  <th>|v_i| / s</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody className="mono">
                {values.map((v, i) => {
                  const isBad = outlierSet.has(i);
                  const resid = v - budget.mean;
                  const ratio = budget.s > 0 ? Math.abs(resid) / budget.s : 0;
                  return (
                    <tr key={i} className={isBad ? 'sen-row-outlier' : ''}>
                      <td>{i + 1}</td>
                      <td>{fmtNum(v, 5)}</td>
                      <td>{resid >= 0 ? '+' : ''}{fmtNum(resid, 4)}</td>
                      <td>{ratio.toFixed(2)}</td>
                      <td>
                        <Badge tone={isBad ? 'danger' : 'ok'}>{isBad ? '粗大误差' : '有效'}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
