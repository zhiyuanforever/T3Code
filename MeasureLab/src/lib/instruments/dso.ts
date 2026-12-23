/**
 * 四通道数字存储示波器（DSO）采集引擎 —— 纯 TypeScript，无 DOM 依赖，可单元测试。
 *
 * 信号链：AWG 输出 → 输入噪声 → 耦合（DC / AC 一阶高通 10 Hz / GND）→ 带宽限制（一阶低通）
 *        → 反相 → 8 位 ADC 量化（满量程 10 div）→ 采集存储器（环形缓冲）
 *
 * 采样时钟：采样间隔 Ts = (s/div) / 100，即每格 100 点、整屏 1000 点。
 * 仿真时间随真实时间连续推进；每帧只生成“过去这段时间”的采样（最多 3 个记录长度，超出部分视为死区时间）。
 * 触发：带滞回的数字边沿触发，线性插值求亚采样触发时刻，保证波形显示无抖动。
 */
import { gaussian } from '../math/stats';

export type Coupling = 'DC' | 'AC' | 'GND';
export type TrigSlope = 'rise' | 'fall';
export type TrigMode = 'auto' | 'normal' | 'single';
/** 触发状态：已触发 / 自动 / 等待 / 停止 */
export type TrigStatus = 'trigd' | 'auto' | 'wait' | 'stop';
export type MathOp = 'add' | 'sub' | 'mul';

export interface DsoChannel {
  on: boolean;
  /** 垂直灵敏度 V/div */
  vdiv: number;
  /** 垂直位置（div，零电平相对屏幕中心的偏移） */
  pos: number;
  coupling: Coupling;
  invert: boolean;
  /** 带宽限制截止频率 Hz，0 = 全带宽 */
  bwLimit: number;
}

export interface DsoTrigger {
  /** 触发源通道 0..3 */
  source: number;
  slope: TrigSlope;
  /** 触发电平 V */
  level: number;
  mode: TrigMode;
  /** 滞回（噪声抑制）宽度，单位 div */
  hyst: number;
  /** 释抑时间 s */
  holdoff: number;
}

export interface DsoConfig {
  /** 时基 s/div */
  tdiv: number;
  /** 水平位置（延迟），单位 div：屏幕中心对应触发后 hpos·tdiv 时刻 */
  hpos: number;
  ch: DsoChannel[];
  trig: DsoTrigger;
}

export interface WaveRecord {
  /** 第 0 个采样点相对触发点的时间 s */
  t0: number;
  /** 采样间隔 s */
  dt: number;
  n: number;
  /** 各通道电压 V */
  data: Float64Array[];
  triggered: boolean;
  /** 滚动模式记录 */
  roll: boolean;
  /** 触发时刻（仿真绝对时间）s，未触发为 NaN */
  tTrig: number;
}

export interface StepResult {
  /** 本帧完成的完整记录（最多 3 条，最新在后） */
  records: WaveRecord[];
  /** 正在填充 / 滚动中的实时记录（慢时基） */
  live: WaveRecord | null;
  status: TrigStatus;
  stopped: boolean;
  roll: boolean;
}

/** 按块生成源信号：out[offset+i] = v_ch(t0 + i·dt) */
export type BlockSource = (ch: number, t0: number, dt: number, n: number, out: Float64Array, offset: number) => void;

export const DIV_X = 10;
export const DIV_Y = 8;
export const PTS_PER_DIV = 100;
export const RECORD_POINTS = DIV_X * PTS_PER_DIV;
/** AC 耦合高通截止频率 */
export const AC_CUTOFF_HZ = 10;
/** ADC：8 位，满量程 10 div（±5 div） */
export const ADC_BITS = 8;
export const ADC_SPAN_DIV = 10;
export const LSB_DIV = ADC_SPAN_DIV / 2 ** ADC_BITS;
/** 前端输入噪声有效值 V */
export const INPUT_NOISE_V = 1.5e-4;
/** 自动触发模式下，时基 ≥ 该值进入滚动显示 */
export const ROLL_MIN_TDIV = 0.1;
/** 最高采样率（1 µs/div 时）100 MSa/s */
export const sampleInterval = (tdiv: number) => tdiv / PTS_PER_DIV;

/** 一阶 RC 滤波器的离散系数（阶跃不变法）α = 1 − e^{−2π f_c T_s} */
export const rcAlpha = (fc: number, Ts: number) => 1 - Math.exp(-2 * Math.PI * fc * Ts);

