import { Genome, PART, T, cloneGenome, geneticDistance, genomeFromJSON, genomeToJSON, GenomeJSON } from './genome';
import type { DeathCause } from './creature';

export interface Species {
  id: number;
  name: string;
  parentId: number;
  rep: Genome | null;
  bornTick: number;
  extinctTick: number | null;
  count: number;
  peak: number;
  peakTick: number;
  totalBirths: number;
  hue: number;
  depth: number;
  deaths: Partial<Record<DeathCause, number>>;
  recentDeaths: DeathCause[];
  extinctionCause: string | null;
  /** 性状均值（定期刷新）：体型、速度、食性、水生、甲壳、颚力、脑复杂度 */
  traits: { size: number; speed: number; diet: number; aquatic: number; armor: number; jaw: number; brain: number; social: number };
  kills: number;
  artificial: boolean;
  /** 子物种数 */
  children: number;
}

const COLOR_WORDS = ['赤', '橙', '金', '黄', '翠', '绿', '青', '碧', '蓝', '靛', '紫', '绯'];

export function speciesName(g: Genome, id: number): string {
  const t = g.t;
  const pc = [0, 0, 0, 0, 0, 0];
  for (const p of g.parts) pc[p.k]++;
  const color = t[T.LIGHT] < 0.18 ? '玄' : t[T.LIGHT] > 0.86 ? '白' : t[T.SAT] < 0.15 ? '灰' : COLOR_WORDS[Math.floor(t[T.HUE] * 12) % 12];
  const feats: string[] = [];
  if (t[T.SIZE] > 0.72) feats.push('巨');
  else if (t[T.SIZE] < 0.16) feats.push('微');
  if (t[T.ARMOR] > 0.6) feats.push('甲');
  if (pc[PART.SPIKE] >= 2) feats.push('棘');
  if (t[T.JAW] > 0.62) feats.push('颚');
  if (pc[PART.EYE] >= 3) feats.push('复眼');
  if (pc[PART.ANTENNA] >= 2) feats.push('须');
  if (pc[PART.TAIL] >= 2) feats.push('长尾');
  if (t[T.ALPHA] < 0.3) feats.push('幽');
  const feat = feats.slice(0, 2).join('');
  let suffix: string;
  if (t[T.AQUATIC] > 0.62) suffix = pc[PART.FIN] >= 2 ? '鳍鱼' : t[T.SEGMENTS] > 0.6 ? '游节虫' : '游虫';
  else if (t[T.AQUATIC] > 0.4) suffix = '螈';
  else if (pc[PART.LEG] >= 3) suffix = t[T.SIZE] > 0.55 ? '足兽' : '多足虫';
  else if (t[T.SEGMENTS] > 0.65) suffix = '节虫';
  else if (t[T.ELONG] > 0.7) suffix = '蠕虫';
  else suffix = t[T.SIZE] > 0.55 ? '兽' : '虫';
  return `${color}${feat}${suffix}·${id}`;
}

/**
 * 物种登记：基于遗传距离的在线聚类（参考 NEAT 物种划分）。
 */
export class SpeciesRegistry {
  map = new Map<number, Species>();
  nextId = 1;
  aliveCount = 0;
  /** 记录有物种诞生事件（世界读取后清空） */
  newSpecies: Species[] = [];
  extinctList: Species[] = [];

  create(rep: Genome, parentId: number, tick: number, artificial = false): Species {
    const id = this.nextId++;
    const parent = this.map.get(parentId);
    const s: Species = {
      id, name: speciesName(rep, id), parentId, rep: cloneGenome(rep), bornTick: tick, extinctTick: null,
      count: 0, peak: 0, peakTick: tick, totalBirths: 0, hue: rep.t[T.HUE], depth: parent ? parent.depth + 1 : 0,
      deaths: {}, recentDeaths: [], extinctionCause: null,
      traits: { size: 0, speed: 0, diet: rep.t[T.DIET], aquatic: rep.t[T.AQUATIC], armor: rep.t[T.ARMOR], jaw: rep.t[T.JAW], brain: 0, social: 0 },
      kills: 0, artificial, children: 0,
    };
    if (parent) parent.children++;
    this.map.set(id, s);
    this.aliveCount++;
    this.newSpecies.push(s);
    return s;
  }

