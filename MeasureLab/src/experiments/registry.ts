import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface ExperimentMeta {
  id: string;
  title: string;
  /** 英文副标题，用于仪器风格标签 */
  code: string;
  group: string;
  icon: string;
  summary: string;
  tags: string[];
  Component: LazyExoticComponent<ComponentType>;
}

export const GROUPS = ['信号与测量', '数字信号处理', '自动控制', '物理与电路', '传感检测', '数据管理'] as const;

export const EXPERIMENTS: ExperimentMeta[] = [
  {
    id: 'oscilloscope',
    title: '虚拟示波器与信号发生器',
    code: 'DSO-4CH / AWG',
    group: '信号与测量',
    icon: 'scope',
    summary: '四通道数字存储示波器与多通道任意波形发生器，支持触发、光标、自动测量与 XY 模式。',
    tags: ['触发', '光标测量', 'XY 李萨如', '自动测量'],
    Component: lazy(() => import('./oscilloscope/OscilloscopePage')),
  },
  {
    id: 'spectrum',
    title: 'FFT 频谱分析',
    code: 'FFT ANALYZER',
    group: '数字信号处理',
    icon: 'spectrum',
    summary: '多分量信号的快速傅里叶变换，窗函数与频谱泄漏、THD/SNR 指标计算。',
    tags: ['窗函数', '频谱泄漏', 'THD', 'SNR'],
    Component: lazy(() => import('./spectrum/SpectrumPage')),
  },
  {
    id: 'filter',
    title: '数字滤波器设计',
    code: 'FIR / IIR DESIGN',
    group: '数字信号处理',
    icon: 'filter',
    summary: 'FIR 窗函数法与 IIR 巴特沃斯/切比雪夫滤波器设计，幅频相频响应与实时滤波效果。',
    tags: ['FIR', 'IIR', '零极点', '群延迟'],
    Component: lazy(() => import('./filter/FilterPage')),
  },
  {
    id: 'sampling',
    title: '采样定理与混叠',
    code: 'NYQUIST / ALIASING',
    group: '数字信号处理',
    icon: 'sampling',
    summary: '奈奎斯特采样定理、频率混叠、量化误差与 sinc 插值重建的交互演示。',
    tags: ['奈奎斯特', '混叠', '量化', '重建'],
    Component: lazy(() => import('./sampling/SamplingPage')),
  },
  {
    id: 'pid',
    title: 'PID 闭环控制仿真',
    code: 'PID LOOP SIM',
    group: '自动控制',
    icon: 'pid',
    summary: '可配置被控对象的 PID 实时闭环仿真，含扰动、噪声、积分抗饱和与性能指标。',
    tags: ['实时仿真', '抗饱和', '扰动', '整定'],
    Component: lazy(() => import('./pid/PidPage')),
  },
  {
    id: 'analysis',
    title: '控制系统频域与时域分析',
    code: 'BODE / ROOT LOCUS',
    group: '自动控制',
    icon: 'bode',
    summary: '传递函数的伯德图、根轨迹、奈奎斯特图与阶跃响应，自动计算稳定裕度。',
    tags: ['伯德图', '根轨迹', '奈奎斯特', '阶跃响应'],
    Component: lazy(() => import('./analysis/AnalysisPage')),
  },
  {
    id: 'pendulum',
    title: '三维倒立摆物理仿真',
    code: 'CART-POLE 3D',
    group: '物理与电路',
    icon: 'pendulum',
    summary: '基于拉格朗日方程的小车倒立摆非线性模型，Three.js 三维渲染，LQR / PID 稳定控制。',
    tags: ['Three.js', '非线性', 'LQR', '扰动'],
    Component: lazy(() => import('./pendulum/PendulumPage')),
  },
  {
    id: 'circuits',
    title: 'RC / RL / RLC 电路仿真',
    code: 'CIRCUIT LAB',
    group: '物理与电路',
    icon: 'circuit',
    summary: '一阶与二阶电路的暂态与稳态响应，阶跃/正弦/方波激励、频率响应与谐振分析。',
    tags: ['暂态', '谐振', '品质因数', '相量'],
    Component: lazy(() => import('./circuits/CircuitsPage')),
  },
  {
    id: 'sensors',
    title: '传感器特性与误差分析',
    code: 'SENSOR CAL',
    group: '传感检测',
    icon: 'sensor',
    summary: '热电偶、热电阻、热敏电阻、应变片等传感器特性曲线，标定、线性度与不确定度评定。',
    tags: ['标定', '非线性', '迟滞', '不确定度'],
    Component: lazy(() => import('./sensors/SensorsPage')),
  },
  {
    id: 'records',
    title: '实验数据与报告',
    code: 'DATA / REPORT',
    group: '数据管理',
    icon: 'records',
    summary: '管理已保存的实验记录，CSV 导出、JSON 备份导入、一键生成可打印的实验报告。',
    tags: ['CSV', '报告', '备份'],
    Component: lazy(() => import('./records/RecordsPage')),
  },
];

export const getExperiment = (id: string) => EXPERIMENTS.find((e) => e.id === id);
