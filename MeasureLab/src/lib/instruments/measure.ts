/**
 * 示波器自动测量（基于采集数据的纯函数实现）。
 *
 * 参照 IEEE 181 脉冲参数定义：
 *  - 顶值/底值（Top/Base）：若波形存在平顶（方波、脉冲），取上/下半部分样本均值；否则取最大/最小值；
 *  - 幅度 A = Top − Base，参考电平 10% / 50% / 90%；
 *  - 周期：相邻同向 50% 电平穿越的时间间隔（线性插值求亚采样精度，带 ±10% 滞回防噪声）；
 *  - 平均值 / 有效值：在整数个周期内计算（不足一个周期时取全部记录）；
 *  - 上升时间：10% → 90% 电平所需时间。
 */

export interface Measurements {
  vmax: number;
  vmin: number;
  vpp: number;
  /** 平均值（整周期） */
  vavg: number;
  /** 有效值（整周期） */
  vrms: number;
  top: number;
  base: number;
  /** 幅度 Top − Base */
  vamp: number;
  freq: number;
  period: number;
  /** 正占空比 0..1 */
  duty: number;
  /** 上升时间 10%→90%，s */
  rise: number;
  /** 下降时间 90%→10%，s */
  fall: number;
  /** 上升/下降沿太陡（小于 2 个采样间隔），结果受采样率限制 */
  riseLimited: boolean;
  fallLimited: boolean;
  /** 用于平均值 / 有效值计算的完整周期数 */
  cycles: number;
  /** 检测到的上升 / 下降沿个数 */
  risingEdges: number;
  fallingEdges: number;
}

/** 判断是否平顶：上半部分样本标准差相对峰峰值很小 */
const FLAT_RATIO = 0.08;

/** 计算顶值与底值 */
export function topBase(y: ArrayLike<number>, vmin: number, vmax: number): { top: number; base: number } {
  const n = y.length;
  const vpp = vmax - vmin;
  if (!(vpp > 0)) return { top: vmax, base: vmin };
  const mid = (vmax + vmin) / 2;
  let su = 0;
  let su2 = 0;
  let nu = 0;
  let sl = 0;
  let sl2 = 0;
  let nl = 0;
  for (let i = 0; i < n; i++) {
    const v = y[i];
    if (v > mid) {
      su += v;
      su2 += v * v;
      nu++;
    } else {
      sl += v;
      sl2 += v * v;
      nl++;
    }
  }
  let top = vmax;
  let base = vmin;
  if (nu > 2) {
    const m = su / nu;
    const sd = Math.sqrt(Math.max(0, su2 / nu - m * m));
    if (sd / vpp < FLAT_RATIO) top = m;
  }
  if (nl > 2) {
    const m = sl / nl;
    const sd = Math.sqrt(Math.max(0, sl2 / nl - m * m));
    if (sd / vpp < FLAT_RATIO) base = m;
  }
  return { top, base };
}

/**
 * 以 level 为阈值、±hyst 为滞回带寻找穿越点，返回插值后的（分数）样本序号。
 * 上升沿：信号先低于 level−hyst，之后首次越过 level+hyst；穿越点取其前最后一次跨越 level 的位置。
 */
export function findCrossings(y: ArrayLike<number>, level: number, hyst: number): { rising: number[]; falling: number[] } {
  const rising: number[] = [];
  const falling: number[] = [];
  let state = y.length > 0 ? (y[0] > level + hyst ? 1 : y[0] < level - hyst ? -1 : 0) : 0; // -1 低, +1 高, 0 未知
  let lastUp = -1; // 最近一次向上跨越 level 的样本对左端
  let lastDown = -1;
  for (let i = 1; i < y.length; i++) {
    const a = y[i - 1];
    const b = y[i];
    if (a < level && b >= level) lastUp = i - 1;
    if (a >= level && b < level) lastDown = i - 1;
    if (b > level + hyst) {
      if (state === -1 && lastUp >= 0) {
        const j = lastUp;
        rising.push(j + (level - y[j]) / (y[j + 1] - y[j]));
      }
      state = 1;
    } else if (b < level - hyst) {
      if (state === 1 && lastDown >= 0) {
        const j = lastDown;
        falling.push(j + (y[j] - level) / (y[j] - y[j + 1]));
      }
      state = -1;
    }
  }
  return { rising, falling };
}