/** ADC 量化：返回量化后的电压（超出 ±5 div 时削波） */
export function adcQuantize(v: number, vdiv: number, pos: number): number {
  let code = Math.round((v / vdiv + pos) / LSB_DIV);
  if (code > 127) code = 127;
  else if (code < -128) code = -128;
  return (code * LSB_DIV - pos) * vdiv;
}

/** ADC 可表示的电压范围 [lo, hi] */
export function adcRange(vdiv: number, pos: number): [number, number] {
  return [(-128 * LSB_DIV - pos) * vdiv, (127 * LSB_DIV - pos) * vdiv];
}

/** 屏幕坐标换算（单位 div，原点在屏幕中心） */
export const screenX = (t: number, tdiv: number, hpos: number) => t / tdiv - hpos;
export const screenY = (v: number, vdiv: number, pos: number) => v / vdiv + pos;

/** MATH 运算 */
export function mathCombine(op: MathOp, a: ArrayLike<number>, b: ArrayLike<number>): Float64Array {
  const n = Math.min(a.length, b.length);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = op === 'add' ? a[i] + b[i] : op === 'sub' ? a[i] - b[i] : a[i] * b[i];
  return out;
}

/** 单通道模拟前端状态 */
export interface FrontEndState {
  /** AC 耦合高通的内部低通状态（≈ 输入直流分量） */
  ac: number;
  /** 带宽限制低通状态 */
  bw: number;
  bwInit: boolean;
}

/** 前端处理：耦合、带宽限制、反相、ADC 量化 */
export function frontEnd(
  raw: ArrayLike<number>,
  n: number,
  out: Float64Array,
  outOffset: number,
  st: FrontEndState,
  ch: DsoChannel,
  Ts: number,
  rand: () => number = Math.random,
  noise = INPUT_NOISE_V,
): void {
  const aAC = rcAlpha(AC_CUTOFF_HZ, Ts);
  const aBW = ch.bwLimit > 0 ? rcAlpha(ch.bwLimit, Ts) : 1;
  for (let i = 0; i < n; i++) {
    const nz = noise > 0 ? noise * gaussian(rand) : 0;
    const v = raw[i] + nz;
    st.ac += aAC * (v - st.ac);
    let y = ch.coupling === 'GND' ? nz : ch.coupling === 'AC' ? v - st.ac : v;
    if (!st.bwInit) {
      st.bw = y;
      st.bwInit = true;
    } else st.bw += aBW * (y - st.bw);
    y = st.bw;
    if (ch.invert) y = -y;
    out[outOffset + i] = adcQuantize(y, ch.vdiv, ch.pos);
  }
}

export class DsoEngine {
  readonly nCh: number;
  private source: BlockSource;
  private meanOf: (ch: number) => number;
  private rand: () => number;
  private tdiv = NaN;
  private Ts = NaN;
  private cap = 8 * RECORD_POINTS;
  private buf: Float64Array[];
  private raw = new Float64Array(RECORD_POINTS);
  private bufStart = 0;
  private len = 0;
  private fe: FrontEndState[];
  private searchK = 0;
  private armed = false;
  private pending: number | null = null;
  private lastTrigT = -Infinity;
  private lastRecT = -Infinity;
  private stopped = false;
  /** 已生成的总采样数（统计用） */
  samplesGenerated = 0;

  constructor(nCh: number, source: BlockSource, meanOf: (ch: number) => number = () => 0, rand: () => number = Math.random) {
    this.nCh = nCh;
    this.source = source;
    this.meanOf = meanOf;
    this.rand = rand;
    this.buf = Array.from({ length: nCh }, () => new Float64Array(this.cap));
    this.fe = Array.from({ length: nCh }, () => ({ ac: 0, bw: 0, bwInit: false }));
  }

  get isStopped() {
    return this.stopped;
  }
  get sampleInterval() {
    return this.Ts;
  }

  /** 重新武装（RUN / SINGLE 时调用） */
  arm(tNow?: number) {
    this.stopped = false;
    this.pending = null;
    this.armed = false;
    if (tNow !== undefined) this.lastRecT = tNow;
  }

