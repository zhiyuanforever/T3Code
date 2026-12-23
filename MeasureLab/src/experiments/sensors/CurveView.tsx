/** 特性曲线视图：输入–输出特性、灵敏度、非线性误差对比及传感器专项分析 */
import { useMemo } from 'react';
import { EChart } from '@/components/EChart';
import { fmtNum, line, zip } from '@/components/chart';
import { Badge, Panel, Readout, ReadoutGrid, Segmented } from '@/components/ui';
import { useTheme } from '@/theme';
import { gaussian, seededRandom } from '@/lib/math/stats';
import type { SensorParams, SensorSpec } from '@/lib/sensors/models';
import { analyzeCurve, derivative, type RefLine } from '@/lib/sensors/statics';
import { ptResistance, ptTolerance, type PtClass } from '@/lib/sensors/pt100';
import { coldJunction, kSeebeck } from '@/lib/sensors/thermocouple';
import { ntcBetaT, ntcTrueCoef, shFit3, shR, shT } from '@/lib/sensors/ntc';
import { apparentStrain, bridgeArms, quarterNonlinearity, strainBridgeLinear } from '@/lib/sensors/strain';
import { capDifferential, capSingle } from '@/lib/sensors/capacitive';
import { diffFieldB, magnetAxialB } from '@/lib/sensors/hall';
import { opMarker, scatter, spreadFmt, xyOption } from './charts';

interface Props {
  spec: SensorSpec;
  params: SensorParams;
  refLine: RefLine;
  onRefLine: (m: RefLine) => void;
}