/** 从 from 向左搜索向上穿越 level 的位置（插值），stop 为搜索下界 */
function searchBackUp(y: ArrayLike<number>, from: number, level: number, stop: number): number {
  for (let j = Math.min(from, y.length - 2); j >= stop; j--) {
    if (y[j] <= level && y[j + 1] > level) return j + (level - y[j]) / (y[j + 1] - y[j]);
  }
  return NaN;
}
function searchFwdUp(y: ArrayLike<number>, from: number, level: number, stop: number): number {
  for (let j = Math.max(0, from); j < Math.min(stop, y.length - 1); j++) {
    if (y[j] < level && y[j + 1] >= level) return j + (level - y[j]) / (y[j + 1] - y[j]);
  }
  return NaN;
}
function searchBackDown(y: ArrayLike<number>, from: number, level: number, stop: number): number {
  for (let j = Math.min(from, y.length - 2); j >= stop; j--) {
    if (y[j] >= level && y[j + 1] < level) return j + (y[j] - level) / (y[j] - y[j + 1]);
  }
  return NaN;
}
function searchFwdDown(y: ArrayLike<number>, from: number, level: number, stop: number): number {
  for (let j = Math.max(0, from); j < Math.min(stop, y.length - 1); j++) {
    if (y[j] > level && y[j + 1] <= level) return j + (y[j] - level) / (y[j] - y[j + 1]);
  }
  return NaN;
}

const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);

/** 对采样序列 y（采样间隔 dt 秒）进行全部自动测量 */
export function measure(y: ArrayLike<number>, dt: number): Measurements {
  const n = y.length;
  let vmax = -Infinity;
  let vmin = Infinity;
  for (let i = 0; i < n; i++) {
    const v = y[i];
    if (v > vmax) vmax = v;
    if (v < vmin) vmin = v;
  }
  const empty: Measurements = {
    vmax: NaN, vmin: NaN, vpp: NaN, vavg: NaN, vrms: NaN, top: NaN, base: NaN, vamp: NaN,
    freq: NaN, period: NaN, duty: NaN, rise: NaN, fall: NaN, riseLimited: false, fallLimited: false,
    cycles: 0, risingEdges: 0, fallingEdges: 0,
  };
  if (n < 2) return empty;
  const vpp = vmax - vmin;
  const { top, base } = topBase(y, vmin, vmax);
  const vamp = top - base;

  let rising: number[] = [];
  let falling: number[] = [];
  if (vamp > 1e-12) {
    const mid = base + 0.5 * vamp;
    ({ rising, falling } = findCrossings(y, mid, 0.1 * vamp));
  }

  // 周期：优先使用边沿数更多的一组
  let period = NaN;
  const useR = rising.length >= falling.length;
  const edges = useR ? rising : falling;
  if (edges.length >= 2) period = ((edges[edges.length - 1] - edges[0]) / (edges.length - 1)) * dt;

  // 整周期平均值、有效值
  let i0 = 0;
  let i1 = n;
  let cycles = 0;
  if (edges.length >= 2) {
    i0 = Math.round(edges[0]);
    i1 = Math.round(edges[edges.length - 1]);
    cycles = edges.length - 1;
  }
  let s = 0;
  let s2 = 0;
  for (let i = i0; i < i1; i++) {
    s += y[i];
    s2 += y[i] * y[i];
  }
  const cnt = Math.max(1, i1 - i0);
  const vavg = s / cnt;
  const vrms = Math.sqrt(s2 / cnt);

  // 占空比：上升沿到其后第一个下降沿的平均宽度 / 周期
  let duty = NaN;
  if (Number.isFinite(period)) {
    const widths: number[] = [];
    let fi = 0;
    for (const r of rising) {
      while (fi < falling.length && falling[fi] <= r) fi++;
      if (fi < falling.length) widths.push(falling[fi] - r);
    }
    if (widths.length) duty = Math.min(1, Math.max(0, (avg(widths) * dt) / period));
  }

  // 上升 / 下降时间
  const lo = base + 0.1 * vamp;
  const hi = base + 0.9 * vamp;
  const rises: number[] = [];
  const falls: number[] = [];
  if (vamp > 1e-12) {
    const all = [...rising.map((v) => ({ v, r: true })), ...falling.map((v) => ({ v, r: false }))].sort((a, b) => a.v - b.v);
    for (let k = 0; k < all.length; k++) {
      const e = all[k];
      const prev = k > 0 ? Math.floor(all[k - 1].v) : 0;
      const next = k < all.length - 1 ? Math.ceil(all[k + 1].v) : n - 1;
      const c = Math.floor(e.v);
      if (e.r) {
        const a = searchBackUp(y, c, lo, prev);
        const b = searchFwdUp(y, c, hi, next);
        if (Number.isFinite(a) && Number.isFinite(b) && b >= a) rises.push(b - a);
      } else {
        const a = searchBackDown(y, c, hi, prev);
        const b = searchFwdDown(y, c, lo, next);
        if (Number.isFinite(a) && Number.isFinite(b) && b >= a) falls.push(b - a);
      }
    }
  }
  const riseS = avg(rises);
  const fallS = avg(falls);

  return {
    vmax,
    vmin,
    vpp,
    vavg,
    vrms,
    top,
    base,
    vamp,
    freq: Number.isFinite(period) && period > 0 ? 1 / period : NaN,
    period,
    duty,
    rise: riseS * dt,
    fall: fallS * dt,
    riseLimited: Number.isFinite(riseS) && riseS < 2,
    fallLimited: Number.isFinite(fallS) && fallS < 2,
    cycles,
    risingEdges: rising.length,
    fallingEdges: falling.length,
  };
}
