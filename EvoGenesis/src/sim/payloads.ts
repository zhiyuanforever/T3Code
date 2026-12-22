/**
 * 模拟线程 -> 界面线程 的数据载荷定义与构建函数（纯数据，可结构化克隆）。
 * 渲染帧数据见 src/shared/protocol.ts（由渲染模块定义）；这里是统计/分析数据。
 */
import type { World } from './world';
import { SAMPLE_KEYS, SampleKey } from './history';
import { T, T_COUNT, TRAIT_INFO, PART_NAMES, INPUT_NAMES, OUTPUT_NAMES, ACT_NAMES, genomeToJSON } from './genome';
import { DEATH_CAUSE_NAMES, DeathCause } from './creature';
import { dietClass, DIET_CLASS_NAMES } from './phenotype';
import { BIOME_NAMES } from './terrain';
import { SEASON_NAMES, DISASTER_NAMES } from './environment';

export interface HistoryPayload {
  keys: readonly SampleKey[];
  /** 全程（降采样）序列：columns[key] = number[] */
  full: Record<string, number[]>;
  /** 最近高分辨率序列 */
  recent: Record<string, number[]>;
  stride: number;
  /** 各物种数量序列 */
  speciesSeries: { ticks: number[]; series: { id: number; name: string; hue: number; data: number[] }[] };
  deathsByCause: { key: string; name: string; value: number }[];
  /** 当前所有性状的直方图（10 档） */
  traitHist: { key: string; name: string; bins: number[] }[];
  dietClasses: { name: string; value: number }[];
  /** 物种演化树（含灭绝物种） */
  tree: { id: number; parentId: number; name: string; hue: number; born: number; extinct: number | null; peak: number; count: number; depth: number; diet: number; size: number }[];
  /** 捕食关系网络（物种 -> 物种 计数） */
  predation: { from: number; to: number; fromName: string; toName: string; count: number }[];
  dietPredation: number[];
  events: { tick: number; type: string; title: string; text: string; importance: number; x?: number; y?: number; speciesId?: number }[];
  records: World['records'];
  tick: number;
  sampleInterval: number;
  dayLength: number;
  yearDays: number;
}

const pick = (keys: readonly string[], f: (k: string) => number[]) => Object.fromEntries(keys.map((k) => [k, f(k)]));

export function buildHistoryPayload(w: World, opts: { events?: number } = {}): HistoryPayload {
  const keys = SAMPLE_KEYS;
  const full = pick(keys, (k) => w.series.column(k as SampleKey, 'full'));
  const recent = pick(keys, (k) => w.series.column(k as SampleKey, 'recent'));
  // 物种序列：取出现过的前 14 个物种
  const ss = w.speciesSeries;
  const totals = new Map<number, number>();
  for (const r of ss.rows) for (const k in r) totals.set(Number(k), (totals.get(Number(k)) ?? 0) + r[k]);
  const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([id]) => id);
  const series = top.map((id) => {
    const s = w.species.map.get(id);
    return { id, name: s?.name ?? `物种${id}`, hue: s?.hue ?? 0, data: ss.rows.map((r) => r[id] ?? 0) };
  });
  const deathsByCause = Object.entries(w.deathsByCause).map(([k, v]) => ({ key: k, name: DEATH_CAUSE_NAMES[k as DeathCause] ?? k, value: v }));
  const traitHist = TRAIT_INFO.map((ti, i) => {
    const bins = new Array(10).fill(0);
    for (const c of w.creatures) bins[Math.min(9, Math.floor(c.genome.t[i] * 10))]++;
    return { key: ti.key, name: ti.name, bins };
  });
  const dc = [0, 0, 0, 0];
  for (const c of w.creatures) dc[dietClass(c.genome.t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten)]++;
  const tree = [...w.species.map.values()].map((s) => ({
    id: s.id, parentId: s.parentId, name: s.name, hue: s.hue, born: s.bornTick, extinct: s.extinctTick, peak: s.peak, count: s.count, depth: s.depth,
    diet: s.traits.diet, size: s.traits.size,
  }));
  const predation = [...w.predation.entries()].sort((a, b) => b[1] - a[1]).slice(0, 120).map(([k, v]) => {
    const [a, b] = k.split('>').map(Number);
    return { from: a, to: b, fromName: w.species.map.get(a)?.name ?? `物种${a}`, toName: w.species.map.get(b)?.name ?? `物种${b}`, count: v };
  });
  const evs = w.events.events;
  return {
    keys, full, recent, stride: w.series.stride,
    speciesSeries: { ticks: ss.ticks, series },
    deathsByCause, traitHist,
    dietClasses: DIET_CLASS_NAMES.map((name, i) => ({ name, value: dc[i] })),
    tree, predation, dietPredation: w.dietPredation.slice(),
    events: evs.slice(-(opts.events ?? 400)),
    records: w.records, tick: w.tick, sampleInterval: w.params.sampleInterval, dayLength: w.params.dayLength, yearDays: w.params.yearDays,
  };
}