  /** 时基改变时重置采集存储器 */
  reset(cfg: DsoConfig, tNow: number) {
    this.tdiv = cfg.tdiv;
    this.Ts = sampleInterval(cfg.tdiv);
    const k = Math.floor(tNow / this.Ts);
    const hist = Math.min(2 * RECORD_POINTS, Math.floor(0.05 / this.Ts));
    this.bufStart = k + 1 - hist;
    this.len = 0;
    for (let c = 0; c < this.nCh; c++) this.fe[c] = { ac: this.meanOf(c), bw: 0, bwInit: false };
    this.searchK = this.bufStart + 1;
    this.armed = false;
    this.pending = null;
    this.lastRecT = tNow;
  }

  private bounds(e: number, cfg: DsoConfig) {
    const ks = e + (cfg.hpos - DIV_X / 2) * PTS_PER_DIV;
    const ke = e + (cfg.hpos + DIV_X / 2) * PTS_PER_DIV;
    const k0 = Math.ceil(ks - 1e-9);
    const k1 = Math.floor(ke + 1e-9);
    return { k0, k1, t0: (k0 - e) * this.Ts };
  }

  private extract(k0: number, k1: number, t0: number, triggered: boolean, roll: boolean, tTrig: number): WaveRecord {
    const a = k0 - this.bufStart;
    const b = k1 - this.bufStart + 1;
    return {
      t0,
      dt: this.Ts,
      n: b - a,
      data: this.buf.map((x) => x.slice(a, b)),
      triggered,
      roll,
      tTrig,
    };
  }

  private compact(need: number, cfg: DsoConfig) {
    if (this.len + need <= this.cap) return;
    let keepFrom = this.bufStart + this.len - (2 * RECORD_POINTS + 2);
    if (this.pending !== null) keepFrom = Math.min(keepFrom, this.bounds(this.pending, cfg).k0 - 1);
    const drop = Math.max(0, keepFrom - this.bufStart);
    if (drop <= 0) return;
    for (const b of this.buf) b.copyWithin(0, drop, this.len);
    this.bufStart += drop;
    this.len -= drop;
  }

  /** 生成全局采样序号 k0..k1（含）并经前端处理追加到缓冲区 */
  private generateRange(k0: number, k1: number, cfg: DsoConfig) {
    let k = k0;
    while (k <= k1) {
      const n = Math.min(RECORD_POINTS, k1 - k + 1);
      this.compact(n, cfg);
      for (let c = 0; c < this.nCh; c++) {
        this.source(c, k * this.Ts, this.Ts, n, this.raw, 0);
        frontEnd(this.raw, n, this.buf[c], this.len, this.fe[c], cfg.ch[c], this.Ts, this.rand);
      }
      this.len += n;
      this.samplesGenerated += n;
      k += n;
    }
  }

  /** 跳过死区时间：AC 耦合状态按指数规律解析推进，清空缓冲区 */
  private skipTo(newStart: number) {
    const nextK = this.bufStart + this.len;
    const dtSkip = Math.max(0, (newStart - nextK) * this.Ts);
    const decay = Math.exp(-2 * Math.PI * AC_CUTOFF_HZ * dtSkip);
    for (let c = 0; c < this.nCh; c++) {
      const m = this.meanOf(c);
      this.fe[c].ac = m + (this.fe[c].ac - m) * decay;
      this.fe[c].bwInit = false;
    }
    this.bufStart = newStart;
    this.len = 0;
    this.pending = null;
    this.armed = false;
    this.searchK = newStart + 1;
  }

  /** 带滞回的边沿触发搜索，返回插值后的触发位置（全局采样序号，可为小数） */
  private findTrigger(cfg: DsoConfig, lastK: number): number | null {
    const src = Math.min(this.nCh - 1, Math.max(0, cfg.trig.source));
    const b = this.buf[src];
    const L = cfg.trig.level;
    const H = Math.max(0, cfg.trig.hyst) * cfg.ch[src].vdiv;
    const rise = cfg.trig.slope === 'rise';
    let k = Math.max(this.searchK, this.bufStart + 1);
    for (; k <= lastK; k++) {
      const y = b[k - this.bufStart];
      if (rise) {
        if (y < L - H) this.armed = true;
        else if (this.armed && y >= L) {
          const yp = b[k - 1 - this.bufStart];
          this.armed = false;
          this.searchK = k + 1;
          return k - 1 + (y === yp ? 1 : (L - yp) / (y - yp));
        }
      } else {
        if (y > L + H) this.armed = true;
        else if (this.armed && y <= L) {
          const yp = b[k - 1 - this.bufStart];
          this.armed = false;
          this.searchK = k + 1;
          return k - 1 + (y === yp ? 1 : (yp - L) / (yp - y));
        }
      }
    }
    this.searchK = lastK + 1;
    return null;
  }

