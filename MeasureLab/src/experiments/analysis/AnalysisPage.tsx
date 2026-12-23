import { useCallback, useMemo, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { Tex } from '@/components/Tex';
import {
  Badge,
  Button,
  ControlGroup,
  Led,
  Panel,
  Readout,
  ReadoutGrid,
  Segmented,
  Select,
  Slider,
  Toggle,
} from '@/components/ui';
import { fmtNum } from '@/components/chart';
import { useTheme } from '@/theme';
import {
  analyzeSystem,
  formatPoly,
  itemsToRoots,
  parsePoly,
  rootsToItems,
  SYSTEM_PRESETS,
  validateRational,
  zpkToPolys,
  type LoopSystem,
  type RootItem,
} from '@/lib/control/analysis';
import { polyToTex, roots, trim } from '@/lib/math/poly';
import { cabs, formatComplex } from '@/lib/math/complex';
import type { RecordSnapshot } from '@/lib/data/store';
import { buildBodeOption, buildNyquistOption, buildRootLocusOption, buildTimeOption } from './charts';
import { ANALYSIS_DOC } from './doc';
import './analysis.css';

type EditMode = 'poly' | 'zpk';
type ViewMode = 'all' | 'bode' | 'nyquist' | 'rlocus' | 'time';
type TimeMode = 'step' | 'impulse';

function buildLoopTex(sys: LoopSystem): string {
  const numTex = polyToTex(sys.num, 's', 3);
  const denTex = polyToTex(sys.den, 's', 3);
  const kStr = fmtNum(sys.K, 3);
  const delayTex = sys.tau > 0 ? `\\,e^{-${fmtNum(sys.tau, 3)}s}` : '';
  return `L(s) = ${kStr} \\cdot \\frac{${numTex}}{${denTex}}${delayTex}`;
}

function fmtMetric(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return v === Infinity ? '∞' : v === -Infinity ? '−∞' : '—';
  return fmtNum(v, digits);
}

export default function AnalysisPage() {
  const { palette } = useTheme();
  const initial = SYSTEM_PRESETS[0];

  const [presetId, setPresetId] = useState<string>(initial.id);
  const [sys, setSys] = useState<LoopSystem>({ ...initial.sys });
  const [kRange, setKRange] = useState<[number, number]>(initial.kRange);
  const [padeOrder, setPadeOrder] = useState<number>(initial.padeOrder ?? 3);

  // 系数文本编辑态
  const [editMode, setEditMode] = useState<EditMode>('poly');
  const [numText, setNumText] = useState<string>(() => formatPoly(initial.sys.num));
  const [denText, setDenText] = useState<string>(() => formatPoly(initial.sys.den));
  const [polyError, setPolyError] = useState<string | null>(null);

  // ZPK 交互编辑态
  const [zpkK0, setZpkK0] = useState<number>(() => trim(initial.sys.num)[0] / trim(initial.sys.den)[0]);
  const [zpkZeros, setZpkZeros] = useState<RootItem[]>(() => rootsToItems(roots(initial.sys.num)));
  const [zpkPoles, setZpkPoles] = useState<RootItem[]>(() => rootsToItems(roots(initial.sys.den)));

  // 显示与时域选项
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [timeMode, setTimeMode] = useState<TimeMode>('step');
  const [showOpenLoop, setShowOpenLoop] = useState<boolean>(false);
  const [autoTend, setAutoTend] = useState<boolean>(true);
  const [manualTend, setManualTend] = useState<number>(12);

  // 同步 ZPK 状态辅助函数
  const syncZpkFromPoly = useCallback((num: number[], den: number[]) => {
    const tn = trim(num);
    const td = trim(den);
    setZpkK0(Number((tn[0] / td[0]).toPrecision(5)));
    setZpkZeros(rootsToItems(roots(tn)));
    setZpkPoles(rootsToItems(roots(td)));
  }, []);

  // 选择预设
  const handleSelectPreset = useCallback(
    (id: string) => {
      const p = SYSTEM_PRESETS.find((x) => x.id === id);
      if (!p) return;
      setPresetId(id);
      setSys({ ...p.sys });
      setKRange(p.kRange);
      setPadeOrder(p.padeOrder ?? 3);
      setNumText(formatPoly(p.sys.num));
      setDenText(formatPoly(p.sys.den));
      setPolyError(null);
      syncZpkFromPoly(p.sys.num, p.sys.den);
    },
    [syncZpkFromPoly],
  );

  // 应用系数输入
  const applyPolyText = useCallback(
    (nStr: string, dStr: string) => {
      const n = parsePoly(nStr);
      const d = parsePoly(dStr);
      if (!n) {
        setPolyError('分子系数格式无效（请用空格或逗号分隔实数，且不能全为零）');
        return;
      }
      if (!d) {
        setPolyError('分母系数格式无效（请用空格或逗号分隔实数，且不能全为零）');
        return;
      }
      const err = validateRational(n, d);
      if (err) {
        setPolyError(err);
        return;
      }
      setPolyError(null);
      setSys((prev) => ({ ...prev, num: n, den: d }));
      syncZpkFromPoly(n, d);
    },
    [syncZpkFromPoly],
  );

  // 应用 ZPK 修改
  const applyZpk = useCallback((zeros: RootItem[], poles: RootItem[], k0: number) => {
    setZpkZeros(zeros);
    setZpkPoles(poles);
    setZpkK0(k0);
    const zr = itemsToRoots(zeros);
    const pr = itemsToRoots(poles);
    if (zr.length > pr.length) {
      setPolyError('零点个数多于极点个数：系统非真，请增加极点或删减零点');
      return;
    }
    if (!Number.isFinite(k0) || k0 === 0) {
      setPolyError('前置增益 k₀ 必须为非零有限实数');
      return;
    }
    const { num, den } = zpkToPolys(zr, pr, k0);
    setPolyError(null);
    setSys((prev) => ({ ...prev, num, den }));
    setNumText(formatPoly(num));
    setDenText(formatPoly(den));
  }, []);

  // 实时计算全部频域、根轨迹、时域与劳斯表结果
  const result = useMemo(
    () =>
      analyzeSystem(sys, {
        padeOrder,
        tEnd: autoTend ? undefined : manualTend,
      }),
    [sys, padeOrder, autoTend, manualTend],
  );

  const { bode, nyquist, rlocus, time, routh, errConst } = result;
  const activePreset = SYSTEM_PRESETS.find((p) => p.id === presetId);
  const firstKc = rlocus.jwCrossings[0]?.Kc;

  // 四大图表配置
  const bodeOpt = useMemo(() => buildBodeOption(palette, bode), [palette, bode]);
  const nyquistOpt = useMemo(() => buildNyquistOption(palette, nyquist), [palette, nyquist]);
  const rlocusOpt = useMemo(() => buildRootLocusOption(palette, rlocus), [palette, rlocus]);
  const timeOpt = useMemo(
    () => buildTimeOption(palette, time, timeMode, showOpenLoop),
    [palette, time, timeMode, showOpenLoop],
  );

  const loopTex = useMemo(() => buildLoopTex(sys), [sys]);

  // 稳定性徽章
  const stabTone = routh.status === 'stable' ? 'ok' : routh.status === 'marginal' ? 'warn' : 'danger';
  const stabLabel = routh.status === 'stable' ? '闭环稳定' : routh.status === 'marginal' ? '临界稳定' : '闭环不稳定';

  // 记录与 CSV 导出快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const m = bode.margins;
    const tm = time.metrics;
    return {
      params: {
        '分子 N(s)': formatPoly(sys.num),
        '分母 D(s)': formatPoly(sys.den),
        '开环增益 K': Number(sys.K.toPrecision(4)),
        '纯滞后 τ (s)': sys.tau,
        'Padé 阶次': padeOrder,
      },
      metrics: {
        稳定性: stabLabel,
        '增益裕度 GM (dB)': fmtMetric(m.gmDb, 4),
        '相位裕度 PM (°)': fmtMetric(m.pmDeg, 4),
        '增益穿越 ωc (rad/s)': fmtMetric(m.wc, 4),
        '相位穿越 ωg (rad/s)': fmtMetric(m.wg, 4),
        '超调量 σ% (%)': fmtMetric(tm.overshootPct, 4),
        '峰值时间 tp (s)': fmtMetric(tm.tp, 4),
        '上升时间 tr (s)': fmtMetric(tm.tr, 4),
        '调节时间 ts(2%) (s)': fmtMetric(tm.ts2, 4),
        '稳态值 yss': fmtMetric(tm.yss, 4),
        '稳态误差 ess': fmtMetric(tm.ess, 4),
        '劳斯表首列变号': routh.signChanges,
        '奈奎斯特 (P, N, Z)': `(${nyquist.P}, ${nyquist.N}, ${nyquist.Z})`,
      },
      series: [
        {
          name: 'bode',
          columns: ['ω (rad/s)', '幅值 (dB)', '相位 (°)'],
          rows: bode.points.map((pt) => [
            Number(pt.w.toPrecision(5)),
            Number(pt.magDb.toFixed(4)),
            Number(pt.phaseDeg.toFixed(4)),
          ]),
        },
        {
          name: timeMode === 'step' ? 'step-response' : 'impulse-response',
          columns: ['t (s)', '闭环输出 y(t)', '开环输出 y_ol(t)'],
          rows: (timeMode === 'step' ? time.closedStep : time.closedImpulse).t.map((ti, i) => [
            Number(ti.toFixed(4)),
            Number(((timeMode === 'step' ? time.closedStep : time.closedImpulse).y[i] ?? NaN).toFixed(5)),
            Number(((timeMode === 'step' ? time.openStep : time.openImpulse).y[i] ?? NaN).toFixed(5)),
          ]),
        },
      ],
    };
  }, [bode, nyquist, padeOrder, routh.signChanges, stabLabel, sys, time, timeMode]);

  const chartHeight = viewMode === 'all' ? 310 : 460;

  return (
    <LabPage
      id="analysis"
      doc={ANALYSIS_DOC}
      actions={<RecordActions experimentId="analysis" getSnapshot={getSnapshot} />}
    >
      <div className="lab-layout anl-layout">
        {/* ============================ 左侧控制栏 ============================ */}
        <div className="lab-controls">
          <Panel title="传递函数配置" subtitle="单位负反馈">
            <div className="stack">
              <Select
                label="典型系统预设"
                value={presetId}
                testId="preset-select"
                options={SYSTEM_PRESETS.map((p) => ({ value: p.id, label: p.name }))}
                onChange={handleSelectPreset}
              />
              {activePreset && <div className="anl-preset-desc">{activePreset.shortDesc}</div>}

              <div className="anl-tf-card" data-testid="tf-preview">
                <Tex block>{loopTex}</Tex>
              </div>

              <ControlGroup title="开环增益与滞后">
                <Slider
                  label="开环增益 K"
                  value={sys.K}
                  min={kRange[0]}
                  max={kRange[1]}
                  step={0.05}
                  log
                  testId="gain-k"
                  onChange={(K) => setSys((prev) => ({ ...prev, K }))}
                />
                {Number.isFinite(firstKc) && (
                  <div className="row">
                    <Button
                      variant="ghost"
                      className="anl-mini-btn"
                      onClick={() => {
                        const kc = Number(firstKc!.toPrecision(4));
                        setKRange(([lo, hi]) => [Math.min(lo, kc * 0.1), Math.max(hi, kc * 2.5)]);
                        setSys((prev) => ({ ...prev, K: kc }));
                      }}
                      data-testid="set-kc-btn"
                    >
                      设为临界增益 Kc = {fmtNum(firstKc!, 4)}
                    </Button>
                  </div>
                )}

                <Slider
                  label="纯滞后时间 τ"
                  value={sys.tau}
                  min={0}
                  max={3}
                  step={0.05}
                  unit="s"
                  testId="delay-tau"
                  onChange={(tau) => setSys((prev) => ({ ...prev, tau }))}
                />
                {sys.tau > 0 && (
                  <Select
                    label="Padé 近似阶次"
                    value={String(padeOrder)}
                    testId="pade-order"
                    options={[
                      { value: '1', label: '1 阶 Padé' },
                      { value: '2', label: '2 阶 Padé' },
                      { value: '3', label: '3 阶 Padé（推荐）' },
                      { value: '4', label: '4 阶 Padé' },
                    ]}
                    onChange={(v) => setPadeOrder(Number(v))}
                  />
                )}
              </ControlGroup>

              <ControlGroup title="模型参数编辑">
                <Segmented<EditMode>
                  value={editMode}
                  size="sm"
                  testId="edit-mode"
                  options={[
                    { value: 'poly', label: '多项式系数' },
                    { value: 'zpk', label: '零极点 ZPK' },
                  ]}
                  onChange={(m) => {
                    setEditMode(m);
                    if (m === 'zpk') syncZpkFromPoly(sys.num, sys.den);
                  }}
                />

                {editMode === 'poly' ? (
                  <div className="stack">
                    <div className="anl-input-row">
                      <label htmlFor="anl-num">
                        <span>分子 N(s)（降幂）</span>
                        <span className="muted">例: 1 2</span>
                      </label>
                      <input
                        id="anl-num"
                        data-testid="num-input"
                        className={`anl-text-input ${polyError ? 'error' : ''}`}
                        value={numText}
                        onChange={(e) => {
                          setNumText(e.target.value);
                          applyPolyText(e.target.value, denText);
                        }}
                      />
                    </div>
                    <div className="anl-input-row">
                      <label htmlFor="anl-den">
                        <span>分母 D(s)（降幂）</span>
                        <span className="muted">例: 1 3 2 0</span>
                      </label>
                      <input
                        id="anl-den"
                        data-testid="den-input"
                        className={`anl-text-input ${polyError ? 'error' : ''}`}
                        value={denText}
                        onChange={(e) => {
                          setDenText(e.target.value);
                          applyPolyText(numText, e.target.value);
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="stack">
                    <div className="anl-input-row">
                      <label htmlFor="anl-k0">
                        <span>前置增益 k₀</span>
                      </label>
                      <input
                        id="anl-k0"
                        type="number"
                        step="0.1"
                        className="anl-zpk-num"
                        value={zpkK0}
                        onChange={(e) => applyZpk(zpkZeros, zpkPoles, Number(e.target.value))}
                      />
                    </div>

                    {/* 零点列表 */}
                    <div className="anl-zpk-section">
                      <div className="anl-zpk-head">
                        <span>零点 Z ({itemsToRoots(zpkZeros).length})</span>
                        <div className="anl-zpk-btns">
                          <button
                            type="button"
                            className="anl-mini-btn"
                            onClick={() => applyZpk([...zpkZeros, { kind: 'real', re: -2, im: 0 }], zpkPoles, zpkK0)}
                          >
                            +实零点
                          </button>
                          <button
                            type="button"
                            className="anl-mini-btn"
                            onClick={() => applyZpk([...zpkZeros, { kind: 'pair', re: -1, im: 2 }], zpkPoles, zpkK0)}
                          >
                            +共轭对
                          </button>
                        </div>
                      </div>
                      {zpkZeros.map((z, idx) => (
                        <div key={`z-${idx}`} className={`anl-zpk-row ${z.kind === 'real' ? 'real' : ''}`}>
                          <span className="anl-zpk-tag">{z.kind === 'real' ? '实' : '±j'}</span>
                          <input
                            type="number"
                            step="0.2"
                            className="anl-zpk-num"
                            aria-label={`零点 ${idx + 1} 实部`}
                            value={z.re}
                            onChange={(e) => {
                              const next = zpkZeros.map((it, i) => (i === idx ? { ...it, re: Number(e.target.value) } : it));
                              applyZpk(next, zpkPoles, zpkK0);
                            }}
                          />
                          {z.kind === 'pair' && (
                            <input
                              type="number"
                              step="0.2"
                              min="0.05"
                              className="anl-zpk-num"
                              aria-label={`零点 ${idx + 1} 虚部`}
                              value={z.im}
                              onChange={(e) => {
                                const next = zpkZeros.map((it, i) =>
                                  i === idx ? { ...it, im: Math.max(0.05, Number(e.target.value)) } : it,
                                );
                                applyZpk(next, zpkPoles, zpkK0);
                              }}
                            />
                          )}
                          <button
                            type="button"
                            className="anl-mini-btn danger"
                            title="删除零点"
                            onClick={() => applyZpk(zpkZeros.filter((_, i) => i !== idx), zpkPoles, zpkK0)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* 极点列表 */}
                    <div className="anl-zpk-section">
                      <div className="anl-zpk-head">
                        <span>极点 P ({itemsToRoots(zpkPoles).length})</span>
                        <div className="anl-zpk-btns">
                          <button
                            type="button"
                            className="anl-mini-btn"
                            onClick={() => applyZpk(zpkZeros, [...zpkPoles, { kind: 'real', re: -1, im: 0 }], zpkK0)}
                          >
                            +实极点
                          </button>
                          <button
                            type="button"
                            className="anl-mini-btn"
                            onClick={() => applyZpk(zpkZeros, [...zpkPoles, { kind: 'pair', re: -1, im: 2 }], zpkK0)}
                          >
                            +共轭对
                          </button>
                        </div>
                      </div>
                      {zpkPoles.map((p, idx) => (
                        <div key={`p-${idx}`} className={`anl-zpk-row ${p.kind === 'real' ? 'real' : ''}`}>
                          <span className="anl-zpk-tag">{p.kind === 'real' ? '实' : '±j'}</span>
                          <input
                            type="number"
                            step="0.2"
                            className="anl-zpk-num"
                            aria-label={`极点 ${idx + 1} 实部`}
                            value={p.re}
                            onChange={(e) => {
                              const next = zpkPoles.map((it, i) => (i === idx ? { ...it, re: Number(e.target.value) } : it));
                              applyZpk(zpkZeros, next, zpkK0);
                            }}
                          />
                          {p.kind === 'pair' && (
                            <input
                              type="number"
                              step="0.2"
                              min="0.05"
                              className="anl-zpk-num"
                              aria-label={`极点 ${idx + 1} 虚部`}
                              value={p.im}
                              onChange={(e) => {
                                const next = zpkPoles.map((it, i) =>
                                  i === idx ? { ...it, im: Math.max(0.05, Number(e.target.value)) } : it,
                                );
                                applyZpk(zpkZeros, next, zpkK0);
                              }}
                            />
                          )}
                          <button
                            type="button"
                            className="anl-mini-btn danger"
                            title="删除极点"
                            disabled={zpkPoles.length <= 1}
                            onClick={() => applyZpk(zpkZeros, zpkPoles.filter((_, i) => i !== idx), zpkK0)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {polyError && <div className="anl-error-msg">{polyError}</div>}
              </ControlGroup>
            </div>
          </Panel>

          <Panel title="时域与视图设置">
            <div className="stack">
              <Segmented<TimeMode>
                value={timeMode}
                size="sm"
                testId="time-mode"
                options={[
                  { value: 'step', label: '单位阶跃响应' },
                  { value: 'impulse', label: '单位脉冲响应' },
                ]}
                onChange={setTimeMode}
              />
              <Toggle
                label="叠加开环响应曲线"
                checked={showOpenLoop}
                testId="show-open-loop"
                onChange={setShowOpenLoop}
              />
              <Toggle
                label="自适应仿真时长"
                checked={autoTend}
                testId="auto-tend"
                onChange={setAutoTend}
              />
              {!autoTend && (
                <Slider
                  label="仿真时长 T"
                  value={manualTend}
                  min={2}
                  max={60}
                  step={1}
                  unit="s"
                  onChange={setManualTend}
                />
              )}
            </div>
          </Panel>
        </div>

        {/* ============================ 右侧主分析区 ============================ */}
        <div className="lab-main">
          {/* 顶部稳定性横幅 + 视图切换 */}
          <div className="anl-status-bar">
            <div className="anl-status-left">
              <Led on tone={stabTone} />
              <span data-testid="stability-badge">
                <Badge tone={stabTone}>{stabLabel}</Badge>
              </span>
              <span className="anl-status-text">{routh.summary}</span>
            </div>
            <Segmented<ViewMode>
              value={viewMode}
              size="sm"
              testId="view-mode"
              options={[
                { value: 'all', label: '四象限' },
                { value: 'bode', label: '伯德图' },
                { value: 'nyquist', label: '奈奎斯特' },
                { value: 'rlocus', label: '根轨迹' },
                { value: 'time', label: '时域响应' },
              ]}
              onChange={setViewMode}
            />
          </div>

          {/* 频域 & 时域关键指标读数条 */}
          <ReadoutGrid cols={6}>
            <Readout
              label="增益裕度 GM"
              value={fmtMetric(bode.margins.gmDb, 3)}
              unit={Number.isFinite(bode.margins.gmDb) ? 'dB' : undefined}
              tone={bode.margins.gmDb > 0 ? 'ok' : 'danger'}
              sub={Number.isFinite(bode.margins.wg) ? `ωg = ${fmtNum(bode.margins.wg, 3)} rad/s` : '无相位穿越'}
              testId="readout-gm"
            />
            <Readout
              label="相位裕度 PM"
              value={fmtMetric(bode.margins.pmDeg, 3)}
              unit={Number.isFinite(bode.margins.pmDeg) ? '°' : undefined}
              tone={bode.margins.pmDeg > 0 ? 'accent' : 'danger'}
              sub={Number.isFinite(bode.margins.wc) ? `ωc = ${fmtNum(bode.margins.wc, 3)} rad/s` : '无增益穿越'}
              testId="readout-pm"
            />
            <Readout
              label="超调量 σ%"
              value={fmtMetric(time.metrics.overshootPct, 3)}
              unit={Number.isFinite(time.metrics.overshootPct) ? '%' : undefined}
              tone="ch1"
              sub={Number.isFinite(time.metrics.yp) ? `峰值 yp = ${fmtNum(time.metrics.yp, 3)}` : '—'}
              testId="readout-overshoot"
            />
            <Readout
              label="峰值时间 tp"
              value={fmtMetric(time.metrics.tp, 3)}
              unit={Number.isFinite(time.metrics.tp) ? 's' : undefined}
              tone="ch2"
              sub={Number.isFinite(time.metrics.tr) ? `上升 tr = ${fmtNum(time.metrics.tr, 3)} s` : '无超调峰值'}
              testId="readout-tp"
            />
            <Readout
              label="调节时间 ts(2%)"
              value={fmtMetric(time.metrics.ts2, 3)}
              unit={Number.isFinite(time.metrics.ts2) ? 's' : undefined}
              tone="ch3"
              sub={Number.isFinite(time.metrics.ts5) ? `5% 带 ${fmtNum(time.metrics.ts5, 3)} s` : '—'}
              testId="readout-ts"
            />
            <Readout
              label="稳态值 yss"
              value={fmtMetric(time.metrics.yss, 3)}
              tone="ch4"
              sub={
                Number.isFinite(time.metrics.ess)
                  ? `ess = ${fmtNum(time.metrics.ess, 3)} · ${errConst.type} 型`
                  : `${errConst.type} 型系统`
              }
              testId="readout-ess"
            />
          </ReadoutGrid>

          {/* 四大核心图表区 */}
          <div className={`anl-charts-grid ${viewMode !== 'all' ? 'single' : ''}`}>
            {(viewMode === 'all' || viewMode === 'bode') && (
              <Panel
                title="伯德图（Bode）"
                subtitle="幅频 / 展开相频"
                actions={
                  <div className="anl-chart-meta">
                    <span>ωb={fmtMetric(bode.margins.bandwidth, 3)}</span>
                    <span>Mr={fmtMetric(bode.margins.mrDb, 3)}dB</span>
                  </div>
                }
              >
                <EChart option={bodeOpt} height={chartHeight} data-testid="chart-bode" />
              </Panel>
            )}

            {(viewMode === 'all' || viewMode === 'nyquist') && (
              <Panel
                title="奈奎斯特图（Nyquist）"
                subtitle="Z = P − N"
                actions={
                  <Badge tone={nyquist.stable ? 'ok' : 'danger'}>
                    P={nyquist.P}, N={nyquist.N}, Z={nyquist.Z}
                  </Badge>
                }
              >
                <EChart option={nyquistOpt} height={chartHeight} data-testid="chart-nyquist" />
              </Panel>
            )}

            {(viewMode === 'all' || viewMode === 'rlocus') && (
              <Panel
                title="根轨迹（Root Locus）"
                subtitle={`K = ${fmtNum(sys.K, 3)}`}
                actions={
                  <div className="anl-chart-meta">
                    {rlocus.asymptotes && <span>σa={fmtNum(rlocus.asymptotes.centroid, 3)}</span>}
                    {firstKc !== undefined && (
                      <span>
                        Kc={fmtNum(firstKc, 3)}, ω={fmtNum(rlocus.jwCrossings[0].omega, 3)}
                      </span>
                    )}
                  </div>
                }
              >
                <EChart option={rlocusOpt} height={chartHeight} data-testid="chart-rlocus" />
              </Panel>
            )}

            {(viewMode === 'all' || viewMode === 'time') && (
              <Panel
                title={timeMode === 'step' ? '单位阶跃响应' : '单位脉冲响应'}
                subtitle={showOpenLoop ? '闭环 vs 开环' : '单位负反馈闭环'}
                actions={
                  <div className="anl-chart-meta">
                    <span>T={time.tEnd}s</span>
                    {sys.tau > 0 && <span>Padé {padeOrder}阶</span>}
                  </div>
                }
              >
                <EChart option={timeOpt} height={chartHeight} data-testid="chart-time" />
              </Panel>
            )}
          </div>

          {/* 下方稳定性分析面板：劳斯表 + 闭环极点与误差系数 */}
          <div className="grid-2">
            <Panel
              title="劳斯表（Routh Array）"
              subtitle={`首列变号 ${routh.signChanges} 次`}
              actions={<Badge tone={stabTone}>{stabLabel}</Badge>}
            >
              <div className="table-wrap">
                <table className="anl-routh-table" data-testid="routh-table">
                  <thead>
                    <tr>
                      <th>幂次</th>
                      {routh.rows[0]?.display.map((_, ci) => (
                        <th key={ci}>列 {ci + 1}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {routh.rows.map((row, ri) => {
                      const prevVal = ri > 0 ? routh.rows[ri - 1].values[0] : row.values[0];
                      const flipped = ri > 0 && prevVal * row.values[0] < 0;
                      return (
                        <tr key={row.label}>
                          <td>
                            <Tex>{row.label}</Tex>
                          </td>
                          {row.display.map((cell, ci) => (
                            <td
                              key={ci}
                              className={
                                ci === 0 ? (flipped ? 'anl-routh-signflip' : 'anl-routh-first') : undefined
                              }
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="anl-routh-note">
                <span>RHP 极点数 = {routh.rhpCount}</span>
                <span>·</span>
                <span>虚轴极点数 = {routh.jwCount}</span>
                {routh.hasEpsilon && <Badge tone="warn">首列零元已用 ε 替代</Badge>}
                {routh.hasAuxiliaryRow && <Badge tone="warn">全零行已用辅助多项式求导</Badge>}
              </div>
            </Panel>

            <Panel
              title="闭环极点与静态误差系数"
              subtitle={`共 ${routh.poles.length} 个极点`}
              actions={<Badge tone="accent">{errConst.type} 型系统</Badge>}
            >
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>闭环极点 s</th>
                      <th>ωn (rad/s)</th>
                      <th>阻尼比 ζ</th>
                      <th>区域</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routh.poles.map((pole, idx) => {
                      const wn = cabs(pole);
                      const zeta = wn > 1e-9 ? -pole.re / wn : 0;
                      const tol = 1e-5 * Math.max(1, wn);
                      const region =
                        pole.re > tol
                          ? { text: 'RHP', tone: 'danger' as const }
                          : pole.re < -tol
                            ? { text: 'LHP', tone: 'ok' as const }
                            : { text: '虚轴', tone: 'warn' as const };
                      return (
                        <tr key={idx}>
                          <td className="mono">{idx + 1}</td>
                          <td className="mono anl-nowrap">{formatComplex(pole, 4)}</td>
                          <td className="mono">{fmtNum(wn, 4)}</td>
                          <td className="mono">{fmtNum(zeta, 3)}</td>
                          <td>
                            <Badge tone={region.tone}>{region.text}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="anl-err-grid">
                <div className="anl-err-card">
                  <div className="k">静态位置 Kp</div>
                  <div className="v">{fmtMetric(errConst.Kp, 3)}</div>
                  <div className="e">阶跃 ess = {fmtMetric(errConst.essStep, 3)}</div>
                </div>
                <div className="anl-err-card">
                  <div className="k">静态速度 Kv</div>
                  <div className="v">{fmtMetric(errConst.Kv, 3)}</div>
                  <div className="e">斜坡 ess = {fmtMetric(errConst.essRamp, 3)}</div>
                </div>
                <div className="anl-err-card">
                  <div className="k">静态加速度 Ka</div>
                  <div className="v">{fmtMetric(errConst.Ka, 3)}</div>
                  <div className="e">抛物线 ess = {fmtMetric(errConst.essAccel, 3)}</div>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </LabPage>
  );
}