/** 选中生物的详细信息 */
export interface CreatureDetail {
  id: number; name: string; favorite: boolean; alive: boolean; artificial: boolean;
  speciesId: number; speciesName: string; generation: number; parentA: number; parentB: number; lineage: number;
  age: number; lifespan: number; maturity: number; energy: number; maxEnergy: number; health: number; maxHealth: number;
  x: number; y: number; heading: number; speed: number; maxSpeed: number; inWater: boolean;
  children: number; kills: number; distance: number; plantEaten: number; meatEaten: number; corpseEaten: number;
  dietClass: string; infected: boolean; temp: number;
  phenotype: Record<string, number>;
  traits: { key: string; name: string; desc: string; value: number }[];
  parts: { kind: number; name: string; pos: number; size: number }[];
  genome: ReturnType<typeof genomeToJSON>;
  brain: {
    nodes: { id: number; type: number; act: string; bias: number; value: number; label: string }[];
    conns: { from: number; to: number; w: number; en: boolean; rec: boolean }[];
    hidden: number; enabled: number; recurrent: number;
  };
  outputs: number[];
}

export function buildCreatureDetail(w: World, id: number): CreatureDetail | null {
  const c = w.byId.get(id);
  if (!c) return null;
  const p = c.ph;
  const g = c.genome;
  const idx = new Map<number, number>();
  for (let i = 0; i < c.brain.ids.length; i++) idx.set(c.brain.ids[i], i);
  // 标记循环连接
  const recSet = new Set<string>();
  const b = c.brain;
  for (let oi = 0; oi < b.order.length; oi++) {
    const u = b.order[oi];
    for (let k = b.cStart[oi]; k < b.cStart[oi + 1]; k++) if (b.cRec[k]) recSet.add(b.ids[b.cSrc[k]] + '>' + b.ids[u]);
  }
  const s = w.species.map.get(c.speciesId);
  return {
    id: c.id, name: c.name, favorite: c.favorite, alive: c.alive, artificial: c.artificial,
    speciesId: c.speciesId, speciesName: s?.name ?? '', generation: c.generation, parentA: c.parentA, parentB: c.parentB, lineage: c.lineage,
    age: c.age, lifespan: p.lifespan, maturity: p.maturity, energy: c.energy, maxEnergy: p.maxEnergy, health: c.health, maxHealth: p.maxHealth,
    x: c.x, y: c.y, heading: c.heading, speed: c.speed * 30, maxSpeed: c.maxSpeed() * 30, inWater: c.inWater,
    children: c.children, kills: c.kills, distance: c.distance, plantEaten: c.plantEaten, meatEaten: c.meatEaten, corpseEaten: c.corpseEaten,
    dietClass: DIET_CLASS_NAMES[dietClass(g.t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten)], infected: c.infected > 0,
    temp: w.env.temperatureAt(c.x, c.y, w.globalTemp),
    phenotype: {
      半径: p.radius, 质量: p.mass, 结构物质: p.structure, 陆地推力: p.landForce, 水中推力: p.waterForce, 转向: p.turnRate,
      视距: p.viewRange, 视角: p.viewHalfAngle * 2 * 180 / Math.PI, 听觉范围: p.hearRange, 攻击: p.attack, 防御: p.defense, 反伤: p.thorns,
      植物消化率: p.plantEff, 肉类消化率: p.meatEff, 每口食量: p.biteSize, 最适温度: p.tempOpt, 耐受宽度: p.tempTol,
      繁殖阈值: p.reproThresh, 亲代投入: p.reproInvest, 窝卵数: p.clutch, 记忆单元: p.memorySlots, 代谢率: p.metabolism,
      基础代谢: p.baseCost * 30, 感知成本: p.senseCost * 30, 可见度: p.visibility,
    },
    traits: TRAIT_INFO.map((ti, i) => ({ key: ti.key, name: ti.name, desc: ti.desc, value: g.t[i] })).slice(0, T_COUNT),
    parts: g.parts.map((pt) => ({ kind: pt.k, name: PART_NAMES[pt.k], pos: pt.pos, size: pt.size })),
    genome: genomeToJSON(g),
    brain: {
      nodes: g.nodes.map((n) => {
        const i = idx.get(n.id);
        return {
          id: n.id, type: n.type, act: ACT_NAMES[n.act] ?? '?', bias: n.bias, value: i !== undefined ? b.val[i] : 0,
          label: n.type === 0 ? INPUT_NAMES[n.id] : n.type === 1 ? OUTPUT_NAMES[n.id - INPUT_NAMES.length] : `H${n.id}`,
        };
      }),
      conns: g.conns.map((cc) => ({ from: cc.from, to: cc.to, w: cc.w, en: cc.en, rec: recSet.has(cc.from + '>' + cc.to) })),
      hidden: b.hidden, enabled: b.enabledConns, recurrent: b.recurrentConns,
    },
    outputs: Array.from(c.outputs),
  };
}