  private processTriggers(cfg: DsoConfig, records: WaveRecord[], tNow: number) {
    const lastK = this.bufStart + this.len - 1;
    for (;;) {
      if (this.stopped) return;
      if (this.pending !== null) {
        const e = this.pending;
        const { k0, k1, t0 } = this.bounds(e, cfg);
        if (k1 > lastK) return;
        this.pending = null;
        if (k0 < this.bufStart) continue;
        records.push(this.extract(k0, k1, t0, true, false, e * this.Ts));
        if (records.length > 3) records.shift();
        this.lastTrigT = e * this.Ts;
        this.lastRecT = tNow;
        this.searchK = Math.max(k1 + 1, Math.ceil(e + cfg.trig.holdoff / this.Ts));
        this.armed = false;
        if (cfg.trig.mode === 'single') {
          this.stopped = true;
          return;
        }
        continue;
      }
      const e = this.findTrigger(cfg, lastK);
      if (e === null) return;
      if (this.bounds(e, cfg).k0 < this.bufStart) continue; // 预触发数据不足，放弃该触发
      this.pending = e;
    }
  }

  /** 推进到仿真时刻 tNow（s），返回本帧采集结果 */
  step(tNow: number, cfg: DsoConfig): StepResult {
    if (cfg.tdiv !== this.tdiv) this.reset(cfg, tNow);
    const N = RECORD_POINTS;
    const Ts = this.Ts;
    const span = DIV_X * cfg.tdiv;
    const roll = cfg.trig.mode === 'auto' && cfg.tdiv >= ROLL_MIN_TDIV;
    const records: WaveRecord[] = [];
    if (this.stopped) return { records, live: null, status: 'stop', stopped: true, roll };
    const targetK = Math.floor(tNow / Ts);

    // 1. 先补齐挂起触发记录的后触发数据
    if (this.pending !== null && !roll) {
      const { k1 } = this.bounds(this.pending, cfg);
      const nextK = this.bufStart + this.len;
      const upto = Math.min(k1, targetK);
      if (upto >= nextK) this.generateRange(nextK, upto, cfg);
      this.processTriggers(cfg, records, tNow);
    }
    // 2. 落后过多：跳过死区
    let nextK = this.bufStart + this.len;
    const maxGen = 3 * N;
    if (targetK - nextK + 1 > maxGen) {
      this.skipTo(targetK - maxGen + 1);
      nextK = this.bufStart;
    }
    // 3. 分块生成，边生成边搜索触发
    while (nextK <= targetK && !this.stopped) {
      const end = Math.min(targetK, nextK + N - 1);
      this.generateRange(nextK, end, cfg);
      if (!roll) this.processTriggers(cfg, records, tNow);
      nextK = end + 1;
    }

    const lastK = this.bufStart + this.len - 1;
    let live: WaveRecord | null = null;
    let status: TrigStatus;
    if (this.stopped) status = 'stop';
    else if (roll) {
      const avail = Math.min(this.len, N + 1);
      if (avail >= 2) live = this.extract(lastK - avail + 1, lastK, (cfg.hpos + DIV_X / 2) * cfg.tdiv - (avail - 1) * Ts, false, true, NaN);
      status = 'auto';
    } else if (records.length) status = 'trigd';
    else if (this.pending !== null) {
      status = 'trigd';
      if (span >= 0.2) {
        const { k0, t0 } = this.bounds(this.pending, cfg);
        if (lastK > k0 && k0 >= this.bufStart) live = this.extract(k0, lastK, t0, true, false, this.pending * Ts);
      }
    } else {
      const timeout = Math.max(0.04, 1.5 * span);
      if (cfg.trig.mode === 'auto' && tNow - this.lastRecT > timeout && this.len >= N + 1) {
        records.push(this.extract(lastK - N, lastK, (cfg.hpos - DIV_X / 2) * cfg.tdiv, false, false, NaN));
        status = 'auto';
      } else if (tNow - this.lastTrigT < Math.max(0.15, 1.5 * span + cfg.trig.holdoff)) status = 'trigd';
      else status = cfg.trig.mode === 'auto' ? 'auto' : 'wait';
    }
    return { records, live, status, stopped: this.stopped, roll };
  }
}
