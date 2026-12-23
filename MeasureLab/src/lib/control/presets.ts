/**
 * 典型控制系统传递函数预设库
 */
import type { LoopSystem } from './tf';

export interface SystemPreset {
  id: string;
  name: string;
  shortDesc: string;
  formulaTex: string;
  sys: LoopSystem;
  /** 建议增益滑块范围 [kMin, kMax] */
  kRange: [number, number];
  /** 建议 Padé 近似阶次 */
  padeOrder?: number;
}

export const SYSTEM_PRESETS: SystemPreset[] = [
  {
    id: 'second_order',
    name: '二阶振荡系统（I 型）',
    shortDesc: 'ζ=0.5, ωn=2 时超调 16.3%，经典二阶基准',
    formulaTex: 'L(s) = \\frac{K}{s(s + 2)}',
    sys: { num: [1], den: [1, 2, 0], K: 4, tau: 0 },
    kRange: [0.1, 40],
  },
  {
    id: 'third_order',
    name: '三阶积分系统',
    shortDesc: '临界增益 Kc=6，临界频率 ω=√2 rad/s',
    formulaTex: 'L(s) = \\frac{K}{s(s + 1)(s + 2)}',
    sys: { num: [1], den: [1, 3, 2, 0], K: 2, tau: 0 },
    kRange: [0.1, 15],
  },
  {
    id: 'first_order',
    name: '一阶惯性系统',
    shortDesc: 'ω=1 rad/s 处 −3.01 dB / −45°，无超调',
    formulaTex: 'L(s) = \\frac{K}{s + 1}',
    sys: { num: [1], den: [1, 1], K: 1, tau: 0 },
    kRange: [0.1, 20],
  },
  {
    id: 'with_zero',
    name: '带左半平面零点（超前）',
    shortDesc: '零点提升相位裕度，向左拉动根轨迹',
    formulaTex: 'L(s) = \\frac{K(s + 2)}{s(s + 1)(s + 4)}',
    sys: { num: [1, 2], den: [1, 5, 4, 0], K: 4, tau: 0 },
    kRange: [0.1, 30],
  },
  {
    id: 'non_min_phase',
    name: '非最小相位系统',
    shortDesc: '右半平面零点 z=+2 引起反向阶跃响应与额外相位滞后',
    formulaTex: 'L(s) = \\frac{K(1 - 0.5s)}{(s + 1)(0.5s + 1)}',
    sys: { num: [-0.5, 1], den: [0.5, 1.5, 1], K: 1.2, tau: 0 },
    kRange: [0.1, 8],
  },
  {
    id: 'time_delay',
    name: '纯滞后系统（Padé 近似）',
    shortDesc: '纯滞后 τ=0.5 s 产生线性相位滞后，限制最大允许增益',
    formulaTex: 'L(s) = \\frac{K}{s + 1} e^{-0.5s}',
    sys: { num: [1], den: [1, 1], K: 1.5, tau: 0.5 },
    kRange: [0.1, 8],
    padeOrder: 3,
  },
];