/** 顶部状态栏 / 环境面板所需的轻量状态 */
export interface WorldStatus {
  tick: number; day: number; year: number; season: string; dayFrac: number; light: number;
  pop: number; species: number; plants: number; corpses: number; totalBirths: number; totalDeaths: number;
  maxGen: number; avgGen: number; temp: number; rain: number; climateDrift: number;
  disasters: { id: number; type: string; name: string; x: number; y: number; r: number; remaining: number }[];
  params: World['params'];
  cfg: World['cfg'];
  matterDrift: number;
  stepMs: number;
  extinct: boolean;
}

export function buildStatus(w: World): WorldStatus {
  const day = Math.floor(w.tick / w.params.dayLength);
  let maxGen = 0, gen = 0;
  for (const c of w.creatures) { gen += c.generation; if (c.generation > maxGen) maxGen = c.generation; }
  return {
    tick: w.tick, day, year: Math.floor(day / w.params.yearDays), season: SEASON_NAMES[w.env.season], dayFrac: w.env.dayFrac, light: w.env.light,
    pop: w.creatures.length, species: w.species.aliveCount, plants: w.plants.n, corpses: w.corpses.n,
    totalBirths: w.totalBirths, totalDeaths: w.totalDeaths, maxGen, avgGen: w.creatures.length ? gen / w.creatures.length : 0,
    temp: w.globalTemp, rain: w.env.rainIndex, climateDrift: w.env.climateDrift,
    disasters: w.env.disasters.map((d) => ({ id: d.id, type: d.type, name: DISASTER_NAMES[d.type], x: d.x, y: d.y, r: d.r, remaining: d.duration - (w.tick - d.start) })),
    params: { ...w.params }, cfg: w.cfg,
    matterDrift: 0, stepMs: w.perf.stepMs, extinct: w.creatures.length === 0,
  };
}

export { BIOME_NAMES, DIET_CLASS_NAMES, INPUT_NAMES, OUTPUT_NAMES, TRAIT_INFO, PART_NAMES };
