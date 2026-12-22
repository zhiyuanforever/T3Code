/**
 * 界面线程 <-> 模拟 Worker 的 RPC 约定（前端各模块共享）。
 * 渲染帧格式见 protocol.ts。
 *
 * 所有请求都通过 SimClient.request(type, payload) 发出，返回 Promise。
 */
import type { HistoryPayload, CreatureDetail, WorldStatus } from '../sim/payloads';
import type { GenomeJSON } from '../sim/genome';
import type { DisasterType } from '../sim/environment';
import type { SimParams, WorldConfig } from '../sim/config';

export interface FamilyGraph {
  nodes: { id: number; alive: boolean; speciesId: number; generation: number; name: string; hue: number; radius: number; children: number; parentA: number; parentB: number; cause?: string }[];
  edges: [number, number][];
}

export interface SpeciesInfo {
  id: number; name: string; parentId: number; hue: number; count: number; peak: number; bornTick: number; extinctTick: number | null;
  totalBirths: number; kills: number; depth: number; extinctionCause: string | null; artificial: boolean;
  traits: { size: number; speed: number; diet: number; aquatic: number; armor: number; jaw: number; brain: number; social: number };
  /** 现存个体的位置采样（用于物种分布图），最多 400 点 */
  positions?: [number, number][];
}

export interface ReportResult { markdown: string; html: string; title: string }

export type GodAction =
  | { action: 'dropFood'; x: number; y: number; radius: number; count: number }
  | { action: 'spawn'; x: number; y: number; count: number; genome?: GenomeJSON | null }
  | { action: 'clone'; id: number; count: number }
  | { action: 'kill'; id: number }
  | { action: 'editGenome'; id: number; traits: Record<number, number>; parts?: { k: number; pos: number; size: number }[] }
  | { action: 'disaster'; type: DisasterType; x: number; y: number; radius?: number }
  | { action: 'barrier'; x0: number; y0: number; x1: number; y1: number }
  | { action: 'resourceDensity'; factor: number }
  | { action: 'setParam'; key: keyof SimParams; value: number | boolean }
  | { action: 'import'; x: number; y: number; genomes: { genome: GenomeJSON; name?: string }[] };

/** 请求类型 -> [载荷, 返回值] */
export interface RpcMap {
  status: [void, WorldStatus];
  history: [{ events?: number } | void, HistoryPayload];
  creature: [{ id: number }, CreatureDetail | null];
  family: [{ id: number }, FamilyGraph];
  species: [{ withPositions?: boolean; includeExtinct?: boolean } | void, SpeciesInfo[]];
  report: [{ session?: number } | void, ReportResult];
  exportCSV: [void, string];
  exportJSON: [void, string];
  god: [GodAction, { ok: boolean; message: string; ids?: number[] }];
  rename: [{ id: number; name: string }, boolean];
  favorite: [{ id: number; favorite: boolean }, boolean];
  favorites: [void, { id: number; name: string; speciesName: string; alive: boolean }[]];
  genome: [{ id: number }, GenomeJSON | null];
  /** 在世界坐标处拾取最近的生物（半径内），返回 id 或 null */
  pick: [{ x: number; y: number; radius: number }, number | null];
  save: [void, string];
  load: [{ json: string }, WorldStatus];
  newWorld: [{ config: Partial<WorldConfig>; preset?: string }, WorldStatus];
}

export type RpcType = keyof RpcMap;

export interface SimClient {
  request<K extends RpcType>(type: K, payload?: RpcMap[K][0]): Promise<RpcMap[K][1]>;
  /** 当前选中的生物 */
  selectedId: number | null;
  select(id: number | null): void;
  /** 订阅：'select'（选中变化）、'status'（约每秒一次的 WorldStatus）、'tick'（每帧，参数为 tick） */
  on(ev: 'select' | 'status' | 'tick', cb: (data: any) => void): () => void;
  /** 让摄像机跟随 / 定位 */
  follow(id: number | null): void;
  focus(x: number, y: number, zoom?: number): void;
}
