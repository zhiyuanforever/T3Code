/** 常见传感器特性曲线及测量误差分析 —— 主页面 */
import { useCallback, useMemo, useState } from 'react';
import { LabPage } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { Badge, Button, ControlGroup, Panel, Segmented, Select, Slider, Toggle } from '@/components/ui';
import type { RecordSnapshot } from '@/lib/data/store';
import {
  DEFAULT_PARAMS,
  SENSOR_LIST,
  buildSensor,
  plainSym,
  type SensorId,
  type SensorParams,
} from '@/lib/sensors/models';
import {
  analyzeCurve,
  simulateCalibration,
  staticIndices,
  type RefLine,
} from '@/lib/sensors/statics';
import {
  formatResult,
  grubbsTest,
  histogram,
  pautaTest,
  simulateRepeated,
  uncertaintyBudget,
  type BDist,
  type Coverage,
} from '@/lib/sensors/uncertainty';
import { SensorControls } from './SensorControls';
import { CurveView } from './CurveView';
import { CalibrationView } from './CalibrationView';
import { UncertaintyView } from './UncertaintyView';
import { SENSORS_DOC } from './doc';
import './sensors.css';

type ViewMode = 'curve' | 'calibration' | 'uncertainty';

export default function SensorsPage() {
  const [sensorId, setSensorId] = useState<SensorId>('pt100');
  const [view, setView] = useState<ViewMode>('curve');
  const [params, setParams] = useState<SensorParams>(DEFAULT_PARAMS);

  // 特性曲线视图参数
  const [refLine, setRefLine] = useState<RefLine>('ls');

  // 虚拟标定实验参数
  const [calCfg, setCalCfg] = useState({
    points: 11,
    cycles: 5,
    noisePct: 0.25,
    hystPct: 0.6,
    nonlinPct: 0,
    driftPct: 0.1,
    quantPct: 0,
    repMethod: '3sigma' as '3sigma' | 't',
    seed: 42,
  });

  // 误差与不确定度分析参数
  const [uncCfg, setUncCfg] = useState({
    n: 20,
    sigmaPct: 0.2,
    injectOutlier: true,
    outlierK: 4.2,
    crit: 'grubbs' as 'grubbs' | 'pauta',
    alpha: 0.05 as 0.05 | 0.01,
    bHalfPct: 0.25,
    bDist: 'uniform' as BDist,
    coverage: 'k2' as Coverage,
    seed: 101,
  });

  const setSensorParam = useCallback(<K extends SensorId>(id: K, patch: Partial<SensorParams[K]>) => {
    setParams((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }, []);

  const spec = useMemo(() => buildSensor(sensorId, params), [sensorId, params]);

  // 虚拟标定实时计算
  const calResult = useMemo(
    () =>
      simulateCalibration(spec.f, {
        xmin: spec.xmin,
        xmax: spec.xmax,
        points: calCfg.points,
        cycles: calCfg.cycles,
        noisePct: calCfg.noisePct,
        hystPct: calCfg.hystPct,
        nonlinPct: calCfg.nonlinPct,
        driftPct: calCfg.driftPct,
        quantPct: calCfg.quantPct,
        seed: calCfg.seed,
      }),
    [spec, calCfg],
  );

  const calIndices = useMemo(
    () => staticIndices(calResult, { method: calCfg.repMethod, q: calResult.q }),
    [calResult, calCfg.repMethod],
  );

  // 误差与不确定度实时计算（围绕工作点真值 y(x0)）
  const trueVal = useMemo(() => spec.f(spec.x0), [spec]);
  const spanAbs = useMemo(() => Math.abs(spec.f(spec.xmax) - spec.f(spec.xmin)) || Math.abs(trueVal) || 1, [spec, trueVal]);

  const repValues = useMemo(() => {
    const sigma = (uncCfg.sigmaPct / 100) * spanAbs;
    const outlier = uncCfg.injectOutlier ? { index: Math.floor(uncCfg.n / 3), k: uncCfg.outlierK } : undefined;
    return simulateRepeated(trueVal, sigma, uncCfg.n, uncCfg.seed, outlier);
  }, [trueVal, spanAbs, uncCfg.sigmaPct, uncCfg.injectOutlier, uncCfg.n, uncCfg.outlierK, uncCfg.seed]);

  const pautaRes = useMemo(() => pautaTest(repValues), [repValues]);
  const grubbsRes = useMemo(() => grubbsTest(repValues, uncCfg.alpha), [repValues, uncCfg.alpha]);

  const keptValues = useMemo(() => {
    const res = uncCfg.crit === 'grubbs' ? grubbsRes : pautaRes;
    const vals = res.kept.map((i) => repValues[i]);
    return vals.length >= 2 ? vals : repValues;
  }, [uncCfg.crit, grubbsRes, pautaRes, repValues]);

  const budget = useMemo(
    () =>
      uncertaintyBudget(keptValues, {
        a: (uncCfg.bHalfPct / 100) * spanAbs,
        dist: uncCfg.bDist,
        coverage: uncCfg.coverage,
      }),
    [keptValues, uncCfg.bHalfPct, spanAbs, uncCfg.bDist, uncCfg.coverage],
  );

  const hist = useMemo(() => histogram(keptValues), [keptValues]);

  // 导出与保存记录快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const baseParams: Record<string, string | number | boolean> = {
      传感器: spec.name,
      分析视图: view === 'curve' ? '特性曲线' : view === 'calibration' ? '虚拟标定' : '误差与不确定度',
      输入量程: `[${spec.xmin}, ${spec.xmax}] ${spec.input.unit}`,
      工作点: `${spec.x0} ${spec.input.unit}`,
    };

    if (view === 'curve') {
      const cEp = analyzeCurve(spec.f, spec.xmin, spec.xmax, 'endpoint', 201);
      const cLs = analyzeCurve(spec.f, spec.xmin, spec.xmax, 'ls', 201);
      return {
        params: { ...baseParams, 参考直线: refLine === 'ls' ? '最小二乘法' : '端基法' },
        metrics: {
          [`工作点输出 (${spec.output.unit})`]: Number(spec.f(spec.x0).toPrecision(6)),
          [`最小二乘斜率 (${spec.output.unit}/${spec.input.unit})`]: Number(cLs.slope.toPrecision(5)),
          '最小二乘线性度 (%FS)': Number(cLs.linearity.toFixed(4)),
          '端基法线性度 (%FS)': Number(cEp.linearity.toFixed(4)),
        },
        series: [
          {
            name: `${spec.id}-特性曲线`,
            columns: [
              `${spec.input.name} (${spec.input.unit})`,
              `${spec.output.name} (${spec.output.unit})`,
              `灵敏度 (${spec.output.unit}/${spec.input.unit})`,
              '最小二乘非线性 (%FS)',
              '端基法非线性 (%FS)',
            ],
            rows: cLs.x.map((xi, i) => [xi, cLs.y[i], cLs.dy[i], cLs.errPct[i], cEp.errPct[i]]),
          },
        ],
      };
    }

    if (view === 'calibration') {
      return {
        params: {
          ...baseParams,
          标定点数: calCfg.points,
          循环次数: calCfg.cycles,
          '噪声 (%FS)': calCfg.noisePct,
          '迟滞 (%FS)': calCfg.hystPct,
        },
        metrics: {
          [`灵敏度 (${spec.output.unit}/${spec.input.unit})`]: Number(calIndices.sensitivity.toPrecision(5)),
          '最小二乘线性度 (%FS)': Number(calIndices.linearityLS.toFixed(4)),
          '迟滞 (%FS)': Number(calIndices.hysteresis.toFixed(4)),
          '重复性 (%FS)': Number(calIndices.repeatability.toFixed(4)),
          '综合静态误差 (%FS)': Number(calIndices.accuracy.toFixed(4)),
        },
        series: [
          {
            name: `${spec.id}-标定数据`,
            columns: [
              `${spec.input.name} (${spec.input.unit})`,
              `正行程均值 (${spec.output.unit})`,
              `反行程均值 (${spec.output.unit})`,
              `总均值 (${spec.output.unit})`,
              `LS 残差 (${spec.output.unit})`,
              `正反行程差 (${spec.output.unit})`,
            ],
            rows: calResult.x.map((xi, i) => [
              xi,
              calIndices.meanUp[i],
              calIndices.meanDown[i],
              calIndices.mean[i],
              calIndices.residualLS[i],
              calIndices.meanUp[i] - calIndices.meanDown[i],
            ]),
          },
        ],
      };
    }

    const activeRes = uncCfg.crit === 'grubbs' ? grubbsRes : pautaRes;
    const outlierSet = new Set(activeRes.outliers);
    const expr = formatResult(plainSym(spec.output.sym), budget.mean, budget.U, spec.output.unit, budget.kLabel);
    return {
      params: {
        ...baseParams,
        测量次数: uncCfg.n,
        判别准则: uncCfg.crit === 'grubbs' ? `格拉布斯 (α=${uncCfg.alpha})` : '拉依达 3σ',
        'B类允差半宽 (%FS)': uncCfg.bHalfPct,
        B类分布: uncCfg.bDist,
      },
      metrics: {
        标准结果表达式: expr,
        有效样本数: budget.n,
        剔除异常点数: activeRes.outliers.length,
        [`均值 (${spec.output.unit})`]: Number(budget.mean.toPrecision(6)),
        [`u_A (${spec.output.unit})`]: Number(budget.uA.toPrecision(5)),
        [`u_B (${spec.output.unit})`]: Number(budget.uB.toPrecision(5)),
        [`u_c (${spec.output.unit})`]: Number(budget.uc.toPrecision(5)),
        [`U (${spec.output.unit})`]: Number(budget.U.toPrecision(5)),
      },
      series: [
        {
          name: `${spec.id}-重复测量与误差`,
          columns: ['序号', `测量值 (${spec.output.unit})`, `残差 (${spec.output.unit})`, '是否异常(1=是)'],
          rows: repValues.map((v, i) => [i + 1, v, v - budget.mean, outlierSet.has(i) ? 1 : 0]),
        },
      ],
    };
  }, [spec, view, refLine, calCfg, calIndices, calResult, uncCfg, grubbsRes, pautaRes, budget, repValues]);

  return (
    <LabPage id="sensors" doc={SENSORS_DOC} actions={<RecordActions experimentId="sensors" getSnapshot={getSnapshot} />}>
      <div className="sen-bar">
        <div className="sen-picker" role="tablist" aria-label="选择传感器">
          {SENSOR_LIST.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sensorId === s.id}
              data-testid={`sensor-${s.id}`}
              className={`sen-card ${sensorId === s.id ? 'active' : ''}`}
              onClick={() => setSensorId(s.id)}
            >
              <div className="sen-card-top">
                <span className="sen-card-short">{s.short}</span>
                {sensorId === s.id && <Badge tone="accent">当前</Badge>}
              </div>
              <div className="sen-card-name">{s.name}</div>
              <div className="sen-card-desc">{s.desc}</div>
            </button>
          ))}
        </div>

        <div className="sen-mode-bar">
          <Segmented
            testId="view-mode"
            value={view}
            options={[
              { value: 'curve', label: '① 特性曲线分析' },
              { value: 'calibration', label: '② 虚拟静态标定' },
              { value: 'uncertainty', label: '③ 误差与不确定度 (GUM)' },
            ]}
            onChange={setView}
          />
          <div className="sen-mode-info">
            <span>输入：{spec.input.name} ({spec.input.unit})</span>
            <span>→</span>
            <span>输出：{spec.output.name} ({spec.output.unit})</span>
            <Badge tone="mute">
              量程 [{spec.xmin}, {spec.xmax}] {spec.input.unit}
            </Badge>
          </div>
        </div>
      </div>

      <div className="lab-layout">
        <div className="lab-controls">
          <Panel
            title={`${spec.name} 参数`}
            actions={
              <Button
                variant="ghost"
                icon="reset"
                onClick={() => setParams((prev) => ({ ...prev, [sensorId]: DEFAULT_PARAMS[sensorId] }))}
                data-testid="reset-sensor"
              >
                默认
              </Button>
            }
          >
            <SensorControls id={sensorId} P={params} set={setSensorParam} />
          </Panel>

          {view === 'curve' && (
            <Panel title="典型教学工况预设" subtitle="一键切换对比非线性与补偿效果">
              <div className="sen-preset-list">
                {sensorId === 'pt100' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('pt100', { r0: 100, tmin: 0, tmax: 200, t0: 100 })}>
                      <strong>工业常测区（0 ~ 200 ℃）</strong>
                      <span>Pt100 线性度良好，端基非线性约 0.76%FS</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('pt100', { r0: 100, tmin: -200, tmax: 850, t0: -100 })}>
                      <strong>全温区 CVD 方程（−200 ~ 850 ℃）</strong>
                      <span>观察负温区四次项与高温二次弯曲</span>
                    </button>
                  </>
                )}
                {sensorId === 'tc' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('tc', { tmin: 0, tmax: 1000, t0: 500, tcj: 25 })}>
                      <strong>常温冷端补偿（T₀ = 25 ℃）</strong>
                      <span>对比未补偿与热电势叠加补偿精度</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('tc', { tmin: -200, tmax: 400, t0: -100, tcj: 40 })}>
                      <strong>低温端强非线性区（T = −100 ℃）</strong>
                      <span>塞贝克系数显著下降，直加 T₀ 误差放大</span>
                    </button>
                  </>
                )}
                {sensorId === 'ntc' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('ntc', { model: 'sh', tmin: 0, tmax: 100, t1: 0, t2: 50, t3: 100, bathNoise: 0 })}>
                      <strong>理想恒温槽三点标定（0/50/100 ℃）</strong>
                      <span>对比 S–H 精确反演与 B 值方程偏差</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('ntc', { model: 'sh', tmin: -20, tmax: 120, t1: -10, t2: 40, t3: 110, bathNoise: 15 })}>
                      <strong>宽温区含噪标定（σ = 15 mK）</strong>
                      <span>观察恒温槽误差对 S–H 拟合残差的传递</span>
                    </button>
                  </>
                )}
                {sensorId === 'strain' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('strain', { bridge: 'quarter', epsMax: 2000, eps0: 1000, dT: 30 })}>
                      <strong>1/4 桥温漂演示（ΔT = 30 ℃）</strong>
                      <span>单臂电桥同时存在非线性与温度零漂</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('strain', { bridge: 'full', epsMax: 2000, eps0: 1000, dT: 30 })}>
                      <strong>全桥差动补偿（ΔT = 30 ℃）</strong>
                      <span>灵敏度提高 4 倍，温漂与非线性同步归零</span>
                    </button>
                  </>
                )}
                {sensorId === 'cap' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('cap', { mode: 'single', d0: 1, range: 0.5, x0: 0.2 })}>
                      <strong>单极板变极距（±0.5 mm）</strong>
                      <span>1/(d₀−x) 呈显著双曲非线性</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('cap', { mode: 'ratio', d0: 1, range: 0.5, x0: 0.2 })}>
                      <strong>差动比率式线性化</strong>
                      <span>(C₁−C₂)/(C₁+C₂) = x/d₀ 线性度归零</span>
                    </button>
                  </>
                )}
                {sensorId === 'hall' && (
                  <>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('hall', { mode: 'single', xmin: 1, xmax: 12, x0: 4 })}>
                      <strong>单磁钢正向接近式</strong>
                      <span>轴线磁场随距离迅速衰减，强非线性</span>
                    </button>
                    <button type="button" className="sen-preset-btn" onClick={() => setSensorParam('hall', { mode: 'diff', gap: 20, range: 4, x0: 1.5 })}>
                      <strong>双磁钢差动梯度磁场</strong>
                      <span>中心附近呈良好线性位移特性</span>
                    </button>
                  </>
                )}
              </div>
            </Panel>
          )}

          {view === 'calibration' && (
            <Panel title="虚拟标定参数">
              <ControlGroup title="采样方案">
                <Slider
                  label="标定点数 m"
                  value={calCfg.points}
                  min={5}
                  max={21}
                  step={1}
                  unit="点"
                  testId="cal-points"
                  onChange={(v) => setCalCfg((c) => ({ ...c, points: Math.round(v) }))}
                />
                <Slider
                  label="正反行程循环 n_c"
                  value={calCfg.cycles}
                  min={2}
                  max={10}
                  step={1}
                  unit="次"
                  testId="cal-cycles"
                  onChange={(v) => setCalCfg((c) => ({ ...c, cycles: Math.round(v) }))}
                />
              </ControlGroup>
              <ControlGroup title="误差源注入">
                <Slider
                  label="随机噪声 σ"
                  value={calCfg.noisePct}
                  min={0}
                  max={3}
                  step={0.05}
                  unit="%FS"
                  testId="cal-noise"
                  onChange={(v) => setCalCfg((c) => ({ ...c, noisePct: v }))}
                />
                <Slider
                  label="迟滞量 δ_H"
                  value={calCfg.hystPct}
                  min={0}
                  max={5}
                  step={0.05}
                  unit="%FS"
                  testId="cal-hyst-in"
                  onChange={(v) => setCalCfg((c) => ({ ...c, hystPct: v }))}
                />
                <Slider
                  label="附加非线性"
                  value={calCfg.nonlinPct}
                  min={-3}
                  max={3}
                  step={0.1}
                  unit="%FS"
                  onChange={(v) => setCalCfg((c) => ({ ...c, nonlinPct: v }))}
                />
                <Slider
                  label="零点漂移 / 循环"
                  value={calCfg.driftPct}
                  min={0}
                  max={1}
                  step={0.05}
                  unit="%FS"
                  onChange={(v) => setCalCfg((c) => ({ ...c, driftPct: v }))}
                />
                <Slider
                  label="输出量化步长 q"
                  value={calCfg.quantPct}
                  min={0}
                  max={2}
                  step={0.05}
                  unit="%FS"
                  onChange={(v) => setCalCfg((c) => ({ ...c, quantPct: v }))}
                />
              </ControlGroup>
              <ControlGroup title="重复性系数与重测">
                <Segmented
                  size="sm"
                  value={calCfg.repMethod}
                  options={[
                    { value: '3sigma', label: '3σ 法' },
                    { value: 't', label: 't₀.₉₅(n−1) 法' },
                  ]}
                  onChange={(v) => setCalCfg((c) => ({ ...c, repMethod: v }))}
                />
                <div className="sen-btn-row">
                  <Button
                    variant="primary"
                    icon="reset"
                    data-testid="cal-remeasure"
                    onClick={() => setCalCfg((c) => ({ ...c, seed: c.seed + 1 }))}
                  >
                    重新测量
                  </Button>
                </div>
              </ControlGroup>
            </Panel>
          )}

          {view === 'uncertainty' && (
            <Panel title="重复测量与 GUM 设置">
              <ControlGroup title="等精度重复测量">
                <Slider
                  label="测量次数 n"
                  value={uncCfg.n}
                  min={6}
                  max={60}
                  step={1}
                  unit="次"
                  testId="unc-n"
                  onChange={(v) => setUncCfg((c) => ({ ...c, n: Math.round(v) }))}
                />
                <Slider
                  label="随机误差标准差 σ"
                  value={uncCfg.sigmaPct}
                  min={0.02}
                  max={2}
                  step={0.02}
                  unit="%FS"
                  testId="unc-sigma"
                  onChange={(v) => setUncCfg((c) => ({ ...c, sigmaPct: v }))}
                />
                <Toggle
                  label="植入单个粗大误差"
                  checked={uncCfg.injectOutlier}
                  testId="unc-outlier"
                  onChange={(v) => setUncCfg((c) => ({ ...c, injectOutlier: v }))}
                />
                {uncCfg.injectOutlier && (
                  <Slider
                    label="粗大误差倍数 k·σ"
                    value={uncCfg.outlierK}
                    min={2.5}
                    max={8}
                    step={0.1}
                    unit="σ"
                    testId="unc-outlier-k"
                    onChange={(v) => setUncCfg((c) => ({ ...c, outlierK: v }))}
                  />
                )}
              </ControlGroup>
              <ControlGroup title="粗大误差判别准则">
                <Segmented
                  size="sm"
                  testId="unc-crit"
                  value={uncCfg.crit}
                  options={[
                    { value: 'grubbs', label: '格拉布斯准则' },
                    { value: 'pauta', label: '拉依达 3σ' },
                  ]}
                  onChange={(v) => setUncCfg((c) => ({ ...c, crit: v }))}
                />
                {uncCfg.crit === 'grubbs' && (
                  <div style={{ marginTop: 8 }}>
                    <Segmented
                      size="sm"
                      value={String(uncCfg.alpha) as '0.05' | '0.01'}
                      options={[
                        { value: '0.05', label: 'α = 0.05' },
                        { value: '0.01', label: 'α = 0.01' },
                      ]}
                      onChange={(v) => setUncCfg((c) => ({ ...c, alpha: Number(v) as 0.05 | 0.01 }))}
                    />
                  </div>
                )}
              </ControlGroup>
              <ControlGroup title="B 类不确定度与包含因子">
                <Slider
                  label="仪器允差半宽 a"
                  value={uncCfg.bHalfPct}
                  min={0}
                  max={2}
                  step={0.05}
                  unit="%FS"
                  testId="unc-b-half"
                  onChange={(v) => setUncCfg((c) => ({ ...c, bHalfPct: v }))}
                />
                <Select
                  label="B 类概率分布"
                  value={uncCfg.bDist}
                  testId="unc-b-dist"
                  options={[
                    { value: 'uniform', label: '均匀分布 (a / √3)' },
                    { value: 'triangular', label: '三角分布 (a / √6)' },
                    { value: 'normal', label: '正态分布 (a / 3)' },
                  ]}
                  onChange={(v) => setUncCfg((c) => ({ ...c, bDist: v }))}
                />
                <Segmented
                  size="sm"
                  testId="unc-cov"
                  value={uncCfg.coverage}
                  options={[
                    { value: 'k2', label: 'k = 2' },
                    { value: 'k3', label: 'k = 3' },
                    { value: 't95', label: 't₀.₉₅(ν)' },
                  ]}
                  onChange={(v) => setUncCfg((c) => ({ ...c, coverage: v }))}
                />
                <div className="sen-btn-row">
                  <Button
                    variant="primary"
                    icon="reset"
                    data-testid="unc-resample"
                    onClick={() => setUncCfg((c) => ({ ...c, seed: c.seed + 1 }))}
                  >
                    重新采样
                  </Button>
                </div>
              </ControlGroup>
            </Panel>
          )}
        </div>

        <div className="lab-main">
          {view === 'curve' && <CurveView spec={spec} params={params} refLine={refLine} onRefLine={setRefLine} />}
          {view === 'calibration' && <CalibrationView spec={spec} cal={calResult} idx={calIndices} cycles={calCfg.cycles} />}
          {view === 'uncertainty' && (
            <UncertaintyView
              spec={spec}
              values={repValues}
              trueVal={trueVal}
              pautaRes={pautaRes}
              grubbsRes={grubbsRes}
              activeCrit={uncCfg.crit}
              alpha={uncCfg.alpha}
              budget={budget}
              hist={hist}
            />
          )}
        </div>
      </div>
    </LabPage>
  );
}