export function CurveView({ spec, params, refLine, onRefLine }: Props) {
  const { palette } = useTheme();
  const cEp = useMemo(() => analyzeCurve(spec.f, spec.xmin, spec.xmax, 'endpoint', 321), [spec]);
  const cLs = useMemo(() => analyzeCurve(spec.f, spec.xmin, spec.xmax, 'ls', 321), [spec]);
  const active = refLine === 'endpoint' ? cEp : cLs;

  const y0 = spec.f(spec.x0);
  const h = Math.abs(spec.xmax - spec.xmin) * 1e-6 || 1e-9;
  const s0 = derivative(spec.f, spec.x0, h);
  const sUnit = `${spec.output.unit}/${spec.input.unit}`;

  const ioOption = useMemo(() => {
    const xSpread = spec.xmax - spec.xmin;
    const ySpread = Math.max(...active.y) - Math.min(...active.y);
    return xyOption(palette, {
      legend: true,
      x: { name: `${spec.input.name} (${spec.input.unit})`, min: spec.xmin, max: spec.xmax, formatter: spreadFmt(xSpread) },
      y: { name: `${spec.output.name} (${spec.output.unit})`, formatter: spreadFmt(ySpread) },
      series: [
        line('实际特性曲线', zip(active.x, active.y), palette.series[0], { lineStyle: { width: 2.2, color: palette.series[0] } }),
        line('最小二乘参考线', zip(cLs.x, cLs.ref), palette.series[1], {
          lineStyle: { width: refLine === 'ls' ? 1.8 : 1.1, type: 'dashed', color: palette.series[1], opacity: refLine === 'ls' ? 0.95 : 0.45 },
        }),
        line('端基参考线', zip(cEp.x, cEp.ref), palette.series[2], {
          lineStyle: { width: refLine === 'endpoint' ? 1.8 : 1.1, type: 'dotted', color: palette.series[2], opacity: refLine === 'endpoint' ? 0.95 : 0.45 },
        }),
        opMarker(palette, spec.x0, y0, palette.accent),
      ],
    });
  }, [palette, spec, active, cLs, cEp, refLine, y0]);

  const sensOption = useMemo(() => {
    const xSpread = spec.xmax - spec.xmin;
    const dySpread = Math.max(...active.dy) - Math.min(...active.dy) || Math.abs(s0) * 0.1 || 1;
    return xyOption(palette, {
      legend: true,
      grid: { left: 72 },
      x: { name: `${spec.input.name} (${spec.input.unit})`, min: spec.xmin, max: spec.xmax, formatter: spreadFmt(xSpread) },
      y: { name: `灵敏度 (${sUnit})`, nameGap: 54, formatter: spreadFmt(dySpread) },
      series: [
        line('局部灵敏度 dy/dx', zip(active.x, active.dy), palette.series[1], { lineStyle: { width: 2, color: palette.series[1] } }),
        line('最小二乘平均斜率', [
          [spec.xmin, cLs.slope],
          [spec.xmax, cLs.slope],
        ], palette.series[3], { lineStyle: { width: 1.3, type: 'dashed', color: palette.series[3] } }),
        opMarker(palette, spec.x0, s0, palette.accent),
      ],
    });
  }, [palette, spec, active, cLs.slope, s0, sUnit]);

  const nlOption = useMemo(() => {
    const xSpread = spec.xmax - spec.xmin;
    const maxAbs = Math.max(cEp.linearity, cLs.linearity, 1e-4);
    return xyOption(palette, {
      legend: true,
      x: { name: `${spec.input.name} (${spec.input.unit})`, min: spec.xmin, max: spec.xmax, formatter: spreadFmt(xSpread) },
      y: { name: '非线性误差 (%FS)', formatter: spreadFmt(maxAbs * 2) },
      series: [
        line(`端基法 (δL=${fmtNum(cEp.linearity, 3)}%)`, zip(cEp.x, cEp.errPct), palette.series[2], {
          lineStyle: { width: refLine === 'endpoint' ? 2.1 : 1.3, color: palette.series[2] },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { width: 1, type: 'dashed', color: palette.gridStrong },
            data: [{ yAxis: 0 }],
          },
        }),
        line(`最小二乘法 (δL=${fmtNum(cLs.linearity, 3)}%)`, zip(cLs.x, cLs.errPct), palette.series[1], {
          lineStyle: { width: refLine === 'ls' ? 2.1 : 1.3, color: palette.series[1] },
        }),
      ],
    });
  }, [palette, spec, cEp, cLs, refLine]);

  return (
    <div className="stack">
      <ReadoutGrid cols={5}>
        <Readout label={`工作点输出 ${spec.output.name}`} value={fmtNum(y0, 5)} unit={spec.output.unit} tone="accent" testId="readout-y0" sub={`x₀ = ${fmtNum(spec.x0, 4)} ${spec.input.unit}`} />
        <Readout label="工作点灵敏度" value={fmtNum(s0, 4)} unit={sUnit} tone="ch2" testId="readout-s0" sub="局部导数 dy/dx" />
        <Readout label="拟合斜率 S" value={fmtNum(active.slope, 4)} unit={sUnit} tone="ch1" sub={refLine === 'ls' ? '最小二乘直线' : '端基直线'} />
        <Readout label="最小二乘线性度" value={fmtNum(cLs.linearity, 3)} unit="%FS" tone="ok" testId="readout-nl-ls" sub={`最大偏差 @ ${fmtNum(cLs.xAtMax, 3)} ${spec.input.unit}`} />
        <Readout label="端基法线性度" value={fmtNum(cEp.linearity, 3)} unit="%FS" tone="warn" testId="readout-nl-ep" sub={`最大偏差 @ ${fmtNum(cEp.xAtMax, 3)} ${spec.input.unit}`} />
      </ReadoutGrid>

      <Panel
        title={`${spec.name} — 输入–输出特性曲线`}
        subtitle={`量程 [${spec.xmin}, ${spec.xmax}] ${spec.input.unit} · 满量程输出 Y_FS = ${fmtNum(active.yFS, 4)} ${spec.output.unit}`}
        actions={
          <Segmented
            size="sm"
            testId="ref-line-mode"
            value={refLine}
            options={[
              { value: 'ls', label: '最小二乘法' },
              { value: 'endpoint', label: '端基法' },
            ]}
            onChange={onRefLine}
          />
        }
      >
        <EChart option={ioOption} height={310} data-testid="chart-io" />
      </Panel>

      <div className="grid-2">
        <Panel title="灵敏度特性曲线 dy/dx" subtitle="直观反映传感器在不同工作点的增益变化">
          <EChart option={sensOption} height={250} data-testid="chart-sens" />
        </Panel>
        <Panel title="非线性误差曲线（端基法 vs 最小二乘法）" subtitle="δ(x) = (y − y_ref) / Y_FS × 100%">
          <EChart option={nlOption} height={250} data-testid="chart-nl" />
        </Panel>
      </div>

      <SensorSpecialPanel spec={spec} params={params} />
    </div>
  );
}

