/**
 * 长期历史数据：自动降采样，保证内存有上限。
 * - full：从世界诞生至今的全程序列，超过容量时相邻两点合并（分辨率减半）
 * - recent：最近一段时间的高分辨率环形缓冲
 */
export const SAMPLE_KEYS = [
  'tick', 'pop', 'species', 'plants', 'plantMatter', 'corpseMatter', 'nutrients', 'creatureMatter',
  'avgSize', 'avgSpeed', 'avgLifespan', 'avgAgeAtDeath', 'avgBrainHidden', 'avgBrainConns', 'efficiency',
  'herb', 'carn', 'omni', 'scav', 'births', 'deaths',
  'd_starvation', 'd_oldAge', 'd_predation', 'd_cold', 'd_heat', 'd_disease', 'd_fire', 'd_meteor', 'd_drowning', 'd_god',
  'temp', 'rain', 'diversity', 'maxGen', 'avgGen', 'avgMutation', 'avgAquatic', 'avgArmor', 'avgJaw', 'avgDiet',
  'avgView', 'avgSexuality', 'avgMemory', 'matterTotal', 'social', 'kills',
  'diet0', 'diet1', 'diet2', 'diet3', 'diet4', 'diet5', 'diet6', 'diet7', 'diet8', 'diet9',
  'size0', 'size1', 'size2', 'size3', 'size4', 'size5', 'size6', 'size7', 'size8', 'size9',
] as const;
export type SampleKey = typeof SAMPLE_KEYS[number];
export const SK: Record<SampleKey, number> = Object.fromEntries(SAMPLE_KEYS.map((k, i) => [k, i])) as Record<SampleKey, number>;
export const NK = SAMPLE_KEYS.length;

export class CompactSeries {
  cap: number;
  /** full: 行主序，每行 NK 个数 */
  full: Float64Array;
  fullLen = 0;
  /** 当前每个 full 点代表的原始样本数 */
  stride = 1;
  private acc: Float64Array;
  private accN = 0;
  recentCap: number;
  recent: Float64Array;
  recentLen = 0;
  recentHead = 0;

  constructor(cap = 2048, recentCap = 1200) {
    this.cap = cap;
    this.full = new Float64Array(cap * NK);
    this.acc = new Float64Array(NK);
    this.recentCap = recentCap;
    this.recent = new Float64Array(recentCap * NK);
  }

  push(row: Float64Array): void {
    // recent ring
    this.recent.set(row, this.recentHead * NK);
    this.recentHead = (this.recentHead + 1) % this.recentCap;
    if (this.recentLen < this.recentCap) this.recentLen++;
    // full (累积 stride 个样本取平均)
    for (let k = 0; k < NK; k++) this.acc[k] += row[k];
    this.accN++;
    if (this.accN >= this.stride) {
      if (this.fullLen >= this.cap) this.compact();
      const off = this.fullLen * NK;
      for (let k = 0; k < NK; k++) this.full[off + k] = this.acc[k] / this.accN;
      this.full[off + SK.tick] = row[SK.tick];
      this.fullLen++;
      this.acc.fill(0); this.accN = 0;
    }
  }

  private compact(): void {
    const half = Math.floor(this.fullLen / 2);
    for (let i = 0; i < half; i++) {
      const a = 2 * i * NK, b = (2 * i + 1) * NK, o = i * NK;
      for (let k = 0; k < NK; k++) this.full[o + k] = (this.full[a + k] + this.full[b + k]) * 0.5;
      this.full[o + SK.tick] = this.full[b + SK.tick];
    }
    this.fullLen = half;
    this.stride *= 2;
  }

  /** 获取全程序列的某些列 */
  column(key: SampleKey, which: 'full' | 'recent' = 'full'): number[] {
    const k = SK[key];
    const out: number[] = [];
    if (which === 'full') {
      for (let i = 0; i < this.fullLen; i++) out.push(this.full[i * NK + k]);
    } else {
      const start = this.recentLen < this.recentCap ? 0 : this.recentHead;
      for (let i = 0; i < this.recentLen; i++) out.push(this.recent[((start + i) % this.recentCap) * NK + k]);
    }
    return out;
  }

  last(): Float64Array | null {
    if (this.recentLen === 0) return null;
    const i = (this.recentHead - 1 + this.recentCap) % this.recentCap;
    return this.recent.subarray(i * NK, i * NK + NK);
  }
  first(): Float64Array | null { return this.fullLen > 0 ? this.full.subarray(0, NK) : null; }

