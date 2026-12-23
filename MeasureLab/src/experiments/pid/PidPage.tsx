import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LabPage, type ExperimentDoc } from '@/components/LabPage';
import { RecordActions } from '@/components/RecordActions';
import { EChart } from '@/components/EChart';
import { axis, baseOption, fmtNum, line } from '@/components/chart';
import {
  Badge,
  Button,
  ControlGroup,
  Led,
  Panel,
  Readout,
  Segmented,
  Select,
  Slider,
  Toggle,
  toast,
} from '@/components/ui';
import { useAnimationFrame } from '@/hooks';
import { useTheme } from '@/theme';
import type { RecordSnapshot } from '@/lib/data/store';
import {
  dcMotorModel,
  fopdtModel,
  furnaceModel,
  G,
  LPM,
  PlantSim,
  secondOrderModel,
  stepTest,
  substepFor,
  tankModel,
  type FopdtParams,
  type FurnaceParams,
  type MotorParams,
  type PlantKind,
  type PlantModel,
  type SecondOrderParams,
  type TankParams,
} from '@/lib/control/plants';
import {
  cohenCoon,
  DEFAULT_PID,
  effectiveGains,
  PidController,
  relayAutotune,
  setpointAt,
  StepAnalyzer,
  znStep,
  znUltimate,
  type AntiWindup,
  type LoopMetrics,
  type PidConfig,
  type PidForm,
  type PidType,
  type SetpointCfg,
  type SetpointMode,
  type TuneType,
  type TuningResult,
} from '@/lib/control/pid';
import './pid.css';

/* =============================== 对象预设与元信息 =============================== */

interface PlantMeta {
  label: string;
  yName: string;
  yUnit: string;
  uName: string;
  uUnit: string;
  dName: string;
  dUnit: string;
  rRange: [number, number];
  rStep: number;
  uRange: [number, number];
  uStep: number;
  dRange: [number, number];
  dDefault: number;
  noiseMax: number;
  windowSec: number;
  defaultSp: SetpointCfg;
  defaultPid: Partial<PidConfig>;
}

const PLANT_META: Record<PlantKind, PlantMeta> = {
  fopdt: {
    label: '一阶惯性 + 纯滞后',
    yName: '输出 y',
    yUnit: '',
    uName: '控制量 u',
    uUnit: '',
    dName: '输入扰动 d',
    dUnit: '',
    rRange: [-5, 5],
    rStep: 0.1,
    uRange: [-20, 20],
    uStep: 0.5,
    dRange: [0.05, 3],
    dDefault: 0.5,
    noiseMax: 0.15,
    windowSec: 20,
    defaultSp: { mode: 'step', value: 1.0, lo: 0.5, hi: 1.5, period: 16 },
    defaultPid: { Kp: 1.6, Ti: 1.8, Td: 0.2, Ki: 0.89, Kd: 0.32, uMin: -10, uMax: 10, Ts: 0.02 },
  },
  second: {
    label: '二阶振荡系统',
    yName: '输出 y',
    yUnit: '',
    uName: '控制量 u',
    uUnit: '',
    dName: '输入扰动 d',
    dUnit: '',
    rRange: [-5, 5],
    rStep: 0.1,
    uRange: [-20, 20],
    uStep: 0.5,
    dRange: [0.05, 3],
    dDefault: 0.5,
    noiseMax: 0.15,
    windowSec: 15,
    defaultSp: { mode: 'step', value: 1.0, lo: 0.5, hi: 1.5, period: 12 },
    defaultPid: { Kp: 1.4, Ti: 1.2, Td: 0.35, Ki: 1.17, Kd: 0.49, uMin: -10, uMax: 10, Ts: 0.02 },
  },
  motor: {
    label: '直流电机',
    yName: '转速 ω',
    yUnit: 'rad/s',
    uName: '电枢电压 V',
    uUnit: 'V',
    dName: '负载转矩 T_L',
    dUnit: 'N·m',
    rRange: [-40, 40],
    rStep: 0.5,
    uRange: [-48, 48],
    uStep: 1,
    dRange: [0.05, 2],
    dDefault: 0.4,
    noiseMax: 1.0,
    windowSec: 10,
    defaultSp: { mode: 'step', value: 20, lo: 10, hi: 30, period: 8 },
    defaultPid: { Kp: 1.6, Ti: 0.35, Td: 0.02, Ki: 4.57, Kd: 0.032, uMin: -24, uMax: 24, Ts: 0.01 },
  },
  tank: {
    label: '非线性水箱液位',
    yName: '液位 h',
    yUnit: 'cm',
    uName: '进水流量 q_in',
    uUnit: 'L/min',
    dName: '泄漏流量 q_d',
    dUnit: 'L/min',
    rRange: [5, 55],
    rStep: 1,
    uRange: [0, 40],
    uStep: 1,
    dRange: [0.5, 10],
    dDefault: 3,
    noiseMax: 1.5,
    windowSec: 60,
    defaultSp: { mode: 'step', value: 30, lo: 20, hi: 40, period: 50 },
    defaultPid: { Kp: 1.4, Ti: 12, Td: 1.0, Ki: 0.117, Kd: 1.4, uMin: 0, uMax: 30, Ts: 0.05 },
  },
  furnace: {
    label: '加热炉温度',
    yName: '炉温 T',
    yUnit: '°C',
    uName: '加热功率 P',
    uUnit: 'W',
    dName: '额外散热 P_d',
    dUnit: 'W',
    rRange: [30, 300],
    rStep: 5,
    uRange: [0, 3000],
    uStep: 50,
    dRange: [20, 600],
    dDefault: 200,
    noiseMax: 3.0,
    windowSec: 80,
    defaultSp: { mode: 'step', value: 150, lo: 100, hi: 200, period: 70 },
    defaultPid: { Kp: 42, Ti: 18, Td: 1.2, Ki: 2.33, Kd: 50.4, uMin: 0, uMax: 2000, Ts: 0.05 },
  },
};

const DEFAULT_FOPDT: FopdtParams = { K: 1.5, T: 2.0, tau: 0.4 };
const DEFAULT_SECOND: SecondOrderParams = { K: 1.0, wn: 2.5, zeta: 0.35 };
const DEFAULT_MOTOR: MotorParams = { R: 2.0, L: 0.02, Kt: 0.5, Ke: 0.5, J: 0.05, b: 0.05, output: 'speed' };
const DEFAULT_TANK: TankParams = { A: 0.05, a: 1.2e-4, Hmax: 0.6, h0: 0.05, cd: 0.8 };
const DEFAULT_FURNACE: FurnaceParams = { C: 200, Rth: 0.15, tau: 1.5, Ta: 25 };

/* =============================== 辅助函数 =============================== */