  /** 为新生个体确定物种 */
  assign(g: Genome, parentSpecies: number, tick: number, threshold: number): Species {
    const ps = this.map.get(parentSpecies);
    if (ps && ps.rep && ps.extinctTick === null && geneticDistance(g, ps.rep) < threshold) return ps;
    // 与其他现存物种比较（按数量排序取前 60）
    let best: Species | null = null, bestD = threshold;
    const alive: Species[] = [];
    for (const s of this.map.values()) if (s.extinctTick === null && s.rep && s !== ps) alive.push(s);
    alive.sort((a, b) => b.count - a.count);
    for (let i = 0; i < alive.length && i < 60; i++) {
      const d = geneticDistance(g, alive[i].rep!);
      if (d < bestD) { bestD = d; best = alive[i]; }
    }
    if (best) return best;
    return this.create(g, ps ? ps.id : 0, tick);
  }

  onBirth(id: number, tick: number): void {
    const s = this.map.get(id);
    if (!s) return;
    if (s.extinctTick !== null) { s.extinctTick = null; s.extinctionCause = null; this.aliveCount++; }
    s.count++; s.totalBirths++;
    if (s.count > s.peak) { s.peak = s.count; s.peakTick = tick; }
  }

  onDeath(id: number, cause: DeathCause, tick: number): Species | null {
    const s = this.map.get(id);
    if (!s) return null;
    s.count--;
    s.deaths[cause] = (s.deaths[cause] ?? 0) + 1;
    s.recentDeaths.push(cause);
    if (s.recentDeaths.length > 40) s.recentDeaths.shift();
    if (s.count <= 0) {
      s.count = 0;
      s.extinctTick = tick;
      this.aliveCount--;
      this.extinctList.push(s);
      return s;
    }
    return null;
  }

  alive(): Species[] {
    const r: Species[] = [];
    for (const s of this.map.values()) if (s.extinctTick === null && s.count > 0) r.push(s);
    return r;
  }

  /** 剪除无足轻重的灭绝物种记录，控制内存（保留有子物种或峰值较高者） */
  prune(maxRecords: number): void {
    if (this.map.size <= maxRecords) return;
    const extinct = [...this.map.values()].filter((s) => s.extinctTick !== null && s.children === 0).sort((a, b) => a.peak - b.peak || a.extinctTick! - b.extinctTick!);
    let toRemove = this.map.size - maxRecords;
    for (const s of extinct) {
      if (toRemove <= 0) break;
      if (s.peak >= 20) continue;
      this.map.delete(s.id);
      const p = this.map.get(s.parentId);
      if (p) p.children--;
      toRemove--;
    }
    // 灭绝物种释放代表基因组（峰值小的）
    for (const s of this.map.values()) if (s.extinctTick !== null && s.peak < 10) s.rep = null;
  }

  toJSON(): unknown {
    return {
      nextId: this.nextId,
      list: [...this.map.values()].map((s) => ({ ...s, rep: s.rep ? genomeToJSON(s.rep) : null, recentDeaths: s.recentDeaths.slice(-20) })),
    };
  }
  static fromJSON(o: any): SpeciesRegistry {
    const r = new SpeciesRegistry();
    r.nextId = o.nextId;
    for (const s of o.list) {
      const sp: Species = { ...s, rep: s.rep ? genomeFromJSON(s.rep as GenomeJSON) : null };
      r.map.set(sp.id, sp);
      if (sp.extinctTick === null) r.aliveCount++;
    }
    return r;
  }
}
