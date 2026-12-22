/**
 * 实验记录存储（localStorage 持久化）。
 * 每条记录包含参数、测量结果与若干数据序列，可导出 CSV 并生成实验报告。
 */

export type ParamValue = string | number | boolean;

export interface DataSeries {
  /** 序列名称，如“通道1波形” */
  name: string;
  /** 列名（含单位），如 ["t (s)", "CH1 (V)"] */
  columns: string[];
  rows: number[][];
}

export interface ExperimentRecord {
  id: string;
  experimentId: string;
  experimentTitle: string;
  name: string;
  createdAt: number;
  params: Record<string, ParamValue>;
  metrics: Record<string, ParamValue>;
  series: DataSeries[];
  notes?: string;
}

export interface RecordSnapshot {
  params: Record<string, ParamValue>;
  metrics: Record<string, ParamValue>;
  series: DataSeries[];
}

const KEY = 'measurelab.records.v1';
/** 单个序列最多保留的行数，防止 localStorage 溢出 */
export const MAX_ROWS = 4000;

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: ExperimentRecord[] | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadRecords(): ExperimentRecord[] {
  if (cache) return cache;
  const s = storage();
  try {
    const raw = s?.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as ExperimentRecord[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function persist(list: ExperimentRecord[]) {
  cache = list;
  const s = storage();
  try {
    s?.setItem(KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('实验记录保存失败（可能超出存储空间）', e);
    throw new Error('存储空间不足，请删除部分旧记录后重试');
  }
  listeners.forEach((l) => l());
}

/** 对过长序列做等间隔抽取 */
export function decimateSeries(s: DataSeries, max = MAX_ROWS): DataSeries {
  if (s.rows.length <= max) return s;
  const step = s.rows.length / max;
  const rows: number[][] = [];
  for (let i = 0; i < max; i++) rows.push(s.rows[Math.floor(i * step)]);
  return { ...s, rows };
}

const round = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(8)) : v);

export function saveRecord(input: {
  experimentId: string;
  experimentTitle: string;
  name?: string;
  snapshot: RecordSnapshot;
  notes?: string;
}): ExperimentRecord {
  const now = Date.now();
  const list = loadRecords();
  const count = list.filter((r) => r.experimentId === input.experimentId).length + 1;
  const rec: ExperimentRecord = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    experimentId: input.experimentId,
    experimentTitle: input.experimentTitle,
    name: input.name?.trim() || `${input.experimentTitle} #${count}`,
    createdAt: now,
    params: input.snapshot.params,
    metrics: input.snapshot.metrics,
    series: input.snapshot.series.map((s) => {
      const d = decimateSeries(s);
      return { ...d, rows: d.rows.map((r) => r.map(round)) };
    }),
    notes: input.notes,
  };
  persist([rec, ...list]);
  return rec;
}

export function updateRecord(id: string, patch: Partial<Pick<ExperimentRecord, 'name' | 'notes'>>) {
  persist(loadRecords().map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export function deleteRecord(id: string) {
  persist(loadRecords().filter((r) => r.id !== id));
}

export function clearRecords() {
  persist([]);
}

export function importRecords(list: ExperimentRecord[]) {
  const existing = loadRecords();
  const ids = new Set(existing.map((r) => r.id));
  persist([...list.filter((r) => r && r.id && !ids.has(r.id)), ...existing]);
}

export function subscribeRecords(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 测试用：重置内存缓存 */
export function __resetRecordCache() {
  cache = null;
}
