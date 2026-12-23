/** 各传感器的模型参数控件 */
import { ControlGroup, Segmented, Select, Slider, Button } from '@/components/ui';
import type { SensorId, SensorParams } from '@/lib/sensors/models';

type SetFn = <K extends SensorId>(id: K, patch: Partial<SensorParams[K]>) => void;

export function SensorControls({ id, P, set }: { id: SensorId; P: SensorParams; set: SetFn }) {
  switch (id) {
    case 'pt100': {
      const p = P.pt100;
      return (
        <>
          <ControlGroup title="元件">
            <Segmented
              testId="pt-r0"
              value={String(p.r0) as '100' | '1000'}
              options={[
                { value: '100', label: 'Pt100' },
                { value: '1000', label: 'Pt1000' },
              ]}
              onChange={(v) => set('pt100', { r0: Number(v) })}
            />
          </ControlGroup>
          <ControlGroup title="量程与工作点">
            <Slider label="量程下限" value={p.tmin} min={-200} max={600} step={5} unit="℃" testId="pt-tmin" onChange={(v) => set('pt100', { tmin: Math.min(v, p.tmax - 20) })} />
            <Slider label="量程上限" value={p.tmax} min={-150} max={850} step={5} unit="℃" testId="pt-tmax" onChange={(v) => set('pt100', { tmax: Math.max(v, p.tmin + 20) })} />
            <Slider label="工作点温度 T₀" value={p.t0} min={p.tmin} max={p.tmax} step={0.5} unit="℃" testId="x0" onChange={(v) => set('pt100', { t0: v })} />
          </ControlGroup>
        </>
      );
    }
    case 'tc': {
      const p = P.tc;
      return (
        <>
          <ControlGroup title="量程与工作点">
            <Slider label="量程下限" value={p.tmin} min={-270} max={1200} step={5} unit="℃" testId="tc-tmin" onChange={(v) => set('tc', { tmin: Math.min(v, p.tmax - 50) })} />
            <Slider label="量程上限" value={p.tmax} min={-200} max={1372} step={5} unit="℃" testId="tc-tmax" onChange={(v) => set('tc', { tmax: Math.max(v, p.tmin + 50) })} />
            <Slider label="测量端温度 T" value={p.t0} min={p.tmin} max={p.tmax} step={1} unit="℃" testId="x0" onChange={(v) => set('tc', { t0: v })} />
          </ControlGroup>
          <ControlGroup title="冷端补偿">
            <Slider label="冷端温度 T₀" value={p.tcj} min={-20} max={80} step={0.5} unit="℃" testId="tc-tcj" onChange={(v) => set('tc', { tcj: v })} />
          </ControlGroup>
        </>
      );
    }
    case 'ntc': {
      const p = P.ntc;
      return (
        <>
          <ControlGroup title="特性模型">
            <Segmented
              testId="ntc-model"
              value={p.model}
              options={[
                { value: 'sh', label: 'S–H 真实特性' },
                { value: 'beta', label: 'B 值方程' },
              ]}
              onChange={(v) => set('ntc', { model: v })}
            />
            <Slider label="标称电阻 R₂₅" value={p.r25} min={1} max={100} log unit="kΩ" testId="ntc-r25" onChange={(v) => set('ntc', { r25: v })} />
            <Slider label="B 值 B₂₅/₅₀" value={p.beta} min={2500} max={5000} step={10} unit="K" testId="ntc-beta" onChange={(v) => set('ntc', { beta: v })} />
          </ControlGroup>
          <ControlGroup title="量程与工作点">
            <Slider label="量程下限" value={p.tmin} min={-50} max={100} step={1} unit="℃" onChange={(v) => set('ntc', { tmin: Math.min(v, p.tmax - 20) })} />
            <Slider label="量程上限" value={p.tmax} min={0} max={150} step={1} unit="℃" onChange={(v) => set('ntc', { tmax: Math.max(v, p.tmin + 20) })} />
            <Slider label="工作点温度 T₀" value={p.t0} min={p.tmin} max={p.tmax} step={0.5} unit="℃" testId="x0" onChange={(v) => set('ntc', { t0: v })} />
          </ControlGroup>
          <ControlGroup title="Steinhart–Hart 三点标定">
            <Slider label="标定点 T₁" value={p.t1} min={-50} max={p.t2 - 5} step={1} unit="℃" testId="ntc-t1" onChange={(v) => set('ntc', { t1: v })} />
            <Slider label="标定点 T₂" value={p.t2} min={p.t1 + 5} max={p.t3 - 5} step={1} unit="℃" testId="ntc-t2" onChange={(v) => set('ntc', { t2: v })} />
            <Slider label="标定点 T₃" value={p.t3} min={p.t2 + 5} max={150} step={1} unit="℃" testId="ntc-t3" onChange={(v) => set('ntc', { t3: v })} />
            <Slider label="恒温槽温度误差 σ" value={p.bathNoise} min={0} max={50} step={1} unit="mK" testId="ntc-bath" onChange={(v) => set('ntc', { bathNoise: v })} />
            <Button icon="reset" onClick={() => set('ntc', { seed: p.seed + 1 })} disabled={p.bathNoise === 0} data-testid="ntc-recal">
              重新标定
            </Button>
          </ControlGroup>
        </>
      );
    }
    case 'strain': {
      const p = P.strain;
      return (
        <>
          <ControlGroup title="电桥接法">
            <Segmented
              testId="bridge-type"
              value={p.bridge}
              options={[
                { value: 'quarter', label: '1/4 桥' },
                { value: 'half', label: '半桥' },
                { value: 'full', label: '全桥' },
              ]}
              onChange={(v) => set('strain', { bridge: v })}
            />
            <Slider label="灵敏系数 K" value={p.K} min={1.5} max={4} step={0.01} testId="sg-k" onChange={(v) => set('strain', { K: v })} />
            <Select
              label="应变片电阻 R"
              value={String(p.Rg) as '120' | '350' | '1000'}
              options={[
                { value: '120', label: '120 Ω' },
                { value: '350', label: '350 Ω' },
                { value: '1000', label: '1000 Ω' },
              ]}
              onChange={(v) => set('strain', { Rg: Number(v) })}
            />
            <Slider label="激励电压 U" value={p.U} min={1} max={10} step={0.1} unit="V" testId="sg-u" onChange={(v) => set('strain', { U: v })} />
          </ControlGroup>
          <ControlGroup title="应变量程与工作点">
            <Slider label="应变量程 ±ε_max" value={p.epsMax} min={100} max={5000} step={50} unit="με" testId="sg-epsmax" onChange={(v) => set('strain', { epsMax: v })} />
            <Slider label="工作点应变 ε" value={p.eps0} min={-p.epsMax} max={p.epsMax} step={10} unit="με" testId="x0" onChange={(v) => set('strain', { eps0: v })} />
          </ControlGroup>
          <ControlGroup title="温度漂移">
            <Slider label="温度变化 ΔT" value={p.dT} min={-50} max={50} step={1} unit="℃" testId="sg-dt" onChange={(v) => set('strain', { dT: v })} />
            <Slider label="电阻温度系数 α_R" value={p.alphaR} min={-50} max={50} step={1} unit="ppm/℃" onChange={(v) => set('strain', { alphaR: v })} />
            <Slider label="膨胀系数差 β_s−β_g" value={p.dBeta} min={-20} max={20} step={0.5} unit="ppm/℃" onChange={(v) => set('strain', { dBeta: v })} />
          </ControlGroup>
        </>
      );
    }
    case 'cap': {
      const p = P.cap;
      return (
        <>
          <ControlGroup title="结构形式">
            <Segmented
              testId="cap-mode"
              value={p.mode}
              options={[
                { value: 'single', label: '单极板' },
                { value: 'diff', label: '差动 ΔC' },
                { value: 'ratio', label: '差动比率' },
              ]}
              onChange={(v) => set('cap', { mode: v })}
            />
          </ControlGroup>
          <ControlGroup title="几何与介质">
            <Slider label="极板边长 a" value={p.side} min={5} max={50} step={1} unit="mm" onChange={(v) => set('cap', { side: v })} />
            <Slider label="初始极距 d₀" value={p.d0} min={0.1} max={5} step={0.05} unit="mm" testId="cap-d0" onChange={(v) => set('cap', { d0: v, range: Math.min(p.range, v * 0.9) })} />
            <Slider label="相对介电常数 εr" value={p.er} min={1} max={10} step={0.01} onChange={(v) => set('cap', { er: v })} />
            {p.mode === 'ratio' && <Slider label="激励电压 U" value={p.U} min={1} max={10} step={0.1} unit="V" onChange={(v) => set('cap', { U: v })} />}
          </ControlGroup>
          <ControlGroup title="量程与工作点">
            <Slider label="位移量程 ±x_max" value={p.range} min={0.01} max={+(p.d0 * 0.9).toFixed(3)} step={0.005} unit="mm" testId="cap-range" onChange={(v) => set('cap', { range: v })} />
            <Slider label="工作点位移 x" value={p.x0} min={-p.range} max={p.range} step={0.001} unit="mm" testId="x0" onChange={(v) => set('cap', { x0: v })} />
          </ControlGroup>
        </>
      );
    }
    case 'hall': {
      const p = P.hall;
      return (
        <>
          <ControlGroup title="磁路结构">
            <Segmented
              testId="hall-mode"
              value={p.mode}
              options={[
                { value: 'single', label: '单磁钢接近式' },
                { value: 'diff', label: '差动梯度磁场' },
              ]}
              onChange={(v) => set('hall', { mode: v, x0: v === 'diff' ? 1 : 4 })}
            />
          </ControlGroup>
          <ControlGroup title="霍尔元件">
            <Slider label="灵敏度 K_H" value={p.KH} min={20} max={2000} log unit="mV/(mA·T)" testId="hall-kh" onChange={(v) => set('hall', { KH: v })} />
            <Slider label="控制电流 I" value={p.I} min={0.5} max={20} step={0.5} unit="mA" onChange={(v) => set('hall', { I: v })} />
          </ControlGroup>
          <ControlGroup title="永磁体（NdFeB）">
            <Slider label="剩磁 Br" value={p.Br} min={0.2} max={1.45} step={0.01} unit="T" onChange={(v) => set('hall', { Br: v })} />
            <Slider label="磁体半径 r" value={p.R} min={1} max={15} step={0.5} unit="mm" onChange={(v) => set('hall', { R: v })} />
            <Slider label="磁体长度 L" value={p.L} min={1} max={30} step={0.5} unit="mm" onChange={(v) => set('hall', { L: v })} />
          </ControlGroup>
          <ControlGroup title="量程与工作点">
            {p.mode === 'single' ? (
              <>
                <Slider label="最小距离" value={p.xmin} min={0.2} max={20} step={0.1} unit="mm" onChange={(v) => set('hall', { xmin: Math.min(v, p.xmax - 1) })} />
                <Slider label="最大距离" value={p.xmax} min={1.2} max={40} step={0.1} unit="mm" onChange={(v) => set('hall', { xmax: Math.max(v, p.xmin + 1) })} />
                <Slider label="工作点距离 x" value={p.x0} min={p.xmin} max={p.xmax} step={0.05} unit="mm" testId="x0" onChange={(v) => set('hall', { x0: v })} />
              </>
            ) : (
              <>
                <Slider label="磁铁间距 g" value={p.gap} min={4} max={60} step={0.5} unit="mm" testId="hall-gap" onChange={(v) => set('hall', { gap: v, range: Math.min(p.range, v / 2 - 0.5) })} />
                <Slider label="位移量程 ±x_max" value={p.range} min={0.2} max={p.gap / 2 - 0.5} step={0.1} unit="mm" onChange={(v) => set('hall', { range: v })} />
                <Slider label="工作点位移 x" value={p.x0} min={-p.range} max={p.range} step={0.05} unit="mm" testId="x0" onChange={(v) => set('hall', { x0: v })} />
              </>
            )}
          </ControlGroup>
        </>
      );
    }
  }
}
