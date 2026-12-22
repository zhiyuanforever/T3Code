import { RNG } from './rng';

/* ───────────── 性状基因（全部归一化到 [0,1]，表型映射见 phenotype.ts） ───────────── */
export const T = {
  SIZE: 0, ELONG: 1, SEGMENTS: 2, ROUND: 3, HUE: 4, SAT: 5, LIGHT: 6, ALPHA: 7,
  PATTERN: 8, PATTERN_SCALE: 9, HUE2: 10, ARMOR: 11, JAW: 12, DIET: 13, AQUATIC: 14,
  TEMP_OPT: 15, TEMP_TOL: 16, LIFESPAN: 17, MATURITY: 18, REPRO_THRESH: 19, REPRO_INVEST: 20,
  CLUTCH: 21, SEXUALITY: 22, MUTATION: 23, METABOLISM: 24, DIGEST: 25, VIEW_RANGE: 26,
  VIEW_ANGLE: 27, MEMORY: 28, OSC_FREQ: 29, MATE_SELECT: 30, SIGNAL_HUE: 31,
} as const;
export const T_COUNT = 32;

export interface TraitInfo { key: string; name: string; desc: string; w: number }
export const TRAIT_INFO: TraitInfo[] = [
  { key: 'SIZE', name: '体型', desc: '身体半径；越大能量上限越高，代谢也越高', w: 1.4 },
  { key: 'ELONG', name: '体长比', desc: '身体细长程度，影响阻力与转向', w: 0.8 },
  { key: 'SEGMENTS', name: '分节', desc: '身体节数（1~6），增加柔性与质量', w: 0.8 },
  { key: 'ROUND', name: '圆润度', desc: '身体轮廓形状', w: 0.5 },
  { key: 'HUE', name: '主色相', desc: '体色色相（可被他者看见）', w: 0.7 },
  { key: 'SAT', name: '饱和度', desc: '体色饱和度', w: 0.4 },
  { key: 'LIGHT', name: '亮度', desc: '体色亮度', w: 0.4 },
  { key: 'ALPHA', name: '不透明度', desc: '身体透明程度（越透明越不易被看见，但更脆弱）', w: 0.6 },
  { key: 'PATTERN', name: '花纹类型', desc: '条纹/斑点/环带/无', w: 0.4 },
  { key: 'PATTERN_SCALE', name: '花纹尺度', desc: '花纹密度', w: 0.3 },
  { key: 'HUE2', name: '花纹色相', desc: '花纹颜色', w: 0.3 },
  { key: 'ARMOR', name: '甲壳', desc: '防御力；增加质量、降低速度', w: 1.2 },
  { key: 'JAW', name: '颚力', desc: '攻击力；需要维持成本', w: 1.2 },
  { key: 'DIET', name: '食性', desc: '0=植物消化 → 1=肉类消化（两者互相权衡）', w: 1.6 },
  { key: 'AQUATIC', name: '水生适应', desc: '0=陆生 → 1=水生，介质不匹配时付出代价', w: 1.4 },
  { key: 'TEMP_OPT', name: '最适温度', desc: '偏好温度（-10℃~40℃）', w: 1.0 },
  { key: 'TEMP_TOL', name: '温度耐受', desc: '耐受宽度，越宽代谢越高', w: 0.8 },
  { key: 'LIFESPAN', name: '寿命', desc: '最大寿命；越长维护成本越高', w: 1.0 },
  { key: 'MATURITY', name: '成熟期', desc: '性成熟所需的寿命比例', w: 0.8 },
  { key: 'REPRO_THRESH', name: '繁殖能量阈值', desc: '繁殖所需最低能量比例', w: 0.8 },
  { key: 'REPRO_INVEST', name: '亲代投入', desc: '繁殖时投入给后代的能量比例', w: 0.8 },
  { key: 'CLUTCH', name: '窝卵数', desc: '一次繁殖的后代数量（1~4）', w: 0.8 },
  { key: 'SEXUALITY', name: '有性倾向', desc: '0=只无性繁殖，1=只有性繁殖', w: 1.0 },
  { key: 'MUTATION', name: '突变率', desc: '可遗传的突变概率与幅度', w: 0.6 },
  { key: 'METABOLISM', name: '代谢率', desc: '更高的代谢带来更大的力量与恢复，也消耗更多能量', w: 1.0 },
  { key: 'DIGEST', name: '消化效率', desc: '提升能量吸收率，但进食速度变慢', w: 0.8 },
  { key: 'VIEW_RANGE', name: '视野范围', desc: '视觉距离；成本随范围增加', w: 1.0 },
  { key: 'VIEW_ANGLE', name: '视野角度', desc: '视觉角度；受眼睛数量限制', w: 0.8 },
  { key: 'MEMORY', name: '记忆容量', desc: '记忆单元数量（0~3）', w: 0.8 },
  { key: 'OSC_FREQ', name: '内在节律', desc: '内部振荡器频率', w: 0.4 },
  { key: 'MATE_SELECT', name: '择偶挑剔度', desc: '可接受配偶的最大遗传距离', w: 0.6 },
  { key: 'SIGNAL_HUE', name: '信号色', desc: '发出交流信号时的发光颜色', w: 0.3 },
];