/** 各传感器专属深度物理分析面板 */
function SensorSpecialPanel({ spec, params }: { spec: SensorSpec; params: SensorParams }) {
  if (spec.id === 'pt100') {
    const p = params.pt100;
    const classes: PtClass[] = ['AA', 'A', 'B', 'C'];
    const rNow = ptResistance(spec.x0, p.r0);
    const sNow = derivative((t) => ptResistance(t, p.r0), spec.x0, 1e-4);
    return (
      <Panel title="IEC 60751 允差等级对照" subtitle={`工作点 T₀ = ${spec.x0} ℃，R(T₀) = ${rNow.toFixed(4)} Ω`}>
        <div className="sen-kv-grid">
          {classes.map((cls) => {
            const dt = ptTolerance(spec.x0, cls);
            const dr = dt * Math.abs(sNow);
            return (
              <div className="sen-kv" key={cls}>
                <div className="sen-kv-label">Class {cls} 允许偏差</div>
                <div className="sen-kv-val">±{dt.toFixed(3)} ℃</div>
                <div className="sen-kv-sub">折合电阻 ±{dr.toFixed(4)} Ω</div>
              </div>
            );
          })}
        </div>
      </Panel>
    );
  }

  if (spec.id === 'tc') {
    const p = params.tc;
    const cj = coldJunction(spec.x0, p.tcj);
    const seebeck = kSeebeck(spec.x0) * 1000; // μV/℃
    return (
      <Panel title="K 型热电偶冷端补偿对比" subtitle={`测量端 T = ${spec.x0} ℃ · 冷端 T₀ = ${p.tcj} ℃ · 塞贝克系数 ${seebeck.toFixed(2)} μV/℃`}>
        <div className="sen-kv-grid">
          <div className="sen-kv">
            <div className="sen-kv-label">标准热电势 E(T, 0℃)</div>
            <div className="sen-kv-val">{cj.eHot.toFixed(4)} mV</div>
            <div className="sen-kv-sub">冷端 E(T₀, 0℃) = {cj.eCj.toFixed(4)} mV</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">仪表实测 E_meas</div>
            <div className="sen-kv-val">{cj.eMeas.toFixed(4)} mV</div>
            <div className="sen-kv-sub">E(T) − E(T₀)</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">未补偿直查温度</div>
            <div className="sen-kv-val" style={{ color: 'var(--danger)' }}>{cj.tNoComp.toFixed(2)} ℃</div>
            <div className="sen-kv-sub">误差 {(cj.tNoComp - spec.x0).toFixed(2)} ℃</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">错误补偿（温度直加 T₀）</div>
            <div className="sen-kv-val" style={{ color: 'var(--warn)' }}>{cj.tNaive.toFixed(2)} ℃</div>
            <div className="sen-kv-sub">误差 {(cj.tNaive - spec.x0).toFixed(3)} ℃</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">正确补偿（热电势叠加）</div>
            <div className="sen-kv-val" style={{ color: 'var(--ok)' }}>{cj.tComp.toFixed(3)} ℃</div>
            <div className="sen-kv-sub">误差 {(cj.tComp - spec.x0).toFixed(4)} ℃</div>
          </div>
        </div>
      </Panel>
    );
  }

  if (spec.id === 'ntc') {
    return <NtcSpecialPanel p={params.ntc} />;
  }

  if (spec.id === 'strain') {
    const p = params.strain;
    const sp = { bridge: p.bridge, K: p.K, eps: spec.x0 * 1e-6, U: p.U, Rg: p.Rg, dT: p.dT, alphaR: p.alphaR * 1e-6, dBeta: p.dBeta * 1e-6 };
    const [R1, R2, R3, R4] = bridgeArms(sp);
    const uExact = spec.f(spec.x0);
    const uLin = strainBridgeLinear(p.bridge, p.K, spec.x0 * 1e-6, p.U) * 1000;
    const epsT = apparentStrain(p.dT, p.alphaR * 1e-6, p.K, p.dBeta * 1e-6) * 1e6;
    const qNl = quarterNonlinearity(p.K, p.epsMax * 1e-6) * 100;
    return (
      <Panel title="惠斯通电桥桥臂状态与温度补偿分析" subtitle={`当前接法：${p.bridge === 'quarter' ? '1/4 桥（单臂）' : p.bridge === 'half' ? '半桥（双臂差动）' : '全桥（四臂差动）'}`}>
        <div className="sen-kv-grid">
          <div className="sen-kv">
            <div className="sen-kv-label">工作桥臂 R₁ / R₂</div>
            <div className="sen-kv-val">{R1.toFixed(4)} / {R2.toFixed(4)} Ω</div>
            <div className="sen-kv-sub">R₃ = {R3.toFixed(4)} Ω, R₄ = {R4.toFixed(4)} Ω</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">精确输出 vs 理想线性</div>
            <div className="sen-kv-val">{uExact.toFixed(4)} mV</div>
            <div className="sen-kv-sub">理想线性 {uLin.toFixed(4)} mV</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">温度视应变 ε_T</div>
            <div className="sen-kv-val">{epsT.toFixed(2)} με</div>
            <div className="sen-kv-sub">{p.bridge === 'quarter' ? '1/4 桥直接叠加至输出' : '差动接法已完全抵消'}</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">满量程电桥非线性</div>
            <div className="sen-kv-val">{p.bridge === 'quarter' ? `${qNl.toFixed(3)} %` : '0.000 %'}</div>
            <div className="sen-kv-sub">{p.bridge === 'quarter' ? 'γ = (Kε/2)/(1+Kε/2)' : '差动对称消除非线性'}</div>
          </div>
        </div>
      </Panel>
    );
  }

  if (spec.id === 'cap') {
    const p = params.cap;
    const cp = { er: p.er, area: (p.side * 1e-3) ** 2, d0: p.d0 * 1e-3 };
    const c0 = capSingle(0, cp) * 1e12;
    const diff = capDifferential(spec.x0 * 1e-3, cp);
    return (
      <Panel title="变极距电容工作点极板参数" subtitle={`极板面积 A = ${(p.side * p.side).toFixed(0)} mm² · 初始电容 C₀ = ${c0.toFixed(3)} pF`}>
        <div className="sen-kv-grid">
          <div className="sen-kv">
            <div className="sen-kv-label">上极板电容 C₁(d₀−x)</div>
            <div className="sen-kv-val">{(diff.C1 * 1e12).toFixed(4)} pF</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">下极板电容 C₂(d₀+x)</div>
            <div className="sen-kv-val">{(diff.C2 * 1e12).toFixed(4)} pF</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">差动电容 ΔC = C₁−C₂</div>
            <div className="sen-kv-val">{(diff.dC * 1e12).toFixed(4)} pF</div>
          </div>
          <div className="sen-kv">
            <div className="sen-kv-label">比率输出 (C₁−C₂)/(C₁+C₂)</div>
            <div className="sen-kv-val" style={{ color: 'var(--ok)' }}>{diff.ratio.toFixed(5)}</div>
            <div className="sen-kv-sub">严格等于 x/d₀ = {(spec.x0 / p.d0).toFixed(5)}</div>
          </div>
        </div>
      </Panel>
    );
  }

  // hall
  const p = params.hall;
  const mag = { Br: p.Br, R: p.R * 1e-3, L: p.L * 1e-3 };
  const B = p.mode === 'single' ? magnetAxialB(spec.x0 * 1e-3, mag) : diffFieldB(spec.x0 * 1e-3, p.gap * 1e-3, mag);
  return (
    <Panel title="霍尔位移传感器磁路工作点" subtitle={p.mode === 'single' ? '单永磁体轴线正向接近式' : `同极相对双磁钢差动梯度磁场（间距 g = ${p.gap} mm）`}>
      <div className="sen-kv-grid">
        <div className="sen-kv">
          <div className="sen-kv-label">工作点磁感应强度 B(x₀)</div>
          <div className="sen-kv-val">{(B * 1000).toFixed(3)} mT</div>
        </div>
        <div className="sen-kv">
          <div className="sen-kv-label">霍尔电势 U_H = K_H·I·B</div>
          <div className="sen-kv-val">{spec.f(spec.x0).toFixed(3)} mV</div>
        </div>
        <div className="sen-kv">
          <div className="sen-kv-label">灵敏度系数 K_H·I</div>
          <div className="sen-kv-val">{(p.KH * p.I * 1e-3).toFixed(3)} V/T</div>
          <div className="sen-kv-sub">控制电流 I = {p.I} mA</div>
        </div>
      </div>
    </Panel>
  );
}