  toJSON(): unknown {
    return {
      cap: this.cap, stride: this.stride, fullLen: this.fullLen,
      full: Array.from(this.full.subarray(0, this.fullLen * NK), (v) => Math.round(v * 1000) / 1000),
      recentCap: this.recentCap,
      recent: this.column('tick', 'recent').length ? (() => {
        const rows: number[] = [];
        const start = this.recentLen < this.recentCap ? 0 : this.recentHead;
        for (let i = 0; i < this.recentLen; i++) {
          const o = ((start + i) % this.recentCap) * NK;
          for (let k = 0; k < NK; k++) rows.push(Math.round(this.recent[o + k] * 1000) / 1000);
        }
        return rows;
      })() : [],
      keys: SAMPLE_KEYS,
    };
  }
  static fromJSON(o: any): CompactSeries {
    const s = new CompactSeries(o.cap, o.recentCap);
    const keys: string[] = o.keys ?? SAMPLE_KEYS;
    const map = keys.map((k) => (SK as any)[k] as number | undefined);
    const ok = o.keys ? keys.length : NK;
    const rowsFull = Math.floor(o.full.length / ok);
    for (let i = 0; i < rowsFull && i < s.cap; i++) for (let k = 0; k < ok; k++) { const t = map[k]; if (t !== undefined) s.full[i * NK + t] = o.full[i * ok + k]; }
    s.fullLen = Math.min(rowsFull, s.cap);
    s.stride = o.stride;
    const rowsRecent = Math.floor(o.recent.length / ok);
    for (let i = 0; i < rowsRecent && i < s.recentCap; i++) for (let k = 0; k < ok; k++) { const t = map[k]; if (t !== undefined) s.recent[i * NK + t] = o.recent[i * ok + k]; }
    s.recentLen = Math.min(rowsRecent, s.recentCap);
    s.recentHead = s.recentLen % s.recentCap;
    return s;
  }
}

/** 各物种数量的稀疏时间序列（同样自动降采样） */
export class SpeciesSeries {
  cap: number;
  ticks: number[] = [];
  rows: Record<number, number>[] = [];
  stride = 1;
  private pending = 0;
  constructor(cap = 600) { this.cap = cap; }
  push(tick: number, counts: Record<number, number>): void {
    this.pending++;
    if (this.pending < this.stride) return;
    this.pending = 0;
    if (this.rows.length >= this.cap) {
      const t2: number[] = [], r2: Record<number, number>[] = [];
      for (let i = 0; i + 1 < this.rows.length; i += 2) {
        const m: Record<number, number> = {};
        for (const k in this.rows[i]) m[k] = this.rows[i][k] / 2;
        for (const k in this.rows[i + 1]) m[k] = (m[k] ?? 0) + this.rows[i + 1][k] / 2;
        t2.push(this.ticks[i + 1]); r2.push(m);
      }
      this.ticks = t2; this.rows = r2; this.stride *= 2;
    }
    this.ticks.push(tick); this.rows.push(counts);
  }
  toJSON(): unknown { return { cap: this.cap, ticks: this.ticks, rows: this.rows, stride: this.stride }; }
  static fromJSON(o: any): SpeciesSeries {
    const s = new SpeciesSeries(o.cap); s.ticks = o.ticks; s.rows = o.rows; s.stride = o.stride; return s;
  }
}

export type EventType =
  | 'genesis' | 'speciation' | 'firstSpeciation' | 'firstPredation' | 'firstExtinction' | 'extinction'
  | 'popRecord' | 'newMorph' | 'crisis' | 'dominance' | 'massExtinction' | 'totalExtinction'
  | 'disaster' | 'intervention' | 'climate' | 'milestone' | 'recovery' | 'capReached' | 'system';

export interface WorldEvent {
  tick: number;
  type: EventType;
  title: string;
  text: string;
  importance: 1 | 2 | 3;
  x?: number; y?: number;
  speciesId?: number;
  realTime?: number;
}

export class EventLog {
  events: WorldEvent[] = [];
  cap: number;
  total = 0;
  constructor(cap = 4000) { this.cap = cap; }
  add(e: WorldEvent): void {
    this.events.push(e);
    this.total++;
    if (this.events.length > this.cap) {
      // 先丢弃最旧的次要事件
      let idx = this.events.findIndex((x) => x.importance === 1);
      if (idx < 0) idx = this.events.findIndex((x) => x.importance === 2);
      if (idx < 0) idx = 0;
      this.events.splice(idx, 1);
    }
  }
  since(tick: number): WorldEvent[] { return this.events.filter((e) => e.tick >= tick); }
}

export interface RecordHolder { value: number; id: number; speciesId: number; speciesName: string; tick: number; name: string }

/** 生物个体档案（家族关系） */
export interface CreatureRecord {
  id: number; parentA: number; parentB: number; speciesId: number; generation: number;
  birthTick: number; deathTick: number; cause: string; children: number[]; lineage: number;
  radius: number; hue: number; name: string; kills: number; age: number;
}