/* ───────────── 身体部件基因（可复制、缺失） ───────────── */
export const PART = { EYE: 0, ANTENNA: 1, FIN: 2, LEG: 3, SPIKE: 4, TAIL: 5 } as const;
export const PART_NAMES = ['眼睛', '触角', '鳍', '足', '尖刺', '尾巴'];
export const PART_COUNT = 6;
export const MAX_PARTS = 14;
export interface BodyPart { k: number; pos: number; size: number }

/* ───────────── 神经网络基因（NEAT 风格） ───────────── */
export const INPUT_NAMES = [
  '偏置', '能量', '生命', '年龄',
  '植物方向', '植物距离', '尸体方向', '尸体距离',
  '生物方向', '生物距离', '生物体型', '生物色差', '生物朝向', '生物信号',
  '周围密度', '障碍距离', '前方水域', '身处水中',
  '温度', '温度压力', '光照', '受伤信号', '自身速度', '听到信号',
  '振荡器', '记忆1', '记忆2', '记忆3',
];
export const OUTPUT_NAMES = ['前进/后退', '转向', '加速', '停止', '进食', '攻击', '繁殖', '交流信号', '写记忆1', '写记忆2', '写记忆3'];
export const NI = INPUT_NAMES.length; // 28
export const NO = OUTPUT_NAMES.length; // 11
export const IN = {
  BIAS: 0, ENERGY: 1, HEALTH: 2, AGE: 3, PLANT_ANG: 4, PLANT_DIST: 5, MEAT_ANG: 6, MEAT_DIST: 7,
  CRE_ANG: 8, CRE_DIST: 9, CRE_SIZE: 10, CRE_COLOR: 11, CRE_HEAD: 12, CRE_SIGNAL: 13,
  CROWD: 14, OBSTACLE: 15, WATER_AHEAD: 16, IN_WATER: 17, TEMP: 18, TEMP_STRESS: 19,
  LIGHT: 20, DAMAGE: 21, SPEED: 22, HEARD: 23, OSC: 24, MEM1: 25, MEM2: 26, MEM3: 27,
} as const;
export const OUT = { THRUST: 0, TURN: 1, BOOST: 2, BRAKE: 3, EAT: 4, ATTACK: 5, REPRO: 6, SIGNAL: 7, MEM1: 8, MEM2: 9, MEM3: 10 } as const;

export const ACT_NAMES = ['tanh', 'sigmoid', 'relu', 'sin', 'gauss', 'linear', 'step', 'abs'];
export const ACT_COUNT = 8;

export interface NodeGene { id: number; type: 0 | 1 | 2; act: number; bias: number }
export interface ConnGene { inn: number; from: number; to: number; w: number; en: boolean }

export interface Genome {
  t: Float32Array;
  parts: BodyPart[];
  nodes: NodeGene[];
  conns: ConnGene[];
}

/** NEAT 创新号登记表（每个世界一份，随存档保存） */
export class InnovationRegistry {
  nextInn = 1;
  nextNode = NI + NO;
  conn = new Map<string, number>();
  split = new Map<number, number>();