function randn(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function buildPlantModel(
  kind: PlantKind,
  fopdt: FopdtParams,
  second: SecondOrderParams,
  motor: MotorParams,
  tank: TankParams,
  furnace: FurnaceParams,
): PlantModel {
  switch (kind) {
    case 'fopdt':
      return fopdtModel(fopdt);
    case 'second':
      return secondOrderModel(second);
    case 'motor':
      return dcMotorModel(motor);
    case 'tank':
      return tankModel(tank);
    case 'furnace':
      return furnaceModel(furnace);
  }
}

function plantEquationText(
  kind: PlantKind,
  fopdt: FopdtParams,
  second: SecondOrderParams,
  motor: MotorParams,
  tank: TankParams,
  furnace: FurnaceParams,
): string {
  switch (kind) {
    case 'fopdt':
      return `G(s) = ${fopdt.K.toFixed(2)}·e^(−${fopdt.tau.toFixed(2)}s) / (${fopdt.T.toFixed(2)}s + 1)`;
    case 'second':
      return `G(s) = ${second.K.toFixed(2)}·${second.wn.toFixed(2)}² / (s² + ${(2 * second.zeta * second.wn).toFixed(2)}s + ${(second.wn * second.wn).toFixed(2)})`;
    case 'motor':
      return motor.output === 'speed'
        ? `L·di/dt=V−Ri−Keω, J·dω/dt=Kt·i−bω−T_L  [输出: ω]`
        : `L·di/dt=V−Ri−Keω, J·dω/dt=Kt·i−bω−T_L, dθ/dt=ω  [输出: θ]`;
    case 'tank':
      return `A·dh/dt = q_in − q_d − ${(tank.cd ?? 0.8).toFixed(2)}·a·√(2gh)  (a=${(tank.a * 1e4).toFixed(2)} cm²)`;
    case 'furnace':
      return `C·dT/dt = P(t−${furnace.tau.toFixed(1)}s) − (T−${furnace.Ta}°C)/R_th − P_d  (τ_th=${(furnace.C * furnace.Rth).toFixed(0)}s)`;
  }
}

/* =============================== 仿真历史与状态 =============================== */

interface HistoryBuf {
  t: number[];
  r: number[];
  y: number[];
  yTrue: number[];
  u: number[];
  e: number[];
  p: number[];
  i: number[];
  d: number[];
}

interface FrozenRef {
  t: number[];
  y: number[];
  label: string;
  metrics: LoopMetrics;
}

interface TuneSummary {
  method: string;
  detail: string;
  result: TuningResult;
  type: TuneType;
}

interface SimRuntime {
  plantSim: PlantSim;
  ctl: PidController;
  analyzer: StepAnalyzer;
  t: number;
  accum: number;
  lastR: number;
  lastOut: { u: number; v: number; p: number; i: number; d: number; sat: number };
  lastY: number;
  lastDist: number;
  hist: HistoryBuf;
}

function emptyHist(): HistoryBuf {
  return { t: [], r: [], y: [], yTrue: [], u: [], e: [], p: [], i: [], d: [] };
}

const MAX_HIST = 4800;
const TRIM_HIST = 800;

/* =============================== 实验指导文档 =============================== */

const DOC: ExperimentDoc = {
  objective: [
    '理解闭环负反馈控制系统的基本结构，掌握比例（P）、积分（I）、微分（D）三个环节对系统动态响应与稳态精度的影响规律。',
    '对比并联形式与标准形式 PID 参数之间的等效换算关系，掌握离散位置式 PID 的实现方法与采样周期 Ts 的选取原则。',
    '理解执行器饱和引起的积分饱和（Windup）现象，对比无抗饱和、条件积分与反算跟踪三种策略的抑制效果。',
    '掌握微分先行、不完全微分滤波与设定值加权等工程改进技术，体会测量噪声下微分滤波系数 N 的权衡作用。',
    '掌握继电反馈 Ziegler–Nichols 临界比例度法与阶跃响应一阶滞后法（Z-N / Cohen–Coon）两种经典自动整定方法，并能应用于线性与非线性物理对象。',
  ],
  principle: [
    <>
      <strong>闭环反馈控制与 PID 算法：</strong>在测控系统中，控制器根据设定值 <span className="mono">r(t)</span> 与被控量测量值{' '}
      <span className="mono">y(t)</span> 之差——偏差 <span className="mono">e(t) = r(t) − y(t)</span>——实时计算控制量{' '}
      <span className="mono">u(t)</span> 驱动执行器。<strong>比例环节（P）</strong>按当前偏差成比例输出，能加快响应但单独使用往往存在稳态误差；
      <strong>积分环节（I）</strong>对历史偏差累积，可彻底消除阶跃设定值下的稳态误差，但积分过强会降低相位裕度、增大超调；
      <strong>微分环节（D）</strong>预测偏差变化趋势，提供相位超前阻尼，有效抑制超调与振荡。
    </>,
    <>
      <strong>工程改进：微分先行、不完全微分与设定值加权：</strong>当设定值发生阶跃突变时，对误差直接求微会产生剧烈的“微分冲击”（Derivative Kick），
      使执行器瞬间饱和。采用<strong>微分先行</strong>（仅对测量值 <span className="mono">−y</span> 求微）可彻底消除该冲击；
      同时，真实传感器存在高频测量噪声，理想微分会无限放大高频噪声，因此工程中普遍采用带一阶低通滤波的<strong>不完全微分</strong>（滤波时间常数{' '}
      <span className="mono">Tf = Td / N</span>）。此外，<strong>比例设定值加权系数 b ∈ [0, 1]</strong> 可在保持抗扰动能力的同时平滑设定值跟踪超调。
    </>,
    <>
      <strong>执行器限幅与抗积分饱和（Anti-Windup）：</strong>实际执行器（如电机驱动电压、调节阀开度、加热炉功率）均存在物理上下限{' '}
      <span className="mono">[u_min, u_max]</span>。当偏差较大导致控制量饱和时，若积分项继续累积（积分饱和），在偏差反向后控制器无法及时退出饱和，造成严重超调和漫长调节时间。
      <strong>条件积分（Clamping）</strong>在饱和且误差同向时冻结积分；<strong>反算跟踪（Back-Calculation）</strong>则引入反馈项{' '}
      <span className="mono">(Ts / Tt)(u − v)</span> 将积分状态快速拉回未饱和边界，动态恢复更为平滑。
    </>,
    <>
      <strong>典型被控对象与非线性特性：</strong>本实验提供五类典型过程模型：一阶惯性加纯滞后（工业过程最常见的 FOPDT 近似）、欠阻尼二阶振荡系统、
      电枢控制直流电机（可切换转速一阶/二阶特性或位置积分型特性）、遵循托里拆利定律的非线性重力水箱液位（增益与时间常数随工作点液位变化）、
      以及带纯滞后的大惯性集总热容-热阻加热炉。
    </>,
    <>
      <strong>参数自动整定原理：</strong>对于未知或难以解析建模的对象，可采用 <strong>Åström–Hägglund 继电反馈实验</strong>：将控制器临时替换为带滞环的继电器{' '}
      <span className="mono">u = u₀ ± d</span>，迫使系统进入等幅极限环振荡，由描述函数法直接测得临界增益 <span className="mono">Ku = 4d/(πa)</span> 与临界周期{' '}
      <span className="mono">Pu</span>，再按 Ziegler–Nichols 公式给出 PID 参数。对于自衡对象，也可通过开环阶跃响应两点法（28.3% 与 63.2% 时刻）辨识等效一阶滞后参数{' '}
      <span className="mono">(K, T, L)</span>，并应用 Z-N 阶跃法或 Cohen–Coon 公式整定。
    </>,
  ],
  formulas: [
    {
      tex: String.raw`u(t) = K_p e(t) + K_i \int_0^t e(\tau)\,\mathrm{d}\tau + K_d \frac{\mathrm{d}e(t)}{\mathrm{d}t} = K_p\!\left(e(t) + \frac{1}{T_i}\int_0^t e(\tau)\,\mathrm{d}\tau + T_d \frac{\mathrm{d}e(t)}{\mathrm{d}t}\right)`,
      desc: '理想连续时间 PID 的并联形式（Kp, Ki, Kd）与标准形式（Kp, Ti, Td），两者满足 Ki = Kp/Ti、Kd = Kp·Td。',
    },
    {
      tex: String.raw`P_k = K_p(b\,r_k - y_k), \quad D_k = \frac{T_f}{T_f + T_s} D_{k-1} + \frac{K_d}{T_f + T_s}\bigl(e_{d,k} - e_{d,k-1}\bigr), \quad T_f = \frac{T_d}{N}`,
      desc: '离散位置式 PID 的比例设定值加权与不完全微分递推公式；微分先行时 e_d = −y，否则 e_d = r − y。',
    },
    {
      tex: String.raw`v_k = P_k + I_k + D_k, \quad u_k = \mathrm{sat}(v_k, u_{\min}, u_{\max}), \quad I_{k+1} = I_k + K_i T_s e_k + \frac{T_s}{T_t}(u_k - v_k)`,
      desc: '执行器限幅与反算跟踪（Back-Calculation）抗积分饱和递推式，其中 Tt 为跟踪时间常数。',
    },
    {
      tex: String.raw`\mathrm{IAE}=\int_0^T |e(t)|\,\mathrm{d}t, \quad \mathrm{ISE}=\int_0^T e^2(t)\,\mathrm{d}t, \quad \mathrm{ITAE}=\int_0^T t\,|e(t)|\,\mathrm{d}t`,
      desc: '三种常用误差积分性能指标：IAE 均衡衡量累积偏差，ISE 对大误差更敏感，ITAE 重点惩罚后期持续振荡与残余误差。',
    },
    {
      tex: String.raw`K_u = \frac{4d}{\pi\sqrt{a^2 - \varepsilon^2}}, \qquad K_p = 0.6\,K_u, \quad T_i = 0.5\,P_u, \quad T_d = 0.125\,P_u`,
      desc: '继电反馈描述函数法求临界增益 Ku（d 为继电幅值，a 为基波振荡幅值，ε 为滞环）及 Ziegler–Nichols PID 整定公式。',
    },
    {
      tex: String.raw`T = 1.5\,(t_{63.2\%} - t_{28.3\%}), \quad L = t_{63.2\%} - T, \quad K = \frac{\Delta y}{\Delta u}`,
      desc: 'Smith 两点法由开环阶跃响应辨识一阶惯性加纯滞后（FOPDT）模型参数 K、T、L，用于 Z-N 阶跃法与 Cohen–Coon 整定。',
    },
  ],
  steps: [
    '选择默认对象「一阶惯性 + 纯滞后」，观察当前 PID 闭环阶跃响应曲线与顶部上升时间、超调量、调节时间及稳态误差读数。',
    '将控制器切换为纯 P 控制，逐步增大 Kp，观察响应变快、稳态误差减小但始终不为零，且 Kp 过大时出现持续振荡。',
    '切换为 PI 与 PID 控制，点击「冻结参考」保存 PI 曲线，再加入适当微分 Td，直观对比微分环节对超调量与调节时间的抑制作用。',
    '在「设定值与外部扰动」面板中点击「施加正扰动」，观察控制量 u 与积分分量 I 如何自动补偿负载变化并恢复零稳态误差。',
    '减小控制量上限（例如将 uMax 调低至触发饱和），分别切换「无抗饱和」「条件积分」「反算跟踪」，复位观察饱和退出时的超调差异。',
    '增大测量噪声标准差 σ_n，观察控制量 u 与 D 分量的高频抖动；减小微分滤波系数 N（增大 Tf）并开启「微分先行」，对比噪声抑制效果。',
    '切换至「非线性水箱液位」或「加热炉温度」，分别点击「继电反馈 Z-N」与「一阶滞后整定」按钮，查看辨识参数并一键应用整定结果，验证闭环品质并导出 CSV 记录。',
  ],
  params: [
    { name: '比例增益', symbol: 'K_p', unit: '—', range: '0 ~ 100', desc: '决定比例作用强弱；增大可加快响应、减小稳态误差，过大易失稳' },
    { name: '积分增益 / 积分时间', symbol: 'K_i / T_i', unit: 's⁻¹ / s', range: 'Ki: 0~50; Ti: 0.05~100', desc: '控制积分累积速度，消除稳态误差；Ti 越小（Ki 越大）积分作用越强' },
    { name: '微分增益 / 微分时间', symbol: 'K_d / T_d', unit: 's / s', range: 'Kd: 0~100; Td: 0~20', desc: '提供阻尼与相位超前，抑制超调；过大易放大测量噪声' },
    { name: '微分滤波系数', symbol: 'N', unit: '—', range: '1 ~ 50', desc: '不完全微分滤波系数，Tf = Td / N；N 越小滤波越强、抗噪越好但相位超前减弱' },
    { name: '设定值加权', symbol: 'b', unit: '—', range: '0 ~ 1', desc: '比例项权重 P = Kp(b·r − y)；减小 b 可降低设定值阶跃超调而不削弱抗扰能力' },
    { name: '微分先行', symbol: 'c=0', unit: '—', range: '开 / 关', desc: '开启后仅对输出测量值求微分，消除设定值阶跃引起的控制量冲击' },
    { name: '输出限幅与抗饱和', symbol: '[u_{\\min}, u_{\\max}]', unit: '视对象', range: '视对象', desc: '限制执行器输出范围，配合条件积分或反算跟踪抑制积分饱和' },
    { name: '采样周期', symbol: 'T_s', unit: 's', range: '0.005 ~ 0.5', desc: '离散控制器更新周期；过大会引入等效滞后、降低闭环稳定性' },
    { name: '测量噪声标准差', symbol: '\\sigma_n', unit: '同输出', range: '0 ~ 视对象', desc: '叠加在反馈测量值上的高斯白噪声标准差，用于测试控制器抗噪能力' },
  ],
  questions: [
    '为什么在直流电机位置控制（含积分环节对象）中，纯比例控制即可实现阶跃设定值无静差，而一阶滞后对象必须引入积分环节？',
    '在执行器严重饱和的工况下，反算跟踪（Back-Calculation）与条件积分（Clamping）各自的优缺点是什么？跟踪时间常数 Tt 过小或过大会带来什么现象？',
    '当被控对象的纯滞后时间 τ 与时间常数 T 之比（τ/T）较大时，经典 PID 控制为什么会变差？增大微分滤波或减小 Kp/Ti 如何影响稳定裕度？',
    '非线性水箱在低液位（h = 15 cm）和高液位（h = 45 cm）处使用同一组 PID 参数时，动态响应有何差异？请结合线性化参数 K、T 随 h₀ 的变化解释原因。',
  ],
};

/* =============================== 主页面组件 =============================== */

export default function PidPage() {
  const { palette } = useTheme();

  // 被控对象选择与各对象参数
  const [plantKind, setPlantKind] = useState<PlantKind>('fopdt');
  const [fopdt, setFopdt] = useState<FopdtParams>(DEFAULT_FOPDT);
  const [second, setSecond] = useState<SecondOrderParams>(DEFAULT_SECOND);
  const [motor, setMotor] = useState<MotorParams>(DEFAULT_MOTOR);
  const [tank, setTank] = useState<TankParams>(DEFAULT_TANK);
  const [furnace, setFurnace] = useState<FurnaceParams>(DEFAULT_FURNACE);

  // PID 配置
  const [pid, setPid] = useState<PidConfig>(() => ({
    ...DEFAULT_PID,
    ...PLANT_META.fopdt.defaultPid,
  }));

  // 设定值、扰动、噪声与仿真控制
  const [sp, setSp] = useState<SetpointCfg>(PLANT_META.fopdt.defaultSp);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [windowSec, setWindowSec] = useState(PLANT_META.fopdt.windowSec);
  const [distStep, setDistStep] = useState(0);
  const [distAmp, setDistAmp] = useState(PLANT_META.fopdt.dDefault);
  const [distPeriodic, setDistPeriodic] = useState(false);
  const [distPeriod, setDistPeriod] = useState(8);
  const [noiseStd, setNoiseStd] = useState(0);

  // 显示开关与对比/整定状态
  const [showError, setShowError] = useState(true);
  const [showComponents, setShowComponents] = useState(true);
  const [fopdtMethod, setFopdtMethod] = useState<'zn' | 'cc'>('zn');
  const [tuneSummary, setTuneSummary] = useState<TuneSummary | null>(null);
  const [frozenRef, setFrozenRef] = useState<FrozenRef | null>(null);

  // 用于触发重绘的节流计数器
  const [frameTick, setFrameTick] = useState(0);
  const lastUiRef = useRef(0);

  // 当前对象元信息（直流电机位置模式动态调整单位与标签）
  const meta = useMemo<PlantMeta>(() => {
    const base = PLANT_META[plantKind];
    if (plantKind === 'motor' && motor.output === 'position') {
      return {
        ...base,
        yName: '角位置 θ',
        yUnit: 'rad',
        rRange: [-10, 10],
        rStep: 0.2,
      };
    }
    return base;
  }, [plantKind, motor.output]);

  const model = useMemo(
    () => buildPlantModel(plantKind, fopdt, second, motor, tank, furnace),
    [plantKind, fopdt, second, motor, tank, furnace],
  );

  // 实时仿真状态（放在 ref 中避免每帧 React 重建；首次挂载预演一段真实响应使首屏曲线饱满）
  const simRef = useRef<SimRuntime | null>(null);
  if (!simRef.current) {
    const initModel = buildPlantModel('fopdt', DEFAULT_FOPDT, DEFAULT_SECOND, DEFAULT_MOTOR, DEFAULT_TANK, DEFAULT_FURNACE);
    const initPid: PidConfig = { ...DEFAULT_PID, ...PLANT_META.fopdt.defaultPid };
    const initSp = PLANT_META.fopdt.defaultSp;
    const h = substepFor(initPid.Ts, initModel.maxStep);
    const sub = Math.max(1, Math.round(initPid.Ts / h));
    const plantSim = new PlantSim(initModel, h, 0);
    const ctl = new PidController(initPid);
    const analyzer = new StepAnalyzer();
    const r0 = setpointAt(0, initSp);
    analyzer.start(0, plantSim.y, r0, true);
    const hist = emptyHist();
    let t = 0;
    let lastOut = { u: 0, v: 0, p: 0, i: 0, d: 0, sat: 0 };
    let lastY = plantSim.y;
    const preSteps = Math.round(12 / initPid.Ts);
    for (let k = 0; k < preSteps; k++) {
      const r = setpointAt(t, initSp);
      const yTrue = plantSim.y;
      const out = ctl.update(r, yTrue);
      lastOut = out;
      lastY = yTrue;
      hist.t.push(t);
      hist.r.push(r);
      hist.y.push(yTrue);
      hist.yTrue.push(yTrue);
      hist.u.push(out.u);
      hist.e.push(r - yTrue);
      hist.p.push(out.p);
      hist.i.push(out.i);
      hist.d.push(out.d);
      analyzer.push(t, yTrue, r);
      for (let j = 0; j < sub; j++) plantSim.step(out.u, 0);
      t += initPid.Ts;
    }
    simRef.current = {
      plantSim,
      ctl,
      analyzer,
      t,
      accum: 0,
      lastR: r0,
      lastOut,
      lastY,
      lastDist: 0,
      hist,
    };
  }

  // 把最新配置同步到 ref，供动画帧回调读取
  const cfgRef = useRef({ sp, speed, distStep, distAmp, distPeriodic, distPeriod, noiseStd, windowSec });
  cfgRef.current = { sp, speed, distStep, distAmp, distPeriodic, distPeriod, noiseStd, windowSec };

  // 对象参数变化时在线更新模型（保持状态连续）
  useEffect(() => {
    const s = simRef.current!;
    const h = substepFor(s.ctl.cfg.Ts, model.maxStep);
    s.plantSim.setStep(h);
    s.plantSim.setModel(model);
  }, [model]);

  // PID 参数变化时无扰更新控制器
  useEffect(() => {
    const s = simRef.current!;
    const prevTs = s.ctl.cfg.Ts;
    s.ctl.setConfig(pid, { r: s.lastR, y: s.lastY });
    if (Math.abs(pid.Ts - prevTs) > 1e-12) {
      const h = substepFor(pid.Ts, s.plantSim.model.maxStep);
      s.plantSim.setStep(h);
    }
  }, [pid]);

  // 复位仿真
  const resetSim = useCallback(
    (overrideModel?: PlantModel, overridePid?: PidConfig, overrideSp?: SetpointCfg) => {
      const s = simRef.current!;
      const m = overrideModel ?? model;
      const p = overridePid ?? pid;
      const spNow = overrideSp ?? sp;
      const h = substepFor(p.Ts, m.maxStep);
      s.plantSim = new PlantSim(m, h, 0);
      s.ctl = new PidController(p);
      s.t = 0;
      s.accum = 0;
      const r0 = setpointAt(0, spNow);
      s.lastR = r0;
      s.lastY = s.plantSim.y;
      s.lastOut = { u: 0, v: 0, p: 0, i: 0, d: 0, sat: 0 };
      s.lastDist = 0;
      s.hist = emptyHist();
      s.analyzer = new StepAnalyzer();
      s.analyzer.start(0, s.plantSim.y, r0, spNow.mode !== 'ramp');
      setDistStep(0);
      setFrameTick((v) => v + 1);
    },
    [model, pid, sp],
  );

  // 切换被控对象时加载对应默认参数并复位
  const handleSelectPlant = useCallback(
    (next: PlantKind) => {
      const m = PLANT_META[next];
      const nextPid: PidConfig = { ...pid, ...m.defaultPid };
      const nextSp: SetpointCfg = { ...m.defaultSp };
      setPlantKind(next);
      setPid(nextPid);
      setSp(nextSp);
      setWindowSec(m.windowSec);
      setDistAmp(m.dDefault);
      setDistStep(0);
      setDistPeriodic(false);
      setNoiseStd(0);
      setTuneSummary(null);
      setFrozenRef(null);
      const nextModel = buildPlantModel(next, fopdt, second, motor, tank, furnace);
      resetSim(nextModel, nextPid, nextSp);
    },
    [pid, fopdt, second, motor, tank, furnace, resetSim],
  );

  // 切换直流电机输出模式（转速 ↔ 位置）
  const handleMotorOutput = useCallback(
    (output: 'speed' | 'position') => {
      const nextMotor: MotorParams = { ...motor, output };
      const nextSp: SetpointCfg =
        output === 'position'
          ? { mode: 'step', value: 3.14, lo: 0, hi: 3.14, period: 8 }
          : { ...PLANT_META.motor.defaultSp };
      const nextPid: PidConfig =
        output === 'position'
          ? { ...pid, Kp: 12, Ti: 2.5, Td: 0.18, Ki: 4.8, Kd: 2.16, uMin: -24, uMax: 24, Ts: 0.01 }
          : { ...pid, ...PLANT_META.motor.defaultPid };
      setMotor(nextMotor);
      setSp(nextSp);
      setPid(nextPid);
      setTuneSummary(null);
      setFrozenRef(null);
      const nextModel = dcMotorModel(nextMotor);
      resetSim(nextModel, nextPid, nextSp);
    },
    [motor, pid, resetSim],
  );

  // 切换并联/标准形式时无损换算参数
  const handleFormChange = useCallback((nextForm: PidForm) => {
    setPid((prev) => {
      if (prev.form === nextForm) return prev;
      const g = effectiveGains({ ...prev, type: 'PID' });
      if (nextForm === 'parallel') {
        return {
          ...prev,
          form: 'parallel',
          Kp: Number(g.kp.toPrecision(4)),
          Ki: Number(g.ki.toPrecision(4)),
          Kd: Number(g.kd.toPrecision(4)),
        };
      }
      const kp = Math.max(prev.Kp, 1e-4);
      const Ti = prev.Ki > 1e-6 ? kp / prev.Ki : 100;
      const Td = prev.Kd / kp;
      return {
        ...prev,
        form: 'standard',
        Kp: Number(kp.toPrecision(4)),
        Ti: Number(Math.min(100, Math.max(0.05, Ti)).toPrecision(4)),
        Td: Number(Math.min(20, Math.max(0, Td)).toPrecision(4)),
      };
    });
  }, []);

  // 主仿真动画循环（固定 Ts 采样 + RK4 子步积分）
  useAnimationFrame((dt, now) => {
    const s = simRef.current!;
    const c = cfgRef.current;
    const Ts = s.ctl.cfg.Ts;
    const h = s.plantSim.h;
    const sub = Math.max(1, Math.round(Ts / h));

    s.accum += dt * c.speed;
    let steps = 0;
    const maxSteps = 300;
    while (s.accum >= Ts && steps < maxSteps) {
      s.accum -= Ts;
      steps++;

      const t = s.t;
      const r = setpointAt(t, c.sp);
      const yTrue = s.plantSim.y;
      if (c.sp.mode !== 'ramp' && Math.abs(r - s.lastR) > 1e-9) {
        s.analyzer.start(t, yTrue, r, true);
      } else if (c.sp.mode === 'ramp' && s.analyzer.isStep) {
        s.analyzer.start(t, yTrue, r, false);
      }
      s.lastR = r;

      const dNow =
        c.distStep + (c.distPeriodic ? c.distAmp * Math.sin((2 * Math.PI * t) / Math.max(0.5, c.distPeriod)) : 0);
      const yMeas = c.noiseStd > 0 ? yTrue + c.noiseStd * randn() : yTrue;
      const out = s.ctl.update(r, yMeas);

      s.lastOut = out;
      s.lastY = yTrue;
      s.lastDist = dNow;

      const hist = s.hist;
      hist.t.push(t);
      hist.r.push(r);
      hist.y.push(yMeas);
      hist.yTrue.push(yTrue);
      hist.u.push(out.u);
      hist.e.push(r - yTrue);
      hist.p.push(out.p);
      hist.i.push(out.i);
      hist.d.push(out.d);

      if (hist.t.length > MAX_HIST) {
        hist.t = hist.t.slice(TRIM_HIST);
        hist.r = hist.r.slice(TRIM_HIST);
        hist.y = hist.y.slice(TRIM_HIST);
        hist.yTrue = hist.yTrue.slice(TRIM_HIST);
        hist.u = hist.u.slice(TRIM_HIST);
        hist.e = hist.e.slice(TRIM_HIST);
        hist.p = hist.p.slice(TRIM_HIST);
        hist.i = hist.i.slice(TRIM_HIST);
        hist.d = hist.d.slice(TRIM_HIST);
      }

      s.analyzer.push(t, yTrue, r);
      for (let j = 0; j < sub; j++) {
        s.plantSim.step(out.u, dNow);
      }
      s.t += Ts;
    }
    if (steps === maxSteps) s.accum = 0;

    if (now - lastUiRef.current >= 45) {
      lastUiRef.current = now;
      setFrameTick((v) => v + 1);
    }
  }, running);

  // 自动整定：继电反馈 Ziegler-Nichols
  const handleRelayTune = useCallback(() => {
    const tuneType: TuneType = pid.type === 'P' ? 'P' : pid.type === 'PI' ? 'PI' : 'PID';
    let rTarget = sp.mode === 'step' ? sp.value : 0.5 * (sp.lo + sp.hi);
    let bias = 0;
    let dAmp = 1;
    let hysteresis = 0.01;
    let tMax = 120;

    if (plantKind === 'fopdt') {
      rTarget = Math.abs(rTarget) > 0.05 ? rTarget : 1;
      bias = rTarget / Math.max(Math.abs(fopdt.K), 0.1);
      dAmp = Math.max(0.5, Math.min(3, (pid.uMax - pid.uMin) * 0.15));
      hysteresis = 0.005;
      tMax = Math.max(80, 40 * (fopdt.T + fopdt.tau));
    } else if (plantKind === 'second') {
      rTarget = Math.abs(rTarget) > 0.05 ? rTarget : 1;
      bias = rTarget / Math.max(Math.abs(second.K), 0.1);
      dAmp = Math.max(0.5, Math.min(3, (pid.uMax - pid.uMin) * 0.15));
      hysteresis = 0.02;
      tMax = 60;
    } else if (plantKind === 'motor') {
      if (motor.output === 'speed') {
        rTarget = Math.abs(rTarget) > 1 ? rTarget : 20;
        bias = (rTarget * (motor.R * motor.b + motor.Kt * motor.Ke)) / Math.max(motor.Kt, 0.05);
        dAmp = Math.max(2, Math.min(8, (pid.uMax - pid.uMin) * 0.2));
        hysteresis = 0.15;
        tMax = 40;
      } else {
        rTarget = Math.abs(rTarget) > 0.2 ? rTarget : 3.14;
        bias = 0;
        dAmp = Math.max(2, Math.min(8, (pid.uMax - pid.uMin) * 0.2));
        hysteresis = 0.02;
        tMax = 40;
      }
    } else if (plantKind === 'tank') {
      const hRef = Math.min(tank.Hmax * 0.85, Math.max(0.1, rTarget / 100));
      rTarget = hRef * 100;
      const q0 = ((tank.cd ?? 0.8) * tank.a * Math.sqrt(2 * G * hRef)) / LPM;
      bias = Math.min(pid.uMax - 2, Math.max(pid.uMin + 2, q0));
      dAmp = Math.max(1.5, Math.min(bias - pid.uMin, pid.uMax - bias, 6));
      hysteresis = 0.25;
      tMax = 500;
    } else if (plantKind === 'furnace') {
      rTarget = Math.max(furnace.Ta + 20, rTarget);
      const p0 = (rTarget - furnace.Ta) / furnace.Rth;
      bias = Math.min(pid.uMax - 100, Math.max(pid.uMin + 100, p0));
      dAmp = Math.max(80, Math.min(bias - pid.uMin, pid.uMax - bias, 500));
      hysteresis = 0.5;
      tMax = Math.max(300, 20 * furnace.C * furnace.Rth);
    }

    const res = relayAutotune({
      model,
      r: rTarget,
      d: dAmp,
      bias,
      hysteresis,
      Ts: pid.Ts,
      tMax,
      uMin: pid.uMin,
      uMax: pid.uMax,
    });

    if (!res || !Number.isFinite(res.Ku) || !Number.isFinite(res.Pu) || res.Pu <= 0) {
      toast('继电反馈未形成稳定极限环，请检查对象参数或增大控制量限幅', 'warn');
      return;
    }
    const tuned = znUltimate(res.Ku, res.Pu, tuneType);
    setTuneSummary({
      method: `继电反馈 Z-N (${tuneType})`,
      detail: `Ku = ${fmtNum(res.Ku, 4)}, Pu = ${fmtNum(res.Pu, 4)} s, a = ${fmtNum(res.a, 3)}`,
      result: tuned,
      type: tuneType,
    });
    toast(`继电反馈整定完成：Ku=${fmtNum(res.Ku, 3)}，Pu=${fmtNum(res.Pu, 3)} s`);
  }, [model, pid, plantKind, sp, fopdt, second, motor, tank, furnace]);

  // 自动整定：一阶滞后辨识 + Z-N 阶跃法 / Cohen-Coon 法
  const handleFopdtTune = useCallback(() => {
    const tuneType: TuneType = pid.type === 'P' ? 'P' : pid.type === 'PI' ? 'PI' : 'PID';
    let u0 = 0;
    let du = 1;
    if (plantKind === 'motor') {
      u0 = 0;
      du = 10;
    } else if (plantKind === 'tank') {
      const hRef = Math.min(tank.Hmax * 0.85, Math.max(0.1, (sp.mode === 'step' ? sp.value : 30) / 100));
      u0 = ((tank.cd ?? 0.8) * tank.a * Math.sqrt(2 * G * hRef)) / LPM;
      du = 2.0;
    } else if (plantKind === 'furnace') {
      const rRef = Math.max(furnace.Ta + 20, sp.mode === 'step' ? sp.value : 150);
      u0 = (rRef - furnace.Ta) / furnace.Rth;
      du = 200;
    }

    const st = stepTest(model, u0, du, { tMax: 4000 });
    if (!st.ok) {
      toast(st.reason ?? '开环阶跃辨识失败', 'warn');
      return;
    }
    const L = Math.max(st.L, pid.Ts * 1.5);
    const tuned = fopdtMethod === 'cc' ? cohenCoon(st.K, st.T, L, tuneType) : znStep(st.K, st.T, L, tuneType);
    setTuneSummary({
      method: `${fopdtMethod === 'cc' ? 'Cohen–Coon' : 'Z-N 阶跃法'} (${tuneType})`,
      detail: `K = ${fmtNum(st.K, 4)}, T = ${fmtNum(st.T, 4)} s, L = ${fmtNum(L, 4)} s`,
      result: tuned,
      type: tuneType,
    });
    toast(`一阶滞后辨识完成：K=${fmtNum(st.K, 3)}, T=${fmtNum(st.T, 3)} s, L=${fmtNum(L, 3)} s`);
  }, [model, pid.type, pid.Ts, plantKind, tank, furnace, sp, fopdtMethod]);

  // 一键应用整定参数
  const handleApplyTune = useCallback(() => {
    if (!tuneSummary) return;
    const { Kp, Ti, Td } = tuneSummary.result;
    const clampedKp = Number(Math.min(100, Math.max(0.01, Kp)).toPrecision(4));
    const clampedTi = Number.isFinite(Ti) ? Number(Math.min(100, Math.max(0.05, Ti)).toPrecision(4)) : 100;
    const clampedTd = Number(Math.min(20, Math.max(0, Td)).toPrecision(4));
    const Ki = Number.isFinite(Ti) && Ti > 0 ? Number((clampedKp / clampedTi).toPrecision(4)) : 0;
    const Kd = Number((clampedKp * clampedTd).toPrecision(4));
    setPid((prev) => ({
      ...prev,
      type: tuneSummary.type,
      Kp: clampedKp,
      Ti: clampedTi,
      Td: clampedTd,
      Ki,
      Kd,
    }));
    toast(`已应用整定参数：Kp=${clampedKp}, Ti=${clampedTi}s, Td=${clampedTd}s`);
  }, [tuneSummary]);

  // 冻结当前阶跃响应作为参考对比曲线
  const handleFreezeRef = useCallback(() => {
    const s = simRef.current!;
    const resp = s.analyzer.response();
    if (resp.t.length < 5) {
      toast('当前响应数据过少，请等待仿真运行后再冻结参考曲线', 'warn');
      return;
    }
    const g = effectiveGains(pid);
    const label =
      pid.form === 'standard'
        ? `${pid.type} Kp=${fmtNum(pid.Kp, 3)} Ti=${fmtNum(g.Ti, 3)}s Td=${fmtNum(g.Td, 3)}s`
        : `${pid.type} Kp=${fmtNum(pid.Kp, 3)} Ki=${fmtNum(g.ki, 3)} Kd=${fmtNum(g.kd, 3)}`;
    setFrozenRef({
      t: resp.t,
      y: resp.y,
      label,
      metrics: s.analyzer.metrics(),
    });
    toast('已冻结参考曲线，调整参数或复位即可叠加对比');
  }, [pid]);

  // 导出与保存记录快照
  const getSnapshot = useCallback((): RecordSnapshot => {
    const s = simRef.current!;
    const h = s.hist;
    const m = s.analyzer.metrics();
    const g = effectiveGains(pid);
    const uUnitStr = meta.uUnit ? ` (${meta.uUnit})` : '';
    const yUnitStr = meta.yUnit ? ` (${meta.yUnit})` : '';
    const rows: number[][] = [];
    for (let k = 0; k < h.t.length; k++) {
      rows.push([h.t[k], h.r[k], h.y[k], h.u[k], h.e[k], h.p[k], h.i[k], h.d[k]]);
    }
    return {
      params: {
        被控对象: meta.label,
        控制器类型: pid.type,
        PID形式: pid.form === 'standard' ? '标准形式' : '并联形式',
        Kp: Number(g.kp.toPrecision(4)),
        Ki: Number(g.ki.toPrecision(4)),
        Kd: Number(g.kd.toPrecision(4)),
        微分滤波N: pid.N,
        设定值加权b: pid.b,
        微分先行: pid.derivOnMeasurement,
        抗饱和模式: pid.antiWindup,
        采样周期Ts_s: pid.Ts,
        测量噪声标准差: noiseStd,
      },
      metrics: {
        上升时间_s: Number.isFinite(m.riseTime) ? Number(m.riseTime.toPrecision(4)) : '—',
        超调量_pct: Number.isFinite(m.overshoot) ? Number(m.overshoot.toPrecision(4)) : '—',
        调节时间_s: Number.isFinite(m.settlingTime) ? Number(m.settlingTime.toPrecision(4)) : '—',
        稳态误差: Number.isFinite(m.ess) ? Number(m.ess.toPrecision(4)) : '—',
        IAE: Number(m.iae.toPrecision(4)),
        ISE: Number(m.ise.toPrecision(4)),
        ITAE: Number(m.itae.toPrecision(4)),
      },
      series: [
        {
          name: 'PID闭环响应',
          columns: [
            't (s)',
            `r${yUnitStr}`,
            `y${yUnitStr}`,
            `u${uUnitStr}`,
            `e${yUnitStr}`,
            `P${uUnitStr}`,
            `I${uUnitStr}`,
            `D${uUnitStr}`,
          ],
          rows,
        },
      ],
    };
  }, [meta, pid, noiseStd]);

  // 读取当前仿真帧数据与性能指标
  const sim = simRef.current!;
  const metrics = sim.analyzer.metrics();
  const sat = sim.lastOut.sat;
  const tNow = sim.t;
  const tMin = Math.max(0, tNow - windowSec);
  const tMax = Math.max(windowSec, tNow);

  // 图表 ①：设定值 r、系统输出 y（含冻结参考）、误差 e
  const responseOption = useMemo(() => {
    const h = sim.hist;
    const rData: number[][] = [];
    const yData: number[][] = [];
    const eData: number[][] = [];
    for (let k = 0; k < h.t.length; k++) {
      const tk = h.t[k];
      if (tk < tMin) continue;
      rData.push([tk, h.r[k]]);
      yData.push([tk, h.y[k]]);
      if (showError) eData.push([tk, h.e[k]]);
    }

    const series: Record<string, unknown>[] = [
      line(`设定值 r`, rData, palette.series[0], {
        lineStyle: { width: 1.6, type: 'dashed', color: palette.series[0] },
      }),
      line(`${meta.yName}`, yData, palette.series[1], {
        lineStyle: { width: 2.2, color: palette.series[1] },
      }),
    ];

    if (frozenRef) {
      const refData: number[][] = [];
      const t0 = sim.analyzer.t0;
      for (let k = 0; k < frozenRef.t.length; k++) {
        const tk = t0 + frozenRef.t[k];
        if (tk < tMin || tk > tMax) continue;
        refData.push([tk, frozenRef.y[k]]);
      }
      series.push(
        line('参考曲线 y_ref', refData, palette.series[3], {
          lineStyle: { width: 1.6, type: 'dashed', color: palette.series[3], opacity: 0.85 },
        }),
      );
    }

    if (showError) {
      series.push(
        line('误差 e', eData, palette.series[2], {
          lineStyle: { width: 1.3, color: palette.series[2], opacity: 0.8 },
        }),
      );
    }

    return {
      ...baseOption(palette, { legend: true, grid: { left: 58, right: 18, top: 34, bottom: 38 } }),
      xAxis: axis(palette, { name: '时间 t (s)', min: tMin, max: tMax, nameGap: 24 }),
      yAxis: axis(palette, {
        name: meta.yUnit ? `${meta.yName} (${meta.yUnit})` : meta.yName,
        scale: true,
        nameGap: 42,
      }),
      series,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, frameTick, tMin, tMax, showError, frozenRef, meta.yName, meta.yUnit]);

  // 图表 ②：控制量 u 与 P/I/D 分量分解
  const controlOption = useMemo(() => {
    const h = sim.hist;
    const uData: number[][] = [];
    const pData: number[][] = [];
    const iData: number[][] = [];
    const dData: number[][] = [];
    for (let k = 0; k < h.t.length; k++) {
      const tk = h.t[k];
      if (tk < tMin) continue;
      uData.push([tk, h.u[k]]);
      if (showComponents) {
        pData.push([tk, h.p[k]]);
        iData.push([tk, h.i[k]]);
        dData.push([tk, h.d[k]]);
      }
    }

    const series: Record<string, unknown>[] = [
      line(meta.uName, uData, palette.series[0], {
        lineStyle: { width: 2.2, color: palette.series[0] },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { color: palette.textMute, fontSize: 10, position: 'insideEndTop' },
          lineStyle: { color: palette.danger, type: 'dotted', width: 1, opacity: 0.65 },
          data: [
            { yAxis: pid.uMax, name: 'uMax' },
            { yAxis: pid.uMin, name: 'uMin' },
          ],
        },
      }),
    ];

    if (showComponents) {
      series.push(
        line('比例 P', pData, palette.series[1], { lineStyle: { width: 1.3, color: palette.series[1], opacity: 0.85 } }),
        line('积分 I', iData, palette.series[3], { lineStyle: { width: 1.3, color: palette.series[3], opacity: 0.85 } }),
        line('微分 D', dData, palette.series[2], { lineStyle: { width: 1.3, color: palette.series[2], opacity: 0.85 } }),
      );
    }

    return {
      ...baseOption(palette, { legend: true, grid: { left: 58, right: 18, top: 34, bottom: 38 } }),
      xAxis: axis(palette, { name: '时间 t (s)', min: tMin, max: tMax, nameGap: 24 }),
      yAxis: axis(palette, {
        name: meta.uUnit ? `${meta.uName} (${meta.uUnit})` : meta.uName,
        scale: true,
        nameGap: 42,
      }),
      series,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [palette, frameTick, tMin, tMax, showComponents, pid.uMin, pid.uMax, meta.uName, meta.uUnit]);

  const useP = pid.type.includes('P');
  const useI = pid.type.includes('I');
  const useD = pid.type.includes('D');

  return (
    <LabPage id="pid" doc={DOC} actions={<RecordActions experimentId="pid" getSnapshot={getSnapshot} />}>
      {/* 顶部仿真控制工具栏 */}
      <div className="pid-toolbar" data-testid="pid-toolbar">
        <div className="pid-toolbar-left">
          <Button
            variant={running ? 'default' : 'primary'}
            icon={running ? 'pause' : 'play'}
            onClick={() => setRunning((r) => !r)}
            data-testid="pid-run"
          >
            {running ? '暂停' : '开始'}
          </Button>
          <Button icon="reset" onClick={() => resetSim()} data-testid="pid-reset">
            复位
          </Button>
          <span className="pid-sep" />
          <Segmented
            size="sm"
            testId="pid-speed"
            value={String(speed)}
            onChange={(v) => setSpeed(Number(v))}
            options={[
              { value: '0.25', label: '0.25×' },
              { value: '0.5', label: '0.5×' },
              { value: '1', label: '1×' },
              { value: '2', label: '2×' },
              { value: '5', label: '5×' },
              { value: '10', label: '10×' },
            ]}
          />
          <span className="pid-sep" />
          <Button icon="camera" onClick={handleFreezeRef} data-testid="pid-freeze">
            冻结参考
          </Button>
          {frozenRef && (
            <Button variant="ghost" icon="close" onClick={() => setFrozenRef(null)} data-testid="pid-clear-ref">
              清除参考
            </Button>
          )}
        </div>

        <div className="pid-toolbar-right">
          <span className={`pid-sat-badge ${sat !== 0 ? 'sat-on' : ''}`} data-testid="pid-sat-led">
            <Led on={sat !== 0} tone={sat !== 0 ? 'danger' : 'ok'} />
            <span>{sat === 1 ? '上限饱和' : sat === -1 ? '下限饱和' : '输出未饱和'}</span>
          </span>
          <Led on={metrics.settled} tone="ok" label={metrics.settled ? '已稳态' : '过渡中'} />
          <div className="pid-live-clock" data-testid="pid-clock">
            <span>t</span>
            {tNow.toFixed(2)} s
          </div>
        </div>
      </div>

      {/* 主体左右两栏布局 */}
      <div className="lab-layout">
        {/* 左侧控制栏 */}
        <div className="lab-controls">
          {/* 1. 被控对象选择与参数 */}
          <Panel title="被控对象" subtitle={meta.label}>
            <Select<PlantKind>
              label="对象模型"
              testId="pid-plant-select"
              value={plantKind}
              onChange={handleSelectPlant}
              options={[
                { value: 'fopdt', label: '一阶惯性 + 纯滞后 (FOPDT)' },
                { value: 'second', label: '二阶振荡系统' },
                { value: 'motor', label: '直流电机 (转速 / 位置)' },
                { value: 'tank', label: '非线性水箱液位' },
                { value: 'furnace', label: '加热炉温度' },
              ]}
            />
            <div className="pid-plant-eq">{plantEquationText(plantKind, fopdt, second, motor, tank, furnace)}</div>

            {plantKind === 'fopdt' && (
              <>
                <Slider label="静态增益 K" value={fopdt.K} min={0.2} max={5} step={0.1} onChange={(K) => setFopdt((p) => ({ ...p, K }))} testId="pid-fopdt-k" />
                <Slider label="时间常数 T" value={fopdt.T} min={0.2} max={10} step={0.1} unit="s" onChange={(T) => setFopdt((p) => ({ ...p, T }))} testId="pid-fopdt-t" />
                <Slider label="纯滞后 τ" value={fopdt.tau} min={0} max={3} step={0.05} unit="s" onChange={(tau) => setFopdt((p) => ({ ...p, tau }))} testId="pid-fopdt-tau" />
              </>
            )}

            {plantKind === 'second' && (
              <>
                <Slider label="静态增益 K" value={second.K} min={0.2} max={5} step={0.1} onChange={(K) => setSecond((p) => ({ ...p, K }))} testId="pid-sec-k" />
                <Slider label="自然频率 ωn" value={second.wn} min={0.5} max={8} step={0.1} unit="rad/s" onChange={(wn) => setSecond((p) => ({ ...p, wn }))} testId="pid-sec-wn" />
                <Slider label="阻尼比 ζ" value={second.zeta} min={0.05} max={2} step={0.05} onChange={(zeta) => setSecond((p) => ({ ...p, zeta }))} testId="pid-sec-zeta" />
              </>
            )}

            {plantKind === 'motor' && (
              <>
                <div className="pid-compact-seg">
                  <span>被控量</span>
                  <Segmented
                    size="sm"
                    testId="pid-motor-mode"
                    value={motor.output}
                    onChange={handleMotorOutput}
                    options={[
                      { value: 'speed', label: '转速 ω' },
                      { value: 'position', label: '位置 θ' },
                    ]}
                  />
                </div>
                <Slider label="电枢电阻 R" value={motor.R} min={0.5} max={8} step={0.1} unit="Ω" onChange={(R) => setMotor((p) => ({ ...p, R }))} />
                <Slider label="转动惯量 J" value={motor.J} min={0.01} max={0.3} step={0.01} unit="kg·m²" onChange={(J) => setMotor((p) => ({ ...p, J }))} />
                <Slider label="粘滞摩擦 b" value={motor.b} min={0.01} max={0.3} step={0.01} unit="N·m·s" onChange={(b) => setMotor((p) => ({ ...p, b }))} />
                <Slider label="转矩常数 Kt" value={motor.Kt} min={0.1} max={1.5} step={0.05} unit="N·m/A" onChange={(Kt) => setMotor((p) => ({ ...p, Kt, Ke: Kt }))} />
              </>
            )}

            {plantKind === 'tank' && (
              <>
                <Slider label="水箱截面积 A" value={tank.A} min={0.02} max={0.15} step={0.005} unit="m²" onChange={(A) => setTank((p) => ({ ...p, A }))} />
                <Slider
                  label="出水孔面积 a"
                  value={Number((tank.a * 1e4).toFixed(2))}
                  min={0.4}
                  max={3.0}
                  step={0.1}
                  unit="cm²"
                  onChange={(aCm2) => setTank((p) => ({ ...p, a: aCm2 * 1e-4 }))}
                />
                <Slider label="流量系数 Cd" value={tank.cd ?? 0.8} min={0.5} max={1.0} step={0.02} onChange={(cd) => setTank((p) => ({ ...p, cd }))} />
              </>
            )}

            {plantKind === 'furnace' && (
              <>
                <Slider label="热容 C" value={furnace.C} min={50} max={600} step={10} unit="J/K" onChange={(C) => setFurnace((p) => ({ ...p, C }))} />
                <Slider label="热阻 R_th" value={furnace.Rth} min={0.05} max={0.4} step={0.01} unit="K/W" onChange={(Rth) => setFurnace((p) => ({ ...p, Rth }))} />
                <Slider label="纯滞后 τ" value={furnace.tau} min={0} max={6} step={0.2} unit="s" onChange={(tau) => setFurnace((p) => ({ ...p, tau }))} />
                <Slider label="环境温度 Ta" value={furnace.Ta} min={0} max={40} step={1} unit="°C" onChange={(Ta) => setFurnace((p) => ({ ...p, Ta }))} />
              </>
            )}
          </Panel>

          {/* 2. PID 控制器参数面板 */}
          <Panel title="PID 控制器" subtitle={pid.form === 'standard' ? '标准形式' : '并联形式'}>
            <div className="pid-compact-seg">
              <span>结构</span>
              <Segmented<PidType>
                size="sm"
                testId="pid-type"
                value={pid.type}
                onChange={(type) => setPid((p) => ({ ...p, type }))}
                options={[
                  { value: 'P', label: 'P' },
                  { value: 'PI', label: 'PI' },
                  { value: 'PD', label: 'PD' },
                  { value: 'PID', label: 'PID' },
                ]}
              />
            </div>

            <div className="pid-compact-seg">
              <span>形式</span>
              <Segmented<PidForm>
                size="sm"
                testId="pid-form"
                value={pid.form}
                onChange={handleFormChange}
                options={[
                  { value: 'standard', label: '标准 Kp/Ti/Td' },
                  { value: 'parallel', label: '并联 Kp/Ki/Kd' },
                ]}
              />
            </div>

            <Slider
              label="比例增益 Kp"
              value={pid.Kp}
              min={0}
              max={plantKind === 'furnace' ? 120 : 30}
              step={plantKind === 'furnace' ? 0.5 : 0.05}
              disabled={!useP}
              onChange={(Kp) => setPid((p) => ({ ...p, Kp }))}
              testId="pid-kp"
            />

            {pid.form === 'standard' ? (
              <>
                <Slider
                  label="积分时间 Ti"
                  value={pid.Ti}
                  min={0.05}
                  max={60}
                  step={0.05}
                  log
                  unit="s"
                  disabled={!useI}
                  onChange={(Ti) => setPid((p) => ({ ...p, Ti }))}
                  testId="pid-ti"
                />
                <Slider
                  label="微分时间 Td"
                  value={pid.Td}
                  min={0}
                  max={plantKind === 'furnace' || plantKind === 'tank' ? 10 : 3}
                  step={0.02}
                  unit="s"
                  disabled={!useD}
                  onChange={(Td) => setPid((p) => ({ ...p, Td }))}
                  testId="pid-td"
                />
              </>
            ) : (
              <>
                <Slider
                  label="积分增益 Ki"
                  value={pid.Ki}
                  min={0}
                  max={plantKind === 'furnace' ? 20 : 15}
                  step={0.05}
                  unit="s⁻¹"
                  disabled={!useI}
                  onChange={(Ki) => setPid((p) => ({ ...p, Ki }))}
                  testId="pid-ki"
                />
                <Slider
                  label="微分增益 Kd"
                  value={pid.Kd}
                  min={0}
                  max={plantKind === 'furnace' ? 150 : 10}
                  step={0.05}
                  unit="s"
                  disabled={!useD}
                  onChange={(Kd) => setPid((p) => ({ ...p, Kd }))}
                  testId="pid-kd"
                />
              </>
            )}

            <ControlGroup title="微分改善与抗饱和">
              <Slider
                label="微分滤波系数 N"
                value={pid.N}
                min={1}
                max={50}
                step={1}
                disabled={!useD}
                hint="Tf = Td / N，越小滤波越强"
                onChange={(N) => setPid((p) => ({ ...p, N }))}
                testId="pid-n"
              />
              <Slider
                label="设定值加权 b"
                value={pid.b}
                min={0}
                max={1}
                step={0.05}
                disabled={!useP}
                hint="P = Kp(b·r − y)"
                onChange={(b) => setPid((p) => ({ ...p, b }))}
                testId="pid-b"
              />
              <Toggle
                label="微分先行（对测量值求微）"
                checked={pid.derivOnMeasurement}
                onChange={(derivOnMeasurement) => setPid((p) => ({ ...p, derivOnMeasurement }))}
                testId="pid-deriv-meas"
              />
              <Select<AntiWindup>
                label="抗积分饱和模式"
                testId="pid-antiwindup"
                value={pid.antiWindup}
                onChange={(antiWindup) => setPid((p) => ({ ...p, antiWindup }))}
                options={[
                  { value: 'backcalc', label: '反算跟踪 (Back-Calculation)' },
                  { value: 'clamping', label: '条件积分 (Clamping)' },
                  { value: 'none', label: '无抗饱和 (None)' },
                ]}
              />
              <Slider
                label="输出下限 uMin"
                value={pid.uMin}
                min={meta.uRange[0]}
                max={pid.uMax - meta.uStep}
                step={meta.uStep}
                unit={meta.uUnit}
                onChange={(uMin) => setPid((p) => ({ ...p, uMin }))}
                testId="pid-umin"
              />
              <Slider
                label="输出上限 uMax"
                value={pid.uMax}
                min={pid.uMin + meta.uStep}
                max={meta.uRange[1]}
                step={meta.uStep}
                unit={meta.uUnit}
                onChange={(uMax) => setPid((p) => ({ ...p, uMax }))}
                testId="pid-umax"
              />
              <Slider
                label="采样周期 Ts"
                value={pid.Ts}
                min={0.005}
                max={0.5}
                step={0.005}
                log
                unit="s"
                onChange={(Ts) => setPid((p) => ({ ...p, Ts }))}
                testId="pid-ts"
              />
            </ControlGroup>
          </Panel>

          {/* 3. 自动整定面板 */}
          <Panel title="自动整定" subtitle="Z-N / Cohen–Coon">
            <div className="pid-compact-seg">
              <span>阶跃整定公式</span>
              <Segmented
                size="sm"
                value={fopdtMethod}
                onChange={setFopdtMethod}
                options={[
                  { value: 'zn', label: 'Z-N 阶跃' },
                  { value: 'cc', label: 'Cohen–Coon' },
                ]}
              />
            </div>
            <div className="pid-tune-btns">
              <Button icon="bolt" onClick={handleRelayTune} data-testid="pid-tune-relay">
                继电反馈 Z-N
              </Button>
              <Button icon="target" onClick={handleFopdtTune} data-testid="pid-tune-fopdt">
                一阶滞后整定
              </Button>
            </div>
            {tuneSummary ? (
              <div className="pid-tune-card" data-testid="pid-tune-result">
                <div className="pid-tune-head">
                  <span>{tuneSummary.method}</span>
                  <Badge tone="accent">{tuneSummary.type}</Badge>
                </div>
                <div className="pid-tune-meta">{tuneSummary.detail}</div>
                <div className="pid-tune-grid">
                  <div className="pid-tune-item">
                    <small>Kp</small>
                    <strong>{fmtNum(tuneSummary.result.Kp, 4)}</strong>
                  </div>
                  <div className="pid-tune-item">
                    <small>Ti (s)</small>
                    <strong>{Number.isFinite(tuneSummary.result.Ti) ? fmtNum(tuneSummary.result.Ti, 4) : '∞'}</strong>
                  </div>
                  <div className="pid-tune-item">
                    <small>Td (s)</small>
                    <strong>{fmtNum(tuneSummary.result.Td, 4)}</strong>
                  </div>
                </div>
                <Button variant="primary" icon="check" onClick={handleApplyTune} data-testid="pid-tune-apply">
                  一键应用整定参数
                </Button>
              </div>
            ) : (
              <div className="hint small">点击上方按钮对当前被控对象执行离线自整定辨识，结果支持一键应用。</div>
            )}
          </Panel>
        </div>

        {/* 右侧主区：指标 + 双实时图表 + 设定值/扰动 */}
        <div className="lab-main">
          {/* 实时性能指标读数 */}
          <div className="pid-metrics-grid" data-testid="pid-metrics">
            <Readout
              label="上升时间 tr"
              value={metrics.isStep ? fmtNum(metrics.riseTime, 3) : '—'}
              unit={metrics.isStep && Number.isFinite(metrics.riseTime) ? 's' : ''}
              tone="ch2"
              sub={frozenRef && Number.isFinite(frozenRef.metrics.riseTime) ? `参考 ${fmtNum(frozenRef.metrics.riseTime, 3)} s` : '10% → 90%'}
              testId="pid-metric-tr"
            />
            <Readout
              label="超调量 σ%"
              value={metrics.isStep ? fmtNum(metrics.overshoot, 3) : '—'}
              unit={metrics.isStep && Number.isFinite(metrics.overshoot) ? '%' : ''}
              tone={metrics.overshoot > 20 ? 'danger' : metrics.overshoot > 10 ? 'warn' : 'ok'}
              sub={frozenRef && Number.isFinite(frozenRef.metrics.overshoot) ? `参考 ${fmtNum(frozenRef.metrics.overshoot, 3)}%` : '相对终值'}
              testId="pid-metric-os"
            />
            <Readout
              label="调节时间 ts"
              value={metrics.isStep ? fmtNum(metrics.settlingTime, 3) : '—'}
              unit={metrics.isStep && Number.isFinite(metrics.settlingTime) ? 's' : ''}
              tone="accent"
              sub={frozenRef && Number.isFinite(frozenRef.metrics.settlingTime) ? `参考 ${fmtNum(frozenRef.metrics.settlingTime, 3)} s` : '±2% 误差带'}
              testId="pid-metric-ts"
            />
            <Readout
              label="稳态误差 ess"
              value={fmtNum(metrics.ess, 3)}
              unit={meta.yUnit}
              tone={Math.abs(metrics.ess) < 0.02 * Math.max(1, Math.abs(sim.lastR)) ? 'ok' : 'warn'}
              sub={`当前 y = ${fmtNum(sim.lastY, 4)}`}
              testId="pid-metric-ess"
            />
            <Readout label="IAE" value={fmtNum(metrics.iae, 4)} tone="ch1" sub="∫|e| dt" testId="pid-metric-iae" />
            <Readout label="ISE" value={fmtNum(metrics.ise, 4)} tone="ch3" sub="∫e² dt" testId="pid-metric-ise" />
            <Readout label="ITAE" value={fmtNum(metrics.itae, 4)} tone="ch4" sub="∫t|e| dt" testId="pid-metric-itae" />
            <Readout
              label="当前控制量 u"
              value={fmtNum(sim.lastOut.u, 4)}
              unit={meta.uUnit}
              tone={sat !== 0 ? 'danger' : 'accent'}
              sub={sat === 1 ? '已达上限 uMax' : sat === -1 ? '已达下限 uMin' : `扰动 d = ${fmtNum(sim.lastDist, 3)}`}
              testId="pid-metric-u"
            />
          </div>

          {/* 冻结参考状态提示条 */}
          {frozenRef && (
            <div className="pid-ref-bar" data-testid="pid-ref-banner">
              <span>
                对比模式已启用 · 参考曲线：<strong>{frozenRef.label}</strong>
              </span>
              <span>
                参考指标：tr={fmtNum(frozenRef.metrics.riseTime, 3)}s · σ={fmtNum(frozenRef.metrics.overshoot, 2)}% · ts=
                {fmtNum(frozenRef.metrics.settlingTime, 3)}s
              </span>
            </div>
          )}

          {/* 图表 ①：设定值 r、系统输出 y、误差 e */}
          <Panel
            title="闭环响应曲线"
            subtitle={`r(t) · ${meta.yName} · e(t)`}
            tag={running ? 'LIVE' : 'HOLD'}
            actions={
              <div className="row">
                <Toggle label="显示误差 e" checked={showError} onChange={setShowError} />
                <Segmented
                  size="sm"
                  value={String(windowSec)}
                  onChange={(v) => setWindowSec(Number(v))}
                  options={[
                    { value: '10', label: '10s' },
                    { value: '20', label: '20s' },
                    { value: '40', label: '40s' },
                    { value: '80', label: '80s' },
                  ]}
                />
              </div>
            }
          >
            <EChart option={responseOption} height={300} data-testid="pid-chart-response" />
          </Panel>

          {/* 图表 ②：控制量 u 与 P/I/D 分量 */}
          <Panel
            title="控制量与 P/I/D 分量分解"
            subtitle={`${meta.uName} ∈ [${pid.uMin}, ${pid.uMax}] ${meta.uUnit}`}
            actions={<Toggle label="显示 P/I/D 分量" checked={showComponents} onChange={setShowComponents} />}
          >
            <EChart option={controlOption} height={240} data-testid="pid-chart-control" />
          </Panel>

          {/* 设定值与外部扰动控制区 */}
          <div className="grid-2">
            <Panel title="设定值发生器" subtitle={sp.mode === 'step' ? '阶跃' : sp.mode === 'square' ? '方波' : '三角斜坡'}>
              <div className="pid-compact-seg">
                <span>信号模式</span>
                <Segmented<SetpointMode>
                  size="sm"
                  testId="pid-sp-mode"
                  value={sp.mode}
                  onChange={(mode) => setSp((prev) => ({ ...prev, mode }))}
                  options={[
                    { value: 'step', label: '阶跃' },
                    { value: 'square', label: '方波' },
                    { value: 'ramp', label: '斜坡' },
                  ]}
                />
              </div>

              {sp.mode === 'step' ? (
                <>
                  <Slider
                    label="目标设定值 r"
                    value={sp.value}
                    min={meta.rRange[0]}
                    max={meta.rRange[1]}
                    step={meta.rStep}
                    unit={meta.yUnit}
                    onChange={(value) => setSp((prev) => ({ ...prev, value }))}
                    testId="pid-sp-value"
                  />
                  <div className="pid-quick-sp">
                    <Button
                      onClick={() => {
                        const span = Math.max(meta.rStep * 2, Math.abs(sp.value) * 0.25);
                        const next = Math.min(meta.rRange[1], Number((sp.value + span).toPrecision(3)));
                        setSp((prev) => ({ ...prev, value: next }));
                      }}
                    >
                      +25% 阶跃
                    </Button>
                    <Button
                      onClick={() => {
                        const span = Math.max(meta.rStep * 2, Math.abs(sp.value) * 0.25);
                        const next = Math.max(meta.rRange[0], Number((sp.value - span).toPrecision(3)));
                        setSp((prev) => ({ ...prev, value: next }));
                      }}
                    >
                      −25% 阶跃
                    </Button>
                    <Button variant="ghost" onClick={() => setSp((prev) => ({ ...prev, value: meta.defaultSp.value }))}>
                      恢复默认
                    </Button>
                  </div>
                  <div className="pid-sp-status">
                    <span>
                      r = <strong>{fmtNum(sim.lastR, 4)}</strong> {meta.yUnit}
                    </span>
                    <span>
                      y = <strong>{fmtNum(sim.lastY, 4)}</strong> {meta.yUnit}
                    </span>
                    <span>
                      e = <strong>{fmtNum(sim.lastR - sim.lastY, 4)}</strong>
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="pid-dual-row">
                    <Slider
                      label="低电平"
                      value={sp.lo}
                      min={meta.rRange[0]}
                      max={meta.rRange[1]}
                      step={meta.rStep}
                      unit={meta.yUnit}
                      onChange={(lo) => setSp((prev) => ({ ...prev, lo }))}
                    />
                    <Slider
                      label="高电平"
                      value={sp.hi}
                      min={meta.rRange[0]}
                      max={meta.rRange[1]}
                      step={meta.rStep}
                      unit={meta.yUnit}
                      onChange={(hi) => setSp((prev) => ({ ...prev, hi }))}
                    />
                  </div>
                  <Slider
                    label="周期"
                    value={sp.period}
                    min={2}
                    max={100}
                    step={1}
                    unit="s"
                    onChange={(period) => setSp((prev) => ({ ...prev, period }))}
                  />
                </>
              )}
            </Panel>

            <Panel
              title="负载扰动与测量噪声"
              subtitle={`${meta.dName}${distStep !== 0 ? ` = ${distStep > 0 ? '+' : ''}${fmtNum(distStep, 3)} ${meta.dUnit}` : ''}`}
            >
              <div className="pid-dist-btns">
                <Button
                  icon="bolt"
                  onClick={() => {
                    setDistStep((d) => Number((d + distAmp).toPrecision(4)));
                    toast(`已施加正扰动 +${distAmp} ${meta.dUnit}`);
                  }}
                  data-testid="pid-dist-pos"
                >
                  正扰动 +d
                </Button>
                <Button
                  icon="bolt"
                  onClick={() => {
                    setDistStep((d) => Number((d - distAmp).toPrecision(4)));
                    toast(`已施加负扰动 −${distAmp} ${meta.dUnit}`);
                  }}
                  data-testid="pid-dist-neg"
                >
                  负扰动 −d
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setDistStep(0)}
                  disabled={distStep === 0}
                  data-testid="pid-dist-clear"
                >
                  清除阶跃
                </Button>
              </div>
              <Slider
                label="扰动幅值 d"
                value={distAmp}
                min={meta.dRange[0]}
                max={meta.dRange[1]}
                step={Number(((meta.dRange[1] - meta.dRange[0]) / 60).toPrecision(2))}
                unit={meta.dUnit}
                onChange={setDistAmp}
                testId="pid-dist-amp"
              />
              <div className="pid-compact-seg">
                <Toggle
                  label="施加周期扰动（正弦）"
                  checked={distPeriodic}
                  onChange={setDistPeriodic}
                  testId="pid-dist-periodic"
                />
                {distPeriodic && <Badge tone="warn">T={distPeriod}s</Badge>}
              </div>
              {distPeriodic && (
                <Slider label="周期扰动周期" value={distPeriod} min={2} max={40} step={1} unit="s" onChange={setDistPeriod} />
              )}
              <Slider
                label="测量噪声标准差 σn"
                value={noiseStd}
                min={0}
                max={meta.noiseMax}
                step={Number((meta.noiseMax / 50).toPrecision(2))}
                unit={meta.yUnit}
                onChange={setNoiseStd}
                testId="pid-noise"
              />
            </Panel>
          </div>
        </div>
      </div>
    </LabPage>
  );
}
