/**
 * 仪器刻度工具：1-2-5 步进序列（示波器时基 s/div、灵敏度 V/div）。
 */

/** 生成 [min, max] 区间内的 1-2-5 序列（含端点） */
export function seq125(min: number, max: number): number[] {
  const out: number[] = [];
  const e0 = Math.floor(Math.log10(min)) - 1;
  const e1 = Math.ceil(Math.log10(max)) + 1;
  for (let e = e0; e <= e1; e++) {
    for (const m of [1, 2, 5]) {
      const v = Number((m * 10 ** e).toPrecision(3));
      if (v >= min * (1 - 1e-9) && v <= max * (1 + 1e-9)) out.push(v);
    }
  }
  return out;
}

/** 水平时基：1 µs/div … 1 s/div */
export const TIMEBASES = seq125(1e-6, 1);
/** 垂直灵敏度：1 mV/div … 10 V/div */
export const VOLTS_PER_DIV = seq125(1e-3, 10);

/** 在对数意义下最接近 v 的序列下标 */
export function nearestIndex(list: readonly number[], v: number): number {
  if (!(v > 0)) return 0;
  let best = 0;
  let err = Infinity;
  const lv = Math.log(v);
  for (let i = 0; i < list.length; i++) {
    const d = Math.abs(Math.log(list[i]) - lv);
    if (d < err) {
      err = d;
      best = i;
    }
  }
  return best;
}

/** 序列中不小于 v 的最小值（超出范围则返回最大值） */
export function snapUp(list: readonly number[], v: number): number {
  for (const x of list) if (x >= v * (1 - 1e-9)) return x;
  return list[list.length - 1];
}

/** 在序列中按步进移动（dir = ±1），返回新值 */
export function stepValue(list: readonly number[], v: number, dir: number): number {
  const i = nearestIndex(list, v);
  return list[Math.min(list.length - 1, Math.max(0, i + dir))];
}
