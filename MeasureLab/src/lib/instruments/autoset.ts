/**
 * AUTOSET 自动设置：分析各通道信号的频率与幅度，自动选择时基、垂直灵敏度、垂直位置与触发电平。
 *
 * 算法：
 *  1. 以 1 µs/div、10 µs/div … 1 s/div 逐个十倍程采集 1000 点探测记录；
 *     第一个包含 ≥ 2 个完整周期的记录用于测频（先快后慢，优先锁定最高的主频成分 / 载波）。
 *  2. 全部探测记录的最大 / 最小值给出信号范围（可覆盖 AM 包络等慢变化）。
 *  3. 时基：使屏幕显示约 2.5 个周期，取最接近 0.25/f 的 1-2-5 档位。
 *  4. 灵敏度：单通道信号占约 6 div，多通道按通道数分屏；位置使信号中心位于各自分区中心。
 *  5. 触发：边沿上升，触发源为第一个有信号的通道，电平取信号中值。
 */
import { measure } from './measure';
import { TIMEBASES, VOLTS_PER_DIV, nearestIndex, snapUp } from './scale';
import { PTS_PER_DIV, RECORD_POINTS, DIV_X } from './dso';

export type SampleFn = (t0: number, dt: number, n: number, out: Float64Array) => void;

export interface SignalInfo {
  freq: number;
  vmin: number;
  vmax: number;
  vpp: number;
  vmid: number;
  /** 是否检测到信号（非零） */
  active: boolean;
}

/** 有信号判定阈值 V */
export const ACTIVE_THRESHOLD = 0.01;

export function analyzeSignal(sample: SampleFn, tStart: number): SignalInfo {
  const n = RECORD_POINTS;
  const y = new Float64Array(n);
  let vmin = Infinity;
  let vmax = -Infinity;
  let freq = NaN;
  for (let tdiv = 1e-6; tdiv <= 1.0001; tdiv *= 10) {
    const dt = tdiv / PTS_PER_DIV;
    sample(tStart, dt, n, y);
    for (let i = 0; i < n; i++) {
      if (y[i] < vmin) vmin = y[i];
      if (y[i] > vmax) vmax = y[i];
    }
    if (Number.isNaN(freq)) {
      const m = measure(y, dt);
      const edges = Math.max(m.risingEdges, m.fallingEdges);
      if (edges >= 3 && m.vamp > ACTIVE_THRESHOLD && Number.isFinite(m.freq)) freq = m.freq;
    }
  }
  const vpp = vmax - vmin;
  const vmid = (vmax + vmin) / 2;
  return { freq, vmin, vmax, vpp, vmid, active: vpp > ACTIVE_THRESHOLD || Math.abs(vmid) > ACTIVE_THRESHOLD };
}

/** 根据信号频率选择时基（约 2.5 个周期） */
export function chooseTimebase(freq: number): number {
  if (!(freq > 0)) return 1e-3;
  return TIMEBASES[nearestIndex(TIMEBASES, 2.5 / (DIV_X * freq))];
}

/** 每个通道在屏幕上的中心位置（div）与可用高度（div） */
export function channelLayout(k: number): { centers: number[]; height: number } {
  switch (k) {
    case 0:
    case 1:
      return { centers: [0], height: 6 };
    case 2:
      return { centers: [2, -2], height: 3.2 };
    case 3:
      return { centers: [2.7, 0, -2.7], height: 2.2 };
    default:
      return { centers: [3, 1, -1, -3], height: 1.6 };
  }
}

/** 位置旋钮范围 ±div */
export const POS_LIMIT = 10;

/** 为单通道选择 V/div 与位置 */
export function chooseVertical(info: SignalInfo, center: number, height: number): { vdiv: number; pos: number } {
  let vdiv = info.vpp > ACTIVE_THRESHOLD ? snapUp(VOLTS_PER_DIV, info.vpp / height) : snapUp(VOLTS_PER_DIV, Math.abs(info.vmid) / 2 || 1);
  let i = VOLTS_PER_DIV.indexOf(vdiv);
  let pos = center - info.vmid / vdiv;
  while (Math.abs(pos) > POS_LIMIT && i < VOLTS_PER_DIV.length - 1) {
    vdiv = VOLTS_PER_DIV[++i];
    pos = center - info.vmid / vdiv;
  }
  pos = Math.max(-POS_LIMIT, Math.min(POS_LIMIT, Math.round(pos * 25) / 25));
  return { vdiv, pos };
}

export interface AutosetChannelResult {
  on: boolean;
  vdiv: number;
  pos: number;
  info: SignalInfo;
}

export interface AutosetResult {
  tdiv: number;
  channels: AutosetChannelResult[];
  trigSource: number;
  trigLevel: number;
  freq: number;
}

/**
 * @param samplers 每个通道的采样函数（已包含耦合、反相等前端效果）
 * @param current  当前的通道开关与触发源（用于优先保留）
 */
export function autoset(samplers: SampleFn[], tStart: number, currentSource = 0): AutosetResult {
  const infos = samplers.map((s) => analyzeSignal(s, tStart));
  const active = infos.map((i) => i.active);
  const activeIdx = infos.map((_, i) => i).filter((i) => active[i]);
  const { centers, height } = channelLayout(activeIdx.length);
  const channels: AutosetChannelResult[] = infos.map((info, i) => {
    const slot = activeIdx.indexOf(i);
    if (slot < 0) return { on: false, vdiv: 1, pos: 0, info };
    const { vdiv, pos } = chooseVertical(info, centers[slot], height);
    return { on: true, vdiv, pos, info };
  });
  // 触发源：优先当前触发源（若有周期信号），否则第一个有周期信号的通道
  const periodic = activeIdx.filter((i) => Number.isFinite(infos[i].freq));
  let src = currentSource;
  if (!periodic.includes(src)) src = periodic[0] ?? activeIdx[0] ?? 0;
  const freq = infos[src].freq;
  return {
    tdiv: chooseTimebase(freq),
    channels,
    trigSource: src,
    trigLevel: Number.isFinite(infos[src].vmid) ? infos[src].vmid : 0,
    freq,
  };
}