/** NTC Steinhart–Hart 三点标定独立组件（保持 Hooks 顺序稳定） */
function NtcSpecialPanel({ p }: { p: SensorParams['ntc'] }) {
  const { palette } = useTheme();
  const { shCoef, opt, maxShMk, maxBetaMk } = useMemo(() => {
    const trueCoef = ntcTrueCoef(p.r25 * 1000, p.beta);
    const rand = seededRandom(p.seed * 137 + 19);
    const sigmaC = p.bathNoise * 1e-3;
    const pts: [number, number][] = [p.t1, p.t2, p.t3].map((t) => {
      const tTrue = t + sigmaC * gaussian(rand);
      return [t, shR(tTrue, trueCoef)];
    });
    const fitted = shFit3(pts);
    const ts: number[] = [];
    const shErr: number[] = [];
    const betaErr: number[] = [];
    let mSh = 0;
    let mBeta = 0;
    for (let i = 0; i <= 160; i++) {
      const t = p.tmin + ((p.tmax - p.tmin) * i) / 160;
      const r = shR(t, trueCoef);
      const eSh = (shT(r, fitted) - t) * 1000;
      const eBeta = (ntcBetaT(r, p.r25 * 1000, p.beta) - t) * 1000;
      ts.push(t);
      shErr.push(eSh);
      betaErr.push(eBeta);
      mSh = Math.max(mSh, Math.abs(eSh));
      mBeta = Math.max(mBeta, Math.abs(eBeta));
    }
    const option = xyOption(palette, {
      legend: true,
      x: { name: '温度 T (℃)', min: p.tmin, max: p.tmax },
      y: { name: '反演温度误差 (mK)' },
      series: [
        line('Steinhart–Hart 三点标定误差', zip(ts, shErr), palette.series[1], { lineStyle: { width: 2, color: palette.series[1] } }),
        line('B 值方程反演误差', zip(ts, betaErr), palette.series[2], { lineStyle: { width: 1.5, type: 'dashed', color: palette.series[2] } }),
        scatter('三点标定点', [p.t1, p.t2, p.t3].map((t) => [t, 0]), palette.ok, { symbolSize: 9 }),
      ],
    });
    return { shCoef: fitted, opt: option, maxShMk: mSh, maxBetaMk: mBeta };
  }, [p, palette]);

  return (
    <Panel
      title="NTC Steinhart–Hart 三点标定与 B 值误差对比"
      subtitle={`标定点：${p.t1}℃ / ${p.t2}℃ / ${p.t3}℃ · 恒温槽误差 σ = ${p.bathNoise} mK`}
      actions={<Badge tone={maxShMk < 20 ? 'ok' : 'warn'}>S–H 最大误差 {fmtNum(maxShMk, 3)} mK</Badge>}
    >
      <div className="sen-kv-grid" style={{ marginBottom: 12 }}>
        <div className="sen-kv">
          <div className="sen-kv-label">拟合系数 a</div>
          <div className="sen-kv-val">{shCoef.a.toExponential(5)}</div>
        </div>
        <div className="sen-kv">
          <div className="sen-kv-label">拟合系数 b</div>
          <div className="sen-kv-val">{shCoef.b.toExponential(5)}</div>
        </div>
        <div className="sen-kv">
          <div className="sen-kv-label">拟合系数 c</div>
          <div className="sen-kv-val">{shCoef.c.toExponential(4)}</div>
        </div>
        <div className="sen-kv">
          <div className="sen-kv-label">B 值最大反演误差</div>
          <div className="sen-kv-val" style={{ color: 'var(--warn)' }}>{fmtNum(maxBetaMk, 3)} mK</div>
          <div className="sen-kv-sub">约 {(maxBetaMk / 1000).toFixed(3)} ℃</div>
        </div>
      </div>
      <EChart option={opt} height={220} data-testid="chart-ntc-sh" />
    </Panel>
  );
}