  connInn(from: number, to: number): number {
    const k = from + '>' + to;
    let v = this.conn.get(k);
    if (v === undefined) { v = this.nextInn++; this.conn.set(k, v); }
    return v;
  }
  splitNode(inn: number): number {
    let v = this.split.get(inn);
    if (v === undefined) { v = this.nextNode++; this.split.set(inn, v); }
    return v;
  }
  freshNode(): number { return this.nextNode++; }

  toJSON(): unknown {
    return { nextInn: this.nextInn, nextNode: this.nextNode, conn: [...this.conn.entries()], split: [...this.split.entries()] };
  }
  static fromJSON(o: any): InnovationRegistry {
    const r = new InnovationRegistry();
    r.nextInn = o.nextInn; r.nextNode = o.nextNode;
    r.conn = new Map(o.conn); r.split = new Map(o.split);
    return r;
  }
  /** 防止长期运行时登记表无限增长：只保留现存基因组中用到的条目 */
  prune(alive: Iterable<Genome>): void {
    const usedInn = new Set<number>();
    for (const g of alive) for (const c of g.conns) usedInn.add(c.inn);
    for (const [k, v] of this.conn) if (!usedInn.has(v)) this.conn.delete(k);
    for (const [k] of this.split) if (!usedInn.has(k)) this.split.delete(k);
  }
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function cloneGenome(g: Genome): Genome {
  return {
    t: new Float32Array(g.t),
    parts: g.parts.map((p) => ({ k: p.k, pos: p.pos, size: p.size })),
    nodes: g.nodes.map((n) => ({ id: n.id, type: n.type, act: n.act, bias: n.bias })),
    conns: g.conns.map((c) => ({ inn: c.inn, from: c.from, to: c.to, w: c.w, en: c.en })),
  };
}

function baseNodes(rng: RNG): NodeGene[] {
  const nodes: NodeGene[] = [];
  for (let i = 0; i < NI; i++) nodes.push({ id: i, type: 0, act: 5, bias: 0 });
  for (let o = 0; o < NO; o++) nodes.push({ id: NI + o, type: 1, act: 0, bias: rng.gauss() * 0.5 });
  return nodes;
}

/** 随机原始基因组（初始祖先）。不预设任何"好"的行为，只给出稀疏的随机连接。 */
export function randomGenome(rng: RNG, reg: InnovationRegistry): Genome {
  const t = new Float32Array(T_COUNT);
  for (let i = 0; i < T_COUNT; i++) t[i] = rng.next();
  // 原始生命的少数几个性状限定在“简单生命”的范围内（体型偏小、复杂器官少），
  // 这是对“生命起源”的设定，而非对生存策略的预设。
  t[T.SIZE] = rng.range(0.15, 0.5);
  t[T.ARMOR] = rng.range(0, 0.3);
  t[T.JAW] = rng.range(0, 0.4);
  t[T.MUTATION] = rng.range(0.25, 0.55);
  t[T.MEMORY] = rng.range(0, 0.3);
  t[T.LIFESPAN] = rng.range(0.3, 0.7);
  const parts: BodyPart[] = [];
  const np = 2 + rng.int(4);
  for (let i = 0; i < np; i++) parts.push(randomPart(rng));
  const nodes = baseNodes(rng);
  const conns: ConnGene[] = [];
  const nconn = 18 + rng.int(18);
  for (let i = 0; i < nconn; i++) {
    const from = rng.int(NI), to = NI + rng.int(NO);
    if (conns.some((c) => c.from === from && c.to === to)) continue;
    conns.push({ inn: reg.connInn(from, to), from, to, w: rng.gauss() * 1.2, en: true });
  }
  return { t, parts, nodes, conns };
}

function randomPart(rng: RNG): BodyPart {
  return { k: rng.int(PART_COUNT), pos: rng.next(), size: rng.range(0.2, 0.8) };
}

/** 判断添加 from->to 是否会产生已存在的连接 */
function hasConn(g: Genome, from: number, to: number): boolean {
  for (const c of g.conns) if (c.from === from && c.to === to) return true;
  return false;
}

export interface MutationLog { traits: number; parts: number; struct: number }

/**
 * 突变（原地修改）。概率由个体的突变率基因与全局倍数共同决定。
 * 包含：点突变、大幅突变、部件复制/缺失/新生、神经连接与节点增删、节点复制、激活函数变化。
 */
export function mutate(g: Genome, rng: RNG, reg: InnovationRegistry, globalMul: number): MutationLog {
  const log: MutationLog = { traits: 0, parts: 0, struct: 0 };
  const m = g.t[T.MUTATION];
  const rate = Math.min(0.5, (0.01 + 0.07 * m) * globalMul);
  const sigma = 0.03 + 0.1 * m;
  if (rate <= 0) return log;
  // 性状
  for (let i = 0; i < T_COUNT; i++) {
    if (rng.next() < rate) {
      if (rng.next() < 0.08) g.t[i] = rng.next();
      else g.t[i] = clamp01(g.t[i] + rng.gauss() * sigma);
      log.traits++;
    }
  }
  // 部件：复制 / 缺失 / 新生 / 微调
  if (g.parts.length > 0 && g.parts.length < MAX_PARTS && rng.next() < rate * 1.5) {
    const p = g.parts[rng.int(g.parts.length)];
    g.parts.push({ k: p.k, pos: clamp01(p.pos + rng.gauss() * 0.1), size: clamp01(p.size + rng.gauss() * 0.1) });
    log.parts++;
  }
  if (g.parts.length > 0 && rng.next() < rate * 1.5) { g.parts.splice(rng.int(g.parts.length), 1); log.parts++; }
  if (g.parts.length < MAX_PARTS && rng.next() < rate * 0.6) { g.parts.push(randomPart(rng)); log.parts++; }
  for (const p of g.parts) {
    if (rng.next() < rate) { p.size = clamp01(p.size + rng.gauss() * sigma); log.parts++; }
    if (rng.next() < rate) { p.pos = clamp01(p.pos + rng.gauss() * sigma); }
  }
  // 神经网络权重 / 偏置
  for (const c of g.conns) {
    if (rng.next() < rate * 3) {
      if (rng.next() < 0.1) c.w = rng.gauss() * 1.5;
      else c.w += rng.gauss() * sigma * 4;
      if (c.w > 6) c.w = 6; else if (c.w < -6) c.w = -6;
    }
    if (rng.next() < rate * 0.25) { c.en = !c.en; log.struct++; }
  }
  for (const n of g.nodes) {
    if (n.type !== 0 && rng.next() < rate * 2) { n.bias += rng.gauss() * sigma * 3; n.bias = Math.max(-4, Math.min(4, n.bias)); }
    if (n.type === 2 && rng.next() < rate * 0.4) { n.act = rng.int(ACT_COUNT); log.struct++; }
  }
  // 添加连接（允许循环连接）
  if (rng.next() < rate * 2.5) {
    for (let tries = 0; tries < 8; tries++) {
      const src = g.nodes[rng.int(g.nodes.length)];
      const dst = g.nodes[rng.int(g.nodes.length)];
      if (dst.type === 0) continue;
      if (hasConn(g, src.id, dst.id)) continue;
      g.conns.push({ inn: reg.connInn(src.id, dst.id), from: src.id, to: dst.id, w: rng.gauss(), en: true });
      log.struct++;
      break;
    }
  }
  // 添加节点（拆分连接）
  if (g.conns.length > 0 && rng.next() < rate * 0.8) {
    const c = g.conns[rng.int(g.conns.length)];
    if (c.en) {
      const nid = reg.splitNode(c.inn);
      if (!g.nodes.some((n) => n.id === nid)) {
        c.en = false;
        g.nodes.push({ id: nid, type: 2, act: rng.int(ACT_COUNT), bias: 0 });
        g.conns.push({ inn: reg.connInn(c.from, nid), from: c.from, to: nid, w: 1, en: true });
        g.conns.push({ inn: reg.connInn(nid, c.to), from: nid, to: c.to, w: c.w, en: true });
        log.struct++;
      }
    }
  }
  // 节点复制（基因复制）：复制一个隐藏节点及其连接，输出权重减半
  if (rng.next() < rate * 0.15) {
    const hidden = g.nodes.filter((n) => n.type === 2);
    if (hidden.length > 0 && hidden.length < 40) {
      const h = hidden[rng.int(hidden.length)];
      const nid = reg.freshNode();
      g.nodes.push({ id: nid, type: 2, act: h.act, bias: h.bias });
      const ins = g.conns.filter((c) => c.to === h.id);
      const outs = g.conns.filter((c) => c.from === h.id);
      for (const c of ins) g.conns.push({ inn: reg.connInn(c.from, nid), from: c.from, to: nid, w: c.w, en: c.en });
      for (const c of outs) {
        c.w *= 0.5;
        g.conns.push({ inn: reg.connInn(nid, c.to), from: nid, to: c.to, w: c.w, en: c.en });
      }
      log.struct++;
    }
  }
  // 连接缺失（基因缺失）
  if (g.conns.length > 1 && rng.next() < rate * 0.5) { g.conns.splice(rng.int(g.conns.length), 1); log.struct++; }
  // 隐藏节点缺失
  if (rng.next() < rate * 0.1) {
    const hidden = g.nodes.filter((n) => n.type === 2);
    if (hidden.length > 0) {
      const h = hidden[rng.int(hidden.length)];
      g.nodes = g.nodes.filter((n) => n !== h);
      g.conns = g.conns.filter((c) => c.from !== h.id && c.to !== h.id);
      log.struct++;
    }
  }
  return log;
}

/** 有性繁殖的基因交叉（按创新号对齐） */
export function crossover(a: Genome, b: Genome, rng: RNG): Genome {
  const t = new Float32Array(T_COUNT);
  for (let i = 0; i < T_COUNT; i++) {
    const r = rng.next();
    t[i] = r < 0.45 ? a.t[i] : r < 0.9 ? b.t[i] : (a.t[i] + b.t[i]) * 0.5;
  }
  const parts: BodyPart[] = [];
  const pl = Math.max(a.parts.length, b.parts.length);
  for (let i = 0; i < pl; i++) {
    const pa = a.parts[i], pb = b.parts[i];
    const src = pa && pb ? (rng.next() < 0.5 ? pa : pb) : (pa ?? pb);
    if (!(pa && pb) && rng.next() < 0.5) continue;
    if (src && parts.length < MAX_PARTS) parts.push({ k: src.k, pos: src.pos, size: src.size });
  }
  const bMap = new Map<number, ConnGene>();
  for (const c of b.conns) bMap.set(c.inn, c);
  const conns: ConnGene[] = [];
  const seen = new Set<number>();
  for (const ca of a.conns) {
    const cb = bMap.get(ca.inn);
    const src = cb && rng.next() < 0.5 ? cb : ca;
    let en = src.en;
    if (cb && (!ca.en || !cb.en)) en = rng.next() < 0.25;
    conns.push({ inn: src.inn, from: src.from, to: src.to, w: src.w, en });
    seen.add(ca.inn);
  }
  for (const cb of b.conns) {
    if (seen.has(cb.inn)) continue;
    if (rng.next() < 0.5) conns.push({ inn: cb.inn, from: cb.from, to: cb.to, w: cb.w, en: cb.en });
  }
  // 节点：输入输出固定 + 用到的隐藏节点
  const used = new Set<number>();
  for (const c of conns) { used.add(c.from); used.add(c.to); }
  const nodeMap = new Map<number, NodeGene>();
  for (const n of a.nodes) nodeMap.set(n.id, n);
  for (const n of b.nodes) if (!nodeMap.has(n.id) || rng.next() < 0.5) nodeMap.set(n.id, n);
  const nodes: NodeGene[] = [];
  for (const n of nodeMap.values()) {
    if (n.type !== 2 || used.has(n.id)) nodes.push({ id: n.id, type: n.type, act: n.act, bias: n.bias });
  }
  nodes.sort((x, y) => x.id - y.id);
  // 去除指向不存在节点的连接
  const nodeIds = new Set(nodes.map((n) => n.id));
  return { t, parts, nodes, conns: conns.filter((c) => nodeIds.has(c.from) && nodeIds.has(c.to)) };
}

/** 遗传距离：性状差异 + 部件差异 + NEAT 结构/权重差异 */
export function geneticDistance(a: Genome, b: Genome): number {
  let td = 0;
  for (let i = 0; i < T_COUNT; i++) td += TRAIT_INFO[i].w * Math.abs(a.t[i] - b.t[i]);
  const ca = new Int8Array(PART_COUNT), cb = new Int8Array(PART_COUNT);
  for (const p of a.parts) ca[p.k]++;
  for (const p of b.parts) cb[p.k]++;
  let pd = 0;
  for (let k = 0; k < PART_COUNT; k++) pd += Math.abs(ca[k] - cb[k]);
  // NEAT
  const bm = new Map<number, number>();
  for (const c of b.conns) bm.set(c.inn, c.w);
  let match = 0, wdiff = 0, disjoint = 0;
  for (const c of a.conns) {
    const w = bm.get(c.inn);
    if (w === undefined) disjoint++; else { match++; wdiff += Math.abs(c.w - w); }
  }
  disjoint += b.conns.length - match;
  const N = Math.max(10, a.conns.length, b.conns.length);
  const nd = disjoint / N + 0.25 * (match > 0 ? wdiff / match : 0);
  return td * 0.5 + pd * 0.18 + nd * 0.9;
}

/** 形态距离（只看身体，不看大脑）：用于“显著新形态”事件 */
export function morphDistance(a: Genome, b: Genome): number {
  const keys = [T.SIZE, T.ELONG, T.SEGMENTS, T.ARMOR, T.JAW, T.DIET, T.AQUATIC];
  let d = 0;
  for (const k of keys) d += Math.abs(a.t[k] - b.t[k]);
  const ca = new Int8Array(PART_COUNT), cb = new Int8Array(PART_COUNT);
  for (const p of a.parts) ca[p.k]++;
  for (const p of b.parts) cb[p.k]++;
  for (let k = 0; k < PART_COUNT; k++) d += 0.25 * Math.abs(ca[k] - cb[k]);
  return d;
}

/* ───────────── 序列化（紧凑数组格式） ───────────── */
export type GenomeJSON = [number[], number[], number[], number[]];
export function genomeToJSON(g: Genome): GenomeJSON {
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  const t = Array.from(g.t, r4);
  const parts: number[] = [];
  for (const p of g.parts) parts.push(p.k, r4(p.pos), r4(p.size));
  const nodes: number[] = [];
  for (const n of g.nodes) if (n.type !== 0) nodes.push(n.id, n.type, n.act, r4(n.bias));
  const conns: number[] = [];
  for (const c of g.conns) conns.push(c.inn, c.from, c.to, r4(c.w), c.en ? 1 : 0);
  return [t, parts, nodes, conns];
}
export function genomeFromJSON(j: GenomeJSON): Genome {
  const [tt, pp, nn, cc] = j;
  const t = new Float32Array(T_COUNT);
  for (let i = 0; i < T_COUNT; i++) t[i] = tt[i] ?? 0.5;
  const parts: BodyPart[] = [];
  for (let i = 0; i + 2 < pp.length; i += 3) parts.push({ k: pp[i], pos: pp[i + 1], size: pp[i + 2] });
  const nodes: NodeGene[] = [];
  for (let i = 0; i < NI; i++) nodes.push({ id: i, type: 0, act: 5, bias: 0 });
  for (let i = 0; i + 3 < nn.length; i += 4) nodes.push({ id: nn[i], type: nn[i + 1] as 1 | 2, act: nn[i + 2], bias: nn[i + 3] });
  const conns: ConnGene[] = [];
  for (let i = 0; i + 4 < cc.length; i += 5) conns.push({ inn: cc[i], from: cc[i + 1], to: cc[i + 2], w: cc[i + 3], en: cc[i + 4] === 1 });
  return { t, parts, nodes, conns };
}
