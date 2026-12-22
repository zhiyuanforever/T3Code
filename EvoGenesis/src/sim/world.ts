import { defaultParams, SimParams, WorldConfig } from './config';
import { RNG } from './rng';
import { Terrain, BIOME_NAMES } from './terrain';
import { Environment, Disaster, DisasterType, DISASTER_NAMES } from './environment';
import { PlantPool, CorpsePool, updatePlants, plantTypeForBiome, PLANT_TYPES } from './plants';
import { SpatialGrid } from './spatial';
import { Creature, DeathCause, DEATH_CAUSES, DEATH_CAUSE_NAMES } from './creature';
import {
  Genome, InnovationRegistry, randomGenome, mutate, crossover, cloneGenome, geneticDistance, morphDistance,
  NI, IN, OUT, T, T_COUNT, genomeToJSON, genomeFromJSON, GenomeJSON,
} from './genome';
import { computePhenotype, dietClass } from './phenotype';
import { SpeciesRegistry, Species } from './species';
import { CompactSeries, SpeciesSeries, EventLog, WorldEvent, SK, NK, RecordHolder, CreatureRecord, EventType } from './history';
import { b64ToF32, b64ToU8, f32ToB64, u8ToB64 } from './b64';
import { Brain } from './brain';

const TWO_PI = Math.PI * 2;
function wrapAngle(a: number): number {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

export interface RunSession {
  id: number;
  label: string;
  startReal: number;
  endReal: number;
  startTick: number;
  endTick: number;
  start: WorldSummary;
  end: WorldSummary | null;
  startBirths: number;
  startDeaths: number;
  startSpeciesCreated: number;
  startExtinctions: number;
  activeMs: number;
}

export interface WorldSummary {
  tick: number;
  pop: number;
  species: number;
  plants: number;
  avgSize: number;
  avgSpeed: number;
  avgBrain: number;
  avgConns: number;
  avgLifespan: number;
  avgDiet: number;
  avgAquatic: number;
  avgGen: number;
  maxGen: number;
  diet: number[];
  dominant: { id: number; name: string; count: number } | null;
  temp: number;
  totalBirths: number;
  totalDeaths: number;
}

export const CREATURE_GRID = 60;
export const PLANT_GRID = 40;

/**
 * 世界：模拟核心。纯计算，不依赖 DOM；可在 Web Worker 或 Node 中运行。
 * 固定时间步长：每次 step() 前进 1 tick。
 */
export class World {
  cfg: WorldConfig;
  params: SimParams;
  rng: RNG;
  tick = 0;
  terrain: Terrain;
  env: Environment;
  plants: PlantPool;
  corpses: CorpsePool;
  creatures: Creature[] = [];
  byId = new Map<number, Creature>();
  nextId = 1;
  reg = new InnovationRegistry();
  species = new SpeciesRegistry();
  cGrid: SpatialGrid;
  pGrid: SpatialGrid;
  kGrid: SpatialGrid;
  private cxs = new Float32Array(1024);
  private cys = new Float32Array(1024);
  private inputs = new Float32Array(NI);
  private newborns: Creature[] = [];
  private plantGridDirty = true;
  globalTemp = 0;

  // 历史与统计
  series = new CompactSeries();
  speciesSeries = new SpeciesSeries();
  events = new EventLog();
  totalBirths = 0;
  totalDeaths = 0;
  deathsByCause: Record<string, number> = {};
  private winBirths = 0;
  private winDeaths = 0;
  private winCause: Record<string, number> = {};
  private winAgeAtDeath = 0;
  private winAgeN = 0;
  private winKills = 0;
  totalKills = 0;
  records: Record<'largest' | 'fastest' | 'oldest' | 'mostChildren' | 'mostKills' | 'biggestBrain', RecordHolder | null> = {
    largest: null, fastest: null, oldest: null, mostChildren: null, mostKills: null, biggestBrain: null,
  };
  lineageBirths = new Map<number, number>();
  lineageFounderSpecies = new Map<number, number>();
  deadRecords = new Map<number, CreatureRecord>();
  private deadQueue: number[] = [];
  deadRecordCap = 30000;
  predation = new Map<string, number>();
  dietPredation = new Array(16).fill(0);
  matterExternal = 0;
  matterInitial = 0;
  milestones: Record<string, number> = {};
  dominantId = 0;
  private dominantCandidate = 0;
  private dominantStreak = 0;
  popRecord = 0;
  private popRecordTick = -1e9;
  private recentPops: number[] = [];
  private lastCrisisTick = -1e9;
  private lastMassExtTick = -1e9;
  private lastMorphTick = -1e9;
  private recentExtinctions: number[] = [];
  private capWarnTick = -1e9;
  sessions: RunSession[] = [];
  /** 突发事件，供渲染层显示特效（每帧读取后清空） */
  fx: { type: string; x: number; y: number; r: number; tick: number }[] = [];
  perf = { stepMs: 0, senseMs: 0 };

  constructor(cfg: WorldConfig, params: SimParams = defaultParams(), opts: { skipPopulate?: boolean } = {}) {
    this.cfg = cfg;
    this.params = params;
    this.rng = new RNG(`world:${cfg.seed}`);
    this.terrain = new Terrain(cfg);
    this.env = new Environment(this.terrain, cfg);
    this.plants = new PlantPool(cfg.maxPlants);
    this.corpses = new CorpsePool(1024);
    this.cGrid = new SpatialGrid(cfg.width, cfg.height, CREATURE_GRID, 4096);
    this.pGrid = new SpatialGrid(cfg.width, cfg.height, PLANT_GRID, cfg.maxPlants);
    this.kGrid = new SpatialGrid(cfg.width, cfg.height, CREATURE_GRID, 1024);
    if (!opts.skipPopulate) {
      this.seedPlants();
      this.populate();
      this.matterInitial = this.totalMatter();
      this.addEvent({ tick: 0, type: 'genesis', title: '世界诞生', text: `世界「${cfg.name}」诞生（种子 ${cfg.seed}，${cfg.width}×${cfg.height}）。${cfg.founders} 个原始物种共 ${this.creatures.length} 个个体开始生存。`, importance: 3 });
    }
  }

  /* ───────────────────────── 初始化 ───────────────────────── */

  private seedPlants(): void {
    const t = this.terrain;
    const target = Math.floor(this.cfg.maxPlants * 0.55);
    let tries = 0;
    while (this.plants.n < target && tries < target * 20) {
      tries++;
      const x = this.rng.next() * t.width, y = this.rng.next() * t.height;
      const ci = t.cellIndex(x, y);
      const b = t.biome[ci];
      const fert = [0.12, 0.75, 0.7, 0.8, 0.15, 0.7, 1.0, 0.12, 0.3, 0.3, 0, 0.05, 0.9][b];
      if (t.obstacle[ci] || this.rng.next() > fert) continue;
      const type = plantTypeForBiome(b);
      const e = PLANT_TYPES[type].maxE * (0.3 + 0.6 * this.rng.next());
      const take = Math.min(e, this.env.nutrients[ci] * 0.5);
      if (take <= 0.2) continue;
      this.env.nutrients[ci] -= take;
      this.plants.add(x, y, take, type);
    }
  }

  private findHabitat(g: Genome): { x: number; y: number } {
    const t = this.terrain;
    const opt = -10 + 50 * g.t[T.TEMP_OPT];
    const tol = 3 + 17 * g.t[T.TEMP_TOL];
    const aq = g.t[T.AQUATIC];
    let best = { x: t.width / 2, y: t.height / 2 }, bestS = Infinity;
    for (let k = 0; k < 80; k++) {
      const x = this.rng.next() * t.width, y = this.rng.next() * t.height;
      const ci = t.cellIndex(x, y);
      if (t.obstacle[ci]) continue;
      const temp = t.baseTemp[ci];
      const mis = t.isWater[ci] ? 1 - aq : aq;
      const s = Math.max(0, Math.abs(temp - opt) - tol) / 5 + mis * 3 + this.rng.next() * 0.5;
      if (s < bestS) { bestS = s; best = { x, y }; }
    }
    return best;
  }

  private populate(): void {
    const F = Math.max(1, this.cfg.founders);
    const per = Math.ceil(this.cfg.initialCreatures / F);
    for (let f = 0; f < F; f++) {
      const g0 = randomGenome(this.rng, this.reg);
      const sp = this.species.create(g0, 0, 0);
      const home = this.findHabitat(g0);
      for (let i = 0; i < per && this.creatures.length < this.cfg.initialCreatures; i++) {
        const g = cloneGenome(g0);
        mutate(g, this.rng, this.reg, 1.0);
        // 原始汤中的个体共享身体蓝图，但神经连接各自随机（增加初始遗传多样性）
        const rb = randomGenome(this.rng, this.reg);
        g.nodes = rb.nodes; g.conns = rb.conns;
        let x = home.x, y = home.y;
        for (let tries = 0; tries < 10; tries++) {
          x = home.x + this.rng.gauss() * 280; y = home.y + this.rng.gauss() * 280;
          x = Math.max(10, Math.min(this.cfg.width - 10, x)); y = Math.max(10, Math.min(this.cfg.height - 10, y));
          const ci = this.terrain.cellIndex(x, y);
          if (!this.terrain.obstacle[ci] && (this.terrain.isWater[ci] === 1) === (g.t[T.AQUATIC] > 0.5)) break;
        }
        const c = this.spawnCreature(g, x, y, 0, 0, 0, 0, sp.id, 0.8);
        c.lineage = c.id;
        this.lineageFounderSpecies.set(c.id, sp.id);
      }
    }
    this.species.newSpecies.length = 0;
  }

  /** 生成个体（不经过繁殖）。energyFrac 为初始能量占上限比例 */
  spawnCreature(g: Genome, x: number, y: number, gen: number, pa: number, pb: number, lineage: number, speciesId: number, energyFrac: number): Creature {
    const id = this.nextId++;
    const ph = computePhenotype(g);
    const c = new Creature(id, g, x, y, this.rng.next() * TWO_PI, ph.maxEnergy * energyFrac, gen, pa, pb, lineage || id, this.tick);
    c.speciesId = speciesId;
    c.age = Math.floor(this.rng.next() * ph.maturity);
    this.creatures.push(c);
    this.byId.set(id, c);
    this.species.onBirth(speciesId, this.tick);
    return c;
  }

  /* ───────────────────────── 主循环 ───────────────────────── */

  step(): void {
    const t0 = now();
    this.tick++;
    const tick = this.tick;
    const env = this.env;
    env.update(tick, this.params, this.rng);
    this.globalTemp = env.globalTempOffset(this.params);
    this.naturalDisasters();
    this.applyDisasters();

    // 植物
    if (tick % 4 === 0 || this.plantGridDirty) { this.pGrid.build(this.plants.n, this.plants.x, this.plants.y); this.plantGridDirty = false; }
    if (tick % 4 === 0) {
      const pg = this.pGrid;
      updatePlants(this.plants, env, this.terrain, this.params, this.rng, tick, (x, y) => pg.countInCell(pg.cellX(x), pg.cellY(y)), this.globalTemp);
      this.pGrid.build(this.plants.n, this.plants.x, this.plants.y);
    }
    // 尸体分解
    this.updateCorpses();
    this.kGrid.build(this.corpses.n, this.corpses.x, this.corpses.y);
    // 生物网格
    const cs = this.creatures;
    const n = cs.length;
    if (this.cxs.length < n) { this.cxs = new Float32Array(n * 2); this.cys = new Float32Array(n * 2); }
    for (let i = 0; i < n; i++) { this.cxs[i] = cs[i].x; this.cys[i] = cs[i].y; }
    this.cGrid.build(n, this.cxs, this.cys);

    // 感知 + 思考
    const ts = now();
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      this.sense(c);
      c.brain.evaluate(this.inputs, c.outputs);
    }
    this.perf.senseMs = now() - ts;
    // 运动
    for (let i = 0; i < n; i++) this.move(cs[i]);
    // 互动：进食、攻击、繁殖、感染
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      if (c.health <= 0) continue;
      const o = c.outputs;
      if (o[OUT.EAT] > 0) this.eat(c);
      if (o[OUT.ATTACK] > 0 && c.attackCooldown <= 0) this.attack(c);
      if ((o[OUT.REPRO] > 0 || c.energy > c.ph.maxEnergy * 0.92) && c.cooldown <= 0) this.reproduce(c);
      if (c.infected > 0) this.spreadInfection(c);
    }
    // 代谢、衰老、死亡
    let w = 0;
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      this.metabolize(c);
      if (c.health <= 0 || c.age >= c.ph.lifespan) {
        this.die(c, c.age >= c.ph.lifespan && c.health > 0 ? 'oldAge' : c.dmgCause);
      } else cs[w++] = c;
    }
    cs.length = w;
    for (const b of this.newborns) cs.push(b);
    this.newborns.length = 0;

    // 新物种事件
    if (this.species.newSpecies.length) this.onNewSpecies();
    if (this.species.extinctList.length) this.onExtinctions();

    // 周期任务
    if (tick % 3000 === 0) this.refreshSpeciesReps();
    if (tick % 20000 === 0) { this.reg.prune(this.creatures.map((c) => c.genome)); this.species.prune(4000); }
    if (tick % this.params.sampleInterval === 0) this.sample();
    if (this.params.recoveryEnabled && tick % 500 === 0 && cs.length < this.params.recoveryThreshold) this.recover();
    if (cs.length === 0 && !this.milestones.totalExtinction) {
      this.milestones.totalExtinction = tick;
      this.addEvent({ tick, type: 'totalExtinction', title: '所有动物灭绝', text: `第 ${tick} tick，最后一个生物死亡，世界中不再有任何动物生命。${this.lastDeathSummary()}`, importance: 3 });
    }
    this.perf.stepMs = now() - t0;
  }

  /* ───────────────────────── 感知 ───────────────────────── */

  private sense(c: Creature): void {
    const inp = this.inputs;
    const ph = c.ph;
    const env = this.env;
    inp[IN.BIAS] = 1;
    inp[IN.ENERGY] = c.energy / ph.maxEnergy;
    inp[IN.HEALTH] = c.health / ph.maxHealth;
    inp[IN.AGE] = c.age / ph.lifespan;
    const light = env.lightAt(c.x, c.y);
    const range = ph.eyes > 0 ? ph.viewRange * (0.4 + 0.6 * light) : ph.viewRange;
    const half = ph.viewHalfAngle;
    // 植物
    this.nearestFood(c, this.pGrid, this.plants.x, this.plants.y, this.plants.e, this.plants.n, range, half, 0.5);
    c.nearPlant = this.qIdx; c.nearPlantD = this.qD; c.nearPlantA = this.qA;
    inp[IN.PLANT_ANG] = this.qIdx >= 0 ? this.qA / Math.PI : 0;
    inp[IN.PLANT_DIST] = this.qIdx >= 0 ? 1 - this.qD / range : 0;
    // 尸体
    this.nearestFood(c, this.kGrid, this.corpses.x, this.corpses.y, this.corpses.e, this.corpses.n, range, half, 0.3);
    c.nearMeat = this.qIdx; c.nearMeatD = this.qD; c.nearMeatA = this.qA;
    inp[IN.MEAT_ANG] = this.qIdx >= 0 ? this.qA / Math.PI : 0;
    inp[IN.MEAT_DIST] = this.qIdx >= 0 ? 1 - this.qD / range : 0;
    // 生物
    this.senseCreatures(c, range, half);
    // 障碍与介质
    const cosH = Math.cos(c.heading), sinH = Math.sin(c.heading);
    let obst = 0;
    for (let k = 1; k <= 4; k++) {
      const d = ph.radius + k * 12;
      if (this.terrain.isObstacleAt(c.x + cosH * d, c.y + sinH * d)) { obst = 1 - (k - 1) / 4; break; }
    }
    inp[IN.OBSTACLE] = obst;
    const aheadI = this.terrain.cellIndex(c.x + cosH * (ph.radius + 24), c.y + sinH * (ph.radius + 24));
    inp[IN.WATER_AHEAD] = this.terrain.isWater[aheadI];
    const ci = this.terrain.cellIndex(c.x, c.y);
    c.inWater = this.terrain.isWater[ci] === 1;
    inp[IN.IN_WATER] = c.inWater ? 1 : 0;
    const temp = env.temperatureAt(c.x, c.y, this.globalTemp);
    inp[IN.TEMP] = (temp - 15) / 25;
    let ts = (temp - ph.tempOpt) / ph.tempTol;
    if (ts > 2) ts = 2; else if (ts < -2) ts = -2;
    inp[IN.TEMP_STRESS] = ts / 2;
    inp[IN.LIGHT] = light;
    inp[IN.DAMAGE] = c.damage > 1 ? 1 : c.damage;
    const maxS = c.maxSpeed() || 1;
    inp[IN.SPEED] = Math.min(1.5, c.speed / maxS);
    inp[IN.OSC] = Math.sin(c.age * ph.oscFreq);
    const ms = ph.memorySlots;
    inp[IN.MEM1] = ms >= 1 ? c.outputs[OUT.MEM1] : 0;
    inp[IN.MEM2] = ms >= 2 ? c.outputs[OUT.MEM2] : 0;
    inp[IN.MEM3] = ms >= 3 ? c.outputs[OUT.MEM3] : 0;
  }

  private qIdx = -1; private qD = 0; private qA = 0;

  /** 环形扩展搜索视野内最近的食物 */
  private nearestFood(c: Creature, grid: SpatialGrid, xs: Float32Array, ys: Float32Array, es: Float32Array, n: number, range: number, half: number, minE: number): void {
    this.qIdx = -1;
    if (n === 0) return;
    const gcx = grid.cellX(c.x), gcy = grid.cellY(c.y);
    const maxR = Math.ceil(range / grid.cellSize);
    let bestD2 = range * range, best = -1, bestA = 0;
    const cols = grid.cols, rows = grid.rows, st = grid.cellStart, items = grid.items;
    const fullCircle = half >= Math.PI - 1e-3;
    for (let r = 0; r <= maxR; r++) {
      const y0 = gcy - r, y1 = gcy + r, x0 = gcx - r, x1 = gcx + r;
      for (let cy = y0; cy <= y1; cy++) {
        if (cy < 0 || cy >= rows) continue;
        const edgeRow = cy === y0 || cy === y1;
        const step = edgeRow ? 1 : (x1 - x0);
        for (let cx = x0; cx <= x1; cx += step || 1) {
          if (cx < 0 || cx >= cols) continue;
          const cell = cy * cols + cx;
          for (let k = st[cell], e = st[cell + 1]; k < e; k++) {
            const j = items[k];
            if (j >= n || es[j] < minE) continue;
            const dx = xs[j] - c.x, dy = ys[j] - c.y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= bestD2) continue;
            let a = 0;
            if (!fullCircle || d2 > 0) {
              a = wrapAngle(Math.atan2(dy, dx) - c.heading);
              if (!fullCircle && (a > half || a < -half) && d2 > c.ph.radius * c.ph.radius * 4) continue;
            }
            bestD2 = d2; best = j; bestA = a;
          }
          if (step === 0) break;
        }
      }
      if (best >= 0 && Math.sqrt(bestD2) < r * grid.cellSize) break;
    }
    if (best >= 0) { this.qIdx = best; this.qD = Math.sqrt(bestD2); this.qA = bestA; }
  }

  private senseCreatures(c: Creature, range: number, half: number): void {
    const inp = this.inputs;
    const grid = this.cGrid;
    const cs = this.creatures;
    const gcx = grid.cellX(c.x), gcy = grid.cellY(c.y);
    const hear = c.ph.hearRange;
    const maxR = Math.ceil(Math.max(range, hear) / grid.cellSize);
    const hearR = Math.ceil(hear / grid.cellSize);
    let bestD2 = range * range, best: Creature | null = null, bestA = 0;
    let crowd = 0, heard = 0, heardN = 0, social = 0;
    const cols = grid.cols, rows = grid.rows, st = grid.cellStart, items = grid.items;
    const fullCircle = half >= Math.PI - 1e-3;
    const hear2 = hear * hear;
    const n = grid.count;
    for (let r = 0; r <= maxR; r++) {
      const y0 = gcy - r, y1 = gcy + r, x0 = gcx - r, x1 = gcx + r;
      for (let cy = y0; cy <= y1; cy++) {
        if (cy < 0 || cy >= rows) continue;
        const edgeRow = cy === y0 || cy === y1;
        const step = edgeRow ? 1 : (x1 - x0);
        for (let cx = x0; cx <= x1; cx += step || 1) {
          if (cx < 0 || cx >= cols) continue;
          const cell = cy * cols + cx;
          for (let k = st[cell], e = st[cell + 1]; k < e; k++) {
            const j = items[k];
            if (j >= n) continue;
            const o = cs[j];
            if (o === c) continue;
            const dx = o.x - c.x, dy = o.y - c.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < hear2) {
              crowd++;
              heard += o.signal; heardN++;
              if (o.speciesId === c.speciesId) social++;
            }
            if (d2 >= bestD2) continue;
            const vis = o.ph.visibility;
            if (d2 > range * range * vis * vis && d2 > (c.ph.radius + o.ph.radius + 6) ** 2) continue;
            let a = 0;
            if (d2 > 0) {
              a = wrapAngle(Math.atan2(dy, dx) - c.heading);
              if (!fullCircle && (a > half || a < -half) && d2 > (c.ph.radius + o.ph.radius + 4) ** 2) continue;
            }
            bestD2 = d2; best = o; bestA = a;
          }
          if (step === 0) break;
        }
      }
      if (r >= hearR && best && Math.sqrt(bestD2) < r * grid.cellSize) break;
    }
    c.socialSum += social; c.socialSamples++;
    inp[IN.CROWD] = crowd > 8 ? 1 : crowd / 8;
    inp[IN.HEARD] = heardN > 0 ? heard / heardN : 0;
    c.nearCre = best;
    if (best) {
      const d = Math.sqrt(bestD2);
      c.nearCreD = d; c.nearCreA = bestA;
      inp[IN.CRE_ANG] = bestA / Math.PI;
      inp[IN.CRE_DIST] = 1 - d / range;
      inp[IN.CRE_SIZE] = Math.tanh(Math.log(best.ph.radius / c.ph.radius) * 1.5);
      let hd = Math.abs(best.genome.t[T.HUE] - c.genome.t[T.HUE]);
      if (hd > 0.5) hd = 1 - hd;
      inp[IN.CRE_COLOR] = 1 - 4 * hd; // 1 同色 → -1 互补色
      const back = Math.atan2(c.y - best.y, c.x - best.x);
      inp[IN.CRE_HEAD] = Math.cos(wrapAngle(back - best.heading));
      inp[IN.CRE_SIGNAL] = best.signal;
    } else {
      inp[IN.CRE_ANG] = 0; inp[IN.CRE_DIST] = 0; inp[IN.CRE_SIZE] = 0; inp[IN.CRE_COLOR] = 0; inp[IN.CRE_HEAD] = 0; inp[IN.CRE_SIGNAL] = 0;
    }
  }

  /* ───────────────────────── 运动 ───────────────────────── */

  private move(c: Creature): void {
    const o = c.outputs, ph = c.ph;
    c.heading = wrapAngle(c.heading + o[OUT.TURN] * ph.turnRate);
    const aq = ph.aquatic;
    const mf = c.inWater ? 0.3 + 0.7 * aq : 0.3 + 0.7 * (1 - aq);
    const base = c.inWater ? ph.waterForce : ph.landForce;
    const thr = o[OUT.THRUST] >= 0 ? o[OUT.THRUST] : o[OUT.THRUST] * 0.5;
    const boost = o[OUT.BOOST] > 0.3;
    const F = thr * base * mf * (boost ? 1.8 : 1);
    c.thrust = thr;
    c.vx += Math.cos(c.heading) * F / ph.mass;
    c.vy += Math.sin(c.heading) * F / ph.mass;
    let drag = c.inWater ? ph.waterDrag : ph.landDrag;
    if (o[OUT.BRAKE] > 0.6) drag = Math.min(0.9, drag * 3);
    c.vx *= 1 - drag; c.vy *= 1 - drag;
    // 软碰撞：与最近个体重叠时相互推开
    const nc = c.nearCre;
    if (nc) {
      const minD = ph.radius + nc.ph.radius;
      if (c.nearCreD < minD && c.nearCreD > 0.01) {
        const push = (minD - c.nearCreD) * 0.25 * nc.ph.mass / (nc.ph.mass + ph.mass);
        const ux = (c.x - nc.x) / c.nearCreD, uy = (c.y - nc.y) / c.nearCreD;
        c.vx += ux * push; c.vy += uy * push;
      }
    }
    let nx = c.x + c.vx, ny = c.y + c.vy;
    const t = this.terrain;
    const r = ph.radius;
    if (nx < r) { nx = r; c.vx = 0; } else if (nx > t.width - r) { nx = t.width - r; c.vx = 0; }
    if (ny < r) { ny = r; c.vy = 0; } else if (ny > t.height - r) { ny = t.height - r; c.vy = 0; }
    const curObs = t.isObstacleAt(c.x, c.y);
    if (!curObs && t.isObstacleAt(nx, ny)) {
      if (!t.isObstacleAt(nx, c.y)) { ny = c.y; c.vy = 0; }
      else if (!t.isObstacleAt(c.x, ny)) { nx = c.x; c.vx = 0; }
      else { nx = c.x; ny = c.y; c.vx = 0; c.vy = 0; }
    }
    const dx = nx - c.x, dy = ny - c.y;
    const sp = Math.sqrt(dx * dx + dy * dy);
    c.speed = sp;
    c.distance += sp;
    c.x = nx; c.y = ny;
    c.anim += 0.15 + sp * 0.35;
    c.moveCost = Math.abs(F) * 0.05 * (boost ? 1.6 : 1);
  }

  /* ───────────────────────── 互动 ───────────────────────── */

  private eat(c: Creature): void {
    const ph = c.ph;
    const reach = ph.radius + 7;
    const room = ph.maxEnergy - c.energy;
    if (room <= 0.01) return;
    // 口部接触：在身体前方一定范围内的食物都可以被吃到（不依赖视觉）
    const tryMeat = ph.meatEff >= ph.plantEff;
    for (let pass = 0; pass < 2; pass++) {
      const meat = (pass === 0) === tryMeat;
      const grid = meat ? this.kGrid : this.pGrid;
      const xs = meat ? this.corpses.x : this.plants.x, ys = meat ? this.corpses.y : this.plants.y, es = meat ? this.corpses.e : this.plants.e;
      const n = meat ? this.corpses.n : this.plants.n;
      const r = reach + (meat ? 6 : 3);
      const x0 = grid.cellX(c.x - r), x1 = grid.cellX(c.x + r), y0 = grid.cellY(c.y - r), y1 = grid.cellY(c.y + r);
      let best = -1, bestE = 0.05;
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const cell = cy * grid.cols + cx;
        for (let k = grid.cellStart[cell], e = grid.cellStart[cell + 1]; k < e; k++) {
          const j = grid.items[k];
          if (j >= n || es[j] <= bestE) continue;
          const dx = xs[j] - c.x, dy = ys[j] - c.y;
          if (dx * dx + dy * dy > r * r) continue;
          if (Math.abs(wrapAngle(Math.atan2(dy, dx) - c.heading)) > 1.6) continue;
          best = j; bestE = es[j];
        }
      }
      if (best < 0) continue;
      const eff = meat ? ph.meatEff : ph.plantEff;
      const bite = Math.min(es[best], ph.biteSize, room / eff);
      if (bite <= 0) continue;
      es[best] -= bite;
      const gain = bite * eff;
      c.energy += gain; c.energyGained += gain;
      if (meat) c.corpseEaten += gain; else c.plantEaten += gain;
      this.env.addNutrient(c.x, c.y, bite - gain);
      c.actEat = 8;
      return;
    }
  }

  private eatOld(c: Creature): void {
    const ph = c.ph;
    const reach = ph.radius + 7;
    const room = ph.maxEnergy - c.energy;
    if (room <= 0.01) return;
    const tryMeat = ph.meatEff >= ph.plantEff;
    for (let pass = 0; pass < 2; pass++) {
      const meat = (pass === 0) === tryMeat;
      if (meat) {
        const j = c.nearMeat;
        if (j < 0 || j >= this.corpses.n || c.nearMeatD > reach + this.corpses.size[j] * 0.5 || Math.abs(c.nearMeatA) > 1.3) continue;
        const bite = Math.min(this.corpses.e[j], ph.biteSize, room / ph.meatEff);
        if (bite <= 0) continue;
        this.corpses.e[j] -= bite;
        const gain = bite * ph.meatEff;
        c.energy += gain; c.corpseEaten += gain; c.energyGained += gain;
        this.env.addNutrient(c.x, c.y, bite - gain);
        c.actEat = 8;
        return;
      } else {
        const j = c.nearPlant;
        if (j < 0 || j >= this.plants.n || c.nearPlantD > reach + 3 || Math.abs(c.nearPlantA) > 1.3) continue;
        const bite = Math.min(this.plants.e[j], ph.biteSize, room / ph.plantEff);
        if (bite <= 0) continue;
        this.plants.e[j] -= bite;
        const gain = bite * ph.plantEff;
        c.energy += gain; c.plantEaten += gain; c.energyGained += gain;
        this.env.addNutrient(c.x, c.y, bite - gain);
        c.actEat = 8;
        return;
      }
    }
  }

  private attack(c: Creature): void {
    const ph = c.ph;
    const tg = c.nearCre;
    // 攻击动作本身有能量成本（无论是否命中）
    const cost = Math.min(c.energy, 0.004 * ph.attack + 0.002);
    c.energy -= cost; c.energySpent += cost;
    this.env.addNutrient(c.x, c.y, cost);
    c.attackCooldown = 12;
    c.actAttack = 8;
    if (!tg || tg.health <= 0 || ph.attack < 0.05) return;
    if (c.nearCreD > ph.radius + tg.ph.radius + 4 || Math.abs(c.nearCreA) > 0.9) return;
    const dmg = ph.attack * (1 - tg.ph.defense) * (0.75 + 0.5 * this.rng.next());
    tg.health -= dmg;
    tg.damage += dmg / tg.ph.maxHealth * 3;
    tg.lastAttacker = c.id;
    tg.lastAttackerSpecies = c.speciesId;
    tg.lastDamageTick = this.tick;
    tg.dmgCause = 'predation';
    // 撕咬获得的物质
    const steal = Math.min(tg.energy, dmg * 1.2);
    tg.energy -= steal;
    const room = Math.max(0, ph.maxEnergy - c.energy);
    const gain = Math.min(steal * ph.meatEff, room);
    c.energy += gain; c.meatEaten += gain; c.energyGained += gain;
    this.env.addNutrient(tg.x, tg.y, steal - gain);
    // 反伤（尖刺）
    if (tg.ph.thorns > 0) {
      c.health -= tg.ph.thorns * (1 - ph.defense);
      c.damage += 0.3;
      c.dmgCause = 'predation';
      c.lastAttacker = tg.id; c.lastAttackerSpecies = tg.speciesId; c.lastDamageTick = this.tick;
    }
  }

  private reproduce(c: Creature): void {
    const ph = c.ph;
    if (c.age < ph.maturity || c.energy < ph.reproThresh * ph.maxEnergy) return;
    if (this.creatures.length + this.newborns.length >= this.cfg.maxCreatures) {
      if (this.tick - this.capWarnTick > 20000) {
        this.capWarnTick = this.tick;
        this.addEvent({ tick: this.tick, type: 'capReached', title: '达到性能上限', text: `生物数量达到性能保护上限 ${this.cfg.maxCreatures}，期间的繁殖尝试失败。`, importance: 2 });
      }
      return;
    }
    // 神经输出决定的主动繁殖；若能量溢满（>92%）且具备无性能力，则发生生理性分裂（类似细胞长大后分裂）
    const voluntary = c.outputs[OUT.REPRO] > 0;
    if (!voluntary && ph.sexuality >= 0.5) return;
    const wantSexual = voluntary && this.rng.next() < ph.sexuality;
    let mate: Creature | null = null;
    if (wantSexual) {
      const m = c.nearCre;
      if (!m || m.health <= 0 || m.outputs[OUT.REPRO] <= 0 || m.cooldown > 0 || m.age < m.ph.maturity) return;
      if (c.nearCreD > ph.radius + m.ph.radius + 12) return;
      if (m.energy < m.ph.reproThresh * m.ph.maxEnergy * 0.8) return;
      const d = geneticDistance(c.genome, m.genome);
      if (d > Math.min(ph.mateDist, m.ph.mateDist)) return;
      mate = m;
    }
    let pool = c.energy * ph.reproInvest * (mate ? 0.5 : 1);
    let poolB = 0;
    if (mate) { poolB = mate.energy * mate.ph.reproInvest * 0.5; }
    const total = pool + poolB;
    const minShare = ph.structure * 1.1 + ph.maxEnergy * 0.06;
    const clutch = Math.min(ph.clutch, Math.floor(total / minShare));
    if (clutch < 1) return; // 不足以构建后代身体
    const share = total / clutch;
    c.energy -= pool;
    if (mate) mate.energy -= poolB;
    let refund = 0;
    let born = 0;
    for (let k = 0; k < clutch; k++) {
      const g = mate ? crossover(c.genome, mate.genome, this.rng) : cloneGenome(c.genome);
      mutate(g, this.rng, this.reg, this.params.mutationMultiplier);
      const cph = computePhenotype(g);
      const e0 = share - cph.structure;
      if (e0 < cph.maxEnergy * 0.04) { refund += share; continue; }
      const id = this.nextId++;
      const a = this.rng.next() * TWO_PI;
      const bx = Math.max(cph.radius, Math.min(this.cfg.width - cph.radius, c.x + Math.cos(a) * (ph.radius + cph.radius)));
      const by = Math.max(cph.radius, Math.min(this.cfg.height - cph.radius, c.y + Math.sin(a) * (ph.radius + cph.radius)));
      const child = new Creature(id, g, bx, by, this.rng.next() * TWO_PI, Math.min(e0, cph.maxEnergy), Math.max(c.generation, mate ? mate.generation : 0) + 1, c.id, mate ? mate.id : 0, c.lineage, this.tick);
      if (e0 > cph.maxEnergy) this.env.addNutrient(bx, by, e0 - cph.maxEnergy);
      const sp = this.species.assign(g, c.speciesId, this.tick, this.params.speciesThreshold);
      child.speciesId = sp.id;
      this.species.onBirth(sp.id, this.tick);
      this.newborns.push(child);
      this.byId.set(id, child);
      born++;
      this.onBirthRecord(child, c, mate);
    }
    // 未能成形的后代份额返还亲代
    if (refund > 0) {
      const back = Math.min(refund, ph.maxEnergy - c.energy);
      c.energy += back;
      this.env.addNutrient(c.x, c.y, refund - back);
    }
    if (born > 0) {
      c.cooldown = 40 + 60 * clutch;
      c.actRepro = 15;
      c.children += born;
      if (mate) { mate.cooldown = 40 + 60 * clutch; mate.actRepro = 15; mate.children += born; }
      this.checkRecord('mostChildren', c.children, c);
    }
  }

  private spreadInfection(c: Creature): void {
    const o = c.nearCre;
    if (!o || o.infected > 0 || o.immunity > 0) return;
    if (c.nearCreD > c.ph.radius + o.ph.radius + 10) return;
    const p = o.speciesId === c.speciesId ? 0.03 : 0.006;
    if (this.rng.next() < p) o.infected = 600 + this.rng.int(900);
  }

  /* ───────────────────────── 代谢与死亡 ───────────────────────── */

  private metabolize(c: Creature): void {
    const ph = c.ph;
    c.age++;
    if (c.cooldown > 0) c.cooldown--;
    if (c.attackCooldown > 0) c.attackCooldown--;
    if (c.actEat > 0) c.actEat--;
    if (c.actAttack > 0) c.actAttack--;
    if (c.actRepro > 0) c.actRepro--;
    c.damage *= 0.95;
    c.signal = c.outputs[OUT.SIGNAL];
    let cost = ph.baseCost + ph.senseCost + c.moveCost
      + 0.0005 * c.brain.hidden + 0.00006 * c.brain.enabledConns
      + Math.abs(c.signal) * 0.002;
    // 温度
    const temp = this.env.temperatureAt(c.x, c.y, this.globalTemp);
    const dev = Math.abs(temp - ph.tempOpt) - ph.tempTol;
    if (dev > 0) {
      cost += ph.baseCost * 0.08 * dev;
      if (dev > 4) { c.health -= ph.maxHealth * 0.0005 * (dev - 4); c.dmgCause = temp < ph.tempOpt ? 'cold' : 'heat'; }
    }
    // 介质不匹配
    const mis = c.inWater ? 1 - ph.aquatic : ph.aquatic;
    cost += ph.baseCost * 0.8 * mis * mis;
    if (mis > 0.75) { c.health -= ph.maxHealth * 0.003 * (mis - 0.75); c.dmgCause = 'drowning'; }
    // 疾病
    if (c.infected > 0) {
      c.infected--;
      c.health -= ph.maxHealth * 0.0012;
      c.dmgCause = 'disease';
      if (c.infected === 0 || this.rng.next() < 0.001 * ph.metabolism) { c.infected = 0; c.immunity = 4000; }
    } else if (c.immunity > 0) c.immunity--;
    // 自我修复
    if (c.health < ph.maxHealth && c.energy > ph.maxEnergy * 0.2) {
      const heal = Math.min(ph.maxHealth - c.health, ph.maxHealth * 0.0008 * ph.metabolism);
      c.health += heal;
      cost += heal * 0.05;
    }
    // 支付成本：只能消耗实际拥有的物质；不足部分转化为饥饿伤害
    const paid = cost < c.energy ? cost : c.energy;
    c.energy -= paid;
    c.energySpent += paid;
    this.env.addNutrient(c.x, c.y, paid);
    if (paid < cost) {
      c.health -= ph.maxHealth * 0.004 + (cost - paid) * 5;
      c.dmgCause = 'starvation';
    }
  }

  private die(c: Creature, cause: DeathCause): void {
    c.alive = false;
    const matter = Math.max(0, c.energy) + c.ph.structure;
    if (matter > 0.01) this.corpses.add(c.x, c.y, matter, c.ph.radius, c.genome.t[T.HUE], c.speciesId);
    this.byId.delete(c.id);
    this.totalDeaths++; this.winDeaths++;
    this.deathsByCause[cause] = (this.deathsByCause[cause] ?? 0) + 1;
    this.winCause[cause] = (this.winCause[cause] ?? 0) + 1;
    this.winAgeAtDeath += c.age; this.winAgeN++;
    this.species.onDeath(c.speciesId, cause, this.tick);
    if (cause === 'predation') {
      const killer = this.byId.get(c.lastAttacker);
      if (killer) {
        killer.kills++;
        this.checkRecord('mostKills', killer.kills, killer);
        const dk = dietClass(killer.genome.t[T.DIET], killer.plantEaten, killer.meatEaten, killer.corpseEaten);
        const dv = dietClass(c.genome.t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten);
        this.dietPredation[dk * 4 + dv]++;
      }
      const ks = this.species.map.get(c.lastAttackerSpecies);
      if (ks) ks.kills++;
      const key = c.lastAttackerSpecies + '>' + c.speciesId;
      this.predation.set(key, (this.predation.get(key) ?? 0) + 1);
      if (this.predation.size > 800) this.prunePredation();
      this.totalKills++; this.winKills++;
      if (!this.milestones.firstPredation) {
        this.milestones.firstPredation = this.tick;
        const kn = ks ? ks.name : '未知物种';
        const vn = this.species.map.get(c.speciesId)?.name ?? '未知物种';
        this.addEvent({ tick: this.tick, type: 'firstPredation', title: '第一次成功捕食', text: `${kn} 的个体 #${c.lastAttacker} 攻击并杀死了 ${vn} 的个体 #${c.id}。这是世界上第一次由攻击导致的死亡。`, importance: 3, x: c.x, y: c.y, speciesId: c.lastAttackerSpecies });
      }
    }
    this.checkRecord('oldest', c.age, c);
    this.storeDeadRecord(c, cause);
  }

  private updateCorpses(): void {
    const k = this.corpses;
    for (let i = k.n - 1; i >= 0; i--) {
      k.age[i]++;
      const ci = this.terrain.cellIndex(k.x[i], k.y[i]);
      const rate = this.terrain.isWater[ci] ? 0.0012 : 0.0008;
      let d = k.e[i] * rate + 0.003;
      if (d > k.e[i] || k.e[i] < 0.05) d = k.e[i];
      k.e[i] -= d;
      this.env.nutrients[ci] += d;
      if (k.e[i] <= 0) k.remove(i);
    }
  }

  /* ───────────────────────── 灾害 ───────────────────────── */

  private naturalDisasters(): void {
    if (this.tick % 200 !== 0 || this.params.disasterFrequency <= 0) return;
    if (this.rng.next() > 0.018 * this.params.disasterFrequency) return;
    const season = this.env.season;
    const opts: [DisasterType, number][] = [
      ['wildfire', season === 1 || season === 2 ? 3 : 1], ['coldSnap', season === 3 ? 3 : 0.7], ['heatWave', season === 1 ? 3 : 0.5],
      ['drought', 1.2], ['plague', this.creatures.length > 150 ? 1.2 : 0], ['storm', 2], ['meteor', 0.25], ['iceAge', 0.08],
    ];
    let sum = 0; for (const [, w] of opts) sum += w;
    let r = this.rng.next() * sum;
    let type: DisasterType = 'storm';
    for (const [t, w] of opts) { r -= w; if (r <= 0) { type = t; break; } }
    let x = this.rng.next() * this.cfg.width, y = this.rng.next() * this.cfg.height;
    if (type === 'plague' && this.creatures.length > 0) { const c = this.creatures[this.rng.int(this.creatures.length)]; x = c.x; y = c.y; }
    if (type === 'wildfire') {
      // 在干燥陆地植被处起火
      let found = false;
      for (let k = 0; k < 40; k++) {
        if (this.plants.n === 0) break;
        const j = this.rng.int(this.plants.n);
        const ci = this.terrain.cellIndex(this.plants.x[j], this.plants.y[j]);
        if (!this.terrain.isWater[ci] && this.env.moisture[ci] < 0.45) { x = this.plants.x[j]; y = this.plants.y[j]; found = true; break; }
      }
      if (!found) return;
    }
    this.triggerDisaster(type, x, y, 0, false);
  }

  triggerDisaster(type: DisasterType, x: number, y: number, radius: number, manual: boolean): Disaster {
    const rng = this.rng;
    const presets: Record<DisasterType, { r: number; dur: number; int: number }> = {
      wildfire: { r: 180 + rng.next() * 250, dur: 500, int: 1 },
      coldSnap: { r: 500 + rng.next() * 600, dur: 1500 + rng.int(1500), int: 14 + rng.next() * 8 },
      heatWave: { r: 500 + rng.next() * 600, dur: 1500 + rng.int(1500), int: 12 + rng.next() * 6 },
      drought: { r: 0, dur: 6000 + rng.int(8000), int: 1 },
      plague: { r: 160, dur: 1200, int: 1 },
      meteor: { r: 120 + rng.next() * 160, dur: 400, int: 1 },
      iceAge: { r: 0, dur: 20000 + rng.int(20000), int: 10 + rng.next() * 6 },
      storm: { r: 400 + rng.next() * 300, dur: 2500, int: 1 },
    };
    const p = presets[type];
    const d: Disaster = { id: this.env.nextDisasterId++, type, x, y, r: type === 'wildfire' ? 20 : (radius || p.r), maxR: radius || p.r, start: this.tick, duration: p.dur, intensity: p.int, manual };
    this.env.disasters.push(d);
    if (type === 'storm') this.env.storms.push({ x, y, r: d.maxR, vx: this.env.windX, vy: this.env.windY, intensity: 1, life: 0, maxLife: p.dur });
    if (type === 'meteor') this.meteorImpact(x, y, d.maxR);
    if (type === 'plague') {
      for (const c of this.creatures) if ((c.x - x) ** 2 + (c.y - y) ** 2 < d.maxR * d.maxR && c.immunity <= 0) c.infected = 600 + rng.int(900);
    }
    const where = d.maxR > 0 && type !== 'drought' && type !== 'iceAge' ? `于 (${Math.round(x)}, ${Math.round(y)}) 附近` : '在全球范围';
    const desc: Record<DisasterType, string> = {
      wildfire: '野火在干燥的植被中蔓延', coldSnap: `气温骤降约 ${p.int.toFixed(0)}℃`, heatWave: `气温骤升约 ${p.int.toFixed(0)}℃`,
      drought: '降雨大幅减少，土地逐渐干涸', plague: '一种传染病开始在密集种群中传播', meteor: '陨石撞击地表，形成撞击坑',
      iceAge: `全球气温缓慢下降约 ${p.int.toFixed(0)}℃，持续很长时间`, storm: '强烈风暴带来暴雨并遮蔽阳光',
    };
    this.addEvent({
      tick: this.tick, type: manual ? 'intervention' : 'disaster', title: (manual ? '【人为】' : '') + DISASTER_NAMES[type],
      text: `${where}${desc[type]}${manual ? '（上帝模式干预）' : ''}。`, importance: type === 'meteor' || type === 'iceAge' ? 3 : 2, x, y,
    });
    this.fx.push({ type, x, y, r: d.maxR, tick: this.tick });
    return d;
  }

  private meteorImpact(x: number, y: number, r: number): void {
    const kill = r * 0.8;
    for (const c of this.creatures) {
      const d2 = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d2 < kill * kill) { c.health = 0; c.dmgCause = 'meteor'; }
      else if (d2 < (r * 1.6) ** 2) { c.health -= c.ph.maxHealth * 0.5; c.dmgCause = 'meteor'; }
    }
    for (let i = this.plants.n - 1; i >= 0; i--) {
      if ((this.plants.x[i] - x) ** 2 + (this.plants.y[i] - y) ** 2 < r * r) {
        this.env.addNutrient(this.plants.x[i], this.plants.y[i], this.plants.e[i]);
        this.plants.remove(i);
      }
    }
    this.plantGridDirty = true;
    this.terrain.applyCrater(x, y, r);
  }

  private applyDisasters(): void {
    for (const d of this.env.disasters) {
      if (d.type !== 'wildfire') continue;
      const age = this.tick - d.start;
      d.r = Math.min(d.maxR, 20 + (d.maxR - 20) * Math.min(1, age / (d.duration * 0.5)));
      if (this.tick % 5 !== 0) continue;
      const r2 = d.r * d.r;
      let burned = false;
      for (let i = this.plants.n - 1; i >= 0; i--) {
        const dx = this.plants.x[i] - d.x, dy = this.plants.y[i] - d.y;
        if (dx * dx + dy * dy > r2) continue;
        const ci = this.terrain.cellIndex(this.plants.x[i], this.plants.y[i]);
        if (this.terrain.isWater[ci] || this.rng.next() > 0.25) continue;
        this.env.nutrients[ci] += this.plants.e[i];
        this.plants.remove(i);
        burned = true;
      }
      if (burned) this.plantGridDirty = true;
      for (const c of this.creatures) {
        const dx = c.x - d.x, dy = c.y - d.y;
        if (dx * dx + dy * dy < r2 && !c.inWater) { c.health -= c.ph.maxHealth * 0.03; c.dmgCause = 'fire'; c.damage += 0.2; }
      }
    }
  }

  /* ───────────────────────── 物种与事件 ───────────────────────── */

  private onNewSpecies(): void {
    const list = this.species.newSpecies.splice(0);
    for (const s of list) {
      if (s.artificial) continue;
      const parent = this.species.map.get(s.parentId);
      if (!this.milestones.firstSpeciation) {
        this.milestones.firstSpeciation = this.tick;
        this.addEvent({ tick: this.tick, type: 'firstSpeciation', title: '第一个新物种诞生', text: `${s.name} 从 ${parent?.name ?? '原始物种'} 中分化出来，遗传距离超过物种阈值。这是世界上第一次物种分化。`, importance: 3, speciesId: s.id });
      } else {
        this.addEvent({ tick: this.tick, type: 'speciation', title: '物种分化', text: `${s.name} 从 ${parent?.name ?? '未知祖先'} 分化。`, importance: 1, speciesId: s.id });
      }
      const created = this.species.nextId - 1 - this.cfg.founders;
      for (const m of [10, 50, 100, 500, 1000, 5000, 10000]) {
        if (created === m) this.addEvent({ tick: this.tick, type: 'milestone', title: `累计分化出 ${m} 个物种`, text: `自世界诞生以来，已有 ${m} 个新物种分化出现。`, importance: 2 });
      }
      // 显著新形态
      if (s.rep && this.tick - this.lastMorphTick > 1500) {
        let minD = Infinity;
        for (const o of this.species.map.values()) {
          if (o === s || !o.rep || o.extinctTick !== null) continue;
          const d = morphDistance(s.rep, o.rep);
          if (d < minD) minD = d;
        }
        if (minD > 1.4 && minD !== Infinity) {
          this.lastMorphTick = this.tick;
          const ph = computePhenotype(s.rep);
          this.addEvent({ tick: this.tick, type: 'newMorph', title: '出现显著不同的新形态', text: `${s.name} 的身体形态与所有现存物种差异显著（形态距离 ${minD.toFixed(2)}）：半径 ${ph.radius.toFixed(1)}、甲壳 ${s.rep.t[T.ARMOR].toFixed(2)}、颚力 ${s.rep.t[T.JAW].toFixed(2)}、食性 ${s.rep.t[T.DIET].toFixed(2)}、水生 ${s.rep.t[T.AQUATIC].toFixed(2)}。`, importance: 2, speciesId: s.id });
        }
      }
    }
  }

  private onExtinctions(): void {
    const list = this.species.extinctList.splice(0);
    for (const s of list) {
      if (s.count > 0) continue;
      const cause = this.extinctionCause(s);
      s.extinctionCause = cause;
      this.recentExtinctions.push(this.tick);
      const life = this.tick - s.bornTick;
      if (!this.milestones.firstExtinction) {
        this.milestones.firstExtinction = this.tick;
        this.addEvent({ tick: this.tick, type: 'firstExtinction', title: '第一个物种灭绝', text: `${s.name} 灭绝，存续 ${life} tick，峰值数量 ${s.peak}。${cause}`, importance: 3, speciesId: s.id });
      } else {
        this.addEvent({ tick: this.tick, type: 'extinction', title: '物种灭绝', text: `${s.name} 灭绝（存续 ${life} tick，峰值 ${s.peak}）。${cause}`, importance: s.peak >= 50 ? 2 : 1, speciesId: s.id });
      }
    }
    this.recentExtinctions = this.recentExtinctions.filter((t) => this.tick - t < 4000);
    const alive = this.species.aliveCount;
    if (this.recentExtinctions.length >= Math.max(4, Math.ceil((alive + this.recentExtinctions.length) * 0.4)) && this.tick - this.lastMassExtTick > 8000) {
      this.lastMassExtTick = this.tick;
      this.addEvent({ tick: this.tick, type: 'massExtinction', title: '物种大灭绝', text: `在最近 4000 tick 内有 ${this.recentExtinctions.length} 个物种灭绝，现存物种仅剩 ${alive} 个。${this.contextSummary()}`, importance: 3 });
    }
  }

  /** 根据最后一批死亡记录与当时环境推断灭绝的可能原因（明确标注为推测） */
  private extinctionCause(s: Species): string {
    const counts: Record<string, number> = {};
    for (const c of s.recentDeaths) counts[c] = (counts[c] ?? 0) + 1;
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const n = s.recentDeaths.length;
    if (n === 0) return '';
    const parts = entries.slice(0, 3).map(([k, v]) => `${DEATH_CAUSE_NAMES[k as DeathCause]} ${Math.round(v / n * 100)}%`);
    return `最后 ${n} 次死亡原因：${parts.join('，')}。${this.contextSummary()}`;
  }

  private contextSummary(): string {
    const ds = this.env.disasters.map((d) => DISASTER_NAMES[d.type]);
    const bits: string[] = [];
    if (ds.length) bits.push(`当时正在发生：${[...new Set(ds)].join('、')}`);
    if (this.env.rainIndex < 0.45) bits.push('降雨偏少');
    if (this.globalTemp < -8) bits.push('气候寒冷');
    if (this.globalTemp > 10) bits.push('气候炎热');
    return bits.length ? `（环境背景：${bits.join('；')}）` : '';
  }

  private lastDeathSummary(): string {
    const top = Object.entries(this.winCause).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${DEATH_CAUSE_NAMES[k as DeathCause]}×${v}`);
    return top.length ? `最近死亡原因：${top.join('，')}。${this.contextSummary()}` : '';
  }

  private refreshSpeciesReps(): void {
    // 用水塘抽样为每个物种挑一个现存成员作为新的代表基因组（确定性）
    const pick = new Map<number, { c: Creature; n: number }>();
    for (const c of this.creatures) {
      const e = pick.get(c.speciesId);
      if (!e) pick.set(c.speciesId, { c, n: 1 });
      else { e.n++; if (this.rng.next() < 1 / e.n) e.c = c; }
    }
    for (const [sid, e] of pick) {
      const s = this.species.map.get(sid);
      if (s) s.rep = cloneGenome(e.c.genome);
    }
  }

  private recover(): void {
    const n = Math.max(10, Math.floor(this.cfg.initialCreatures * 0.2));
    const g0 = randomGenome(this.rng, this.reg);
    const sp = this.species.create(g0, 0, this.tick, true);
    const home = this.findHabitat(g0);
    let added = 0;
    for (let i = 0; i < n; i++) {
      const g = cloneGenome(g0);
      mutate(g, this.rng, this.reg, 0.5);
      const ph = computePhenotype(g);
      const x = Math.max(10, Math.min(this.cfg.width - 10, home.x + this.rng.gauss() * 120));
      const y = Math.max(10, Math.min(this.cfg.height - 10, home.y + this.rng.gauss() * 120));
      const c = this.spawnCreature(g, x, y, 0, 0, 0, 0, sp.id, 0.6);
      c.artificial = true;
      this.matterExternal += c.energy + ph.structure;
      added++;
    }
    this.addEvent({ tick: this.tick, type: 'recovery', title: '生态恢复投放', text: `生态恢复选项已开启：种群低于 ${this.params.recoveryThreshold}，投放了 ${added} 个新的原始生命（${sp.name}）。此为人为干预。`, importance: 2 });
  }

  /* ───────────────────────── 统计采样 ───────────────────────── */

  private sampleRow = new Float64Array(NK);

  private sample(): void {
    const row = this.sampleRow;
    row.fill(0);
    const cs = this.creatures;
    const n = cs.length;
    row[SK.tick] = this.tick;
    row[SK.pop] = n;
    row[SK.species] = this.species.aliveCount;
    row[SK.plants] = this.plants.n;
    row[SK.plantMatter] = this.plants.totalEnergy();
    row[SK.corpseMatter] = this.corpses.totalEnergy();
    row[SK.nutrients] = this.env.totalNutrients();
    let cm = 0, size = 0, speed = 0, life = 0, hid = 0, con = 0, gained = 0, spent = 0, maxGen = 0, gen = 0;
    let mut = 0, aq = 0, arm = 0, jaw = 0, diet = 0, view = 0, sex = 0, mem = 0, social = 0;
    const dc = [0, 0, 0, 0];
    for (const c of cs) {
      cm += c.energy + c.ph.structure;
      size += c.ph.radius; speed += c.maxSpeed(); life += c.ph.lifespan;
      hid += c.brain.hidden; con += c.brain.enabledConns;
      gained += c.energyGained; spent += c.energySpent;
      c.energyGained *= 0.5; c.energySpent *= 0.5;
      if (c.generation > maxGen) maxGen = c.generation;
      gen += c.generation;
      const t = c.genome.t;
      mut += t[T.MUTATION]; aq += t[T.AQUATIC]; arm += t[T.ARMOR]; jaw += t[T.JAW]; diet += t[T.DIET];
      view += c.ph.viewRange; sex += t[T.SEXUALITY]; mem += c.ph.memorySlots;
      social += c.socialSamples ? c.socialSum / c.socialSamples : 0;
      dc[dietClass(t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten)]++;
      const db = Math.min(9, Math.floor(t[T.DIET] * 10));
      row[SK.diet0 + db]++;
      const sb = Math.min(9, Math.floor(t[T.SIZE] * 10));
      row[SK.size0 + sb]++;
    }
    const inv = n > 0 ? 1 / n : 0;
    row[SK.creatureMatter] = cm;
    row[SK.avgSize] = size * inv; row[SK.avgSpeed] = speed * inv * 30; row[SK.avgLifespan] = life * inv;
    row[SK.avgAgeAtDeath] = this.winAgeN ? this.winAgeAtDeath / this.winAgeN : 0;
    row[SK.avgBrainHidden] = hid * inv; row[SK.avgBrainConns] = con * inv;
    row[SK.efficiency] = spent > 0 ? gained / spent : 0;
    row[SK.herb] = dc[0]; row[SK.carn] = dc[1]; row[SK.omni] = dc[2]; row[SK.scav] = dc[3];
    row[SK.births] = this.winBirths; row[SK.deaths] = this.winDeaths;
    for (const cause of DEATH_CAUSES) row[SK[('d_' + cause) as 'd_starvation']] = this.winCause[cause] ?? 0;
    row[SK.temp] = this.globalTemp;
    row[SK.rain] = this.env.rainIndex;
    // Shannon 多样性
    let H = 0;
    const counts: Record<number, number> = {};
    const alive = this.species.alive();
    for (const s of alive) { if (n > 0 && s.count > 0) { const p = s.count / n; H -= p * Math.log(p); } }
    row[SK.diversity] = H;
    row[SK.maxGen] = maxGen; row[SK.avgGen] = gen * inv;
    row[SK.avgMutation] = mut * inv; row[SK.avgAquatic] = aq * inv; row[SK.avgArmor] = arm * inv; row[SK.avgJaw] = jaw * inv;
    row[SK.avgDiet] = diet * inv; row[SK.avgView] = view * inv; row[SK.avgSexuality] = sex * inv; row[SK.avgMemory] = mem * inv;
    row[SK.social] = social * inv;
    row[SK.kills] = this.winKills;
    row[SK.matterTotal] = row[SK.plantMatter] + row[SK.corpseMatter] + row[SK.nutrients] + cm;
    this.series.push(row);
    // 各物种数量（前 16 个）
    alive.sort((a, b) => b.count - a.count);
    for (let i = 0; i < alive.length && i < 16; i++) counts[alive[i].id] = alive[i].count;
    this.speciesSeries.push(this.tick, counts);
    // 物种性状均值（前 40 个物种）
    if (this.tick % (this.params.sampleInterval * 10) === 0) this.updateSpeciesTraits();
    this.winBirths = 0; this.winDeaths = 0; this.winCause = {}; this.winAgeAtDeath = 0; this.winAgeN = 0; this.winKills = 0;
    this.detectPopulationEvents(n, alive);
  }

  updateSpeciesTraits(): void {
    const acc = new Map<number, { n: number; size: number; speed: number; diet: number; aq: number; arm: number; jaw: number; brain: number; social: number }>();
    for (const c of this.creatures) {
      let a = acc.get(c.speciesId);
      if (!a) { a = { n: 0, size: 0, speed: 0, diet: 0, aq: 0, arm: 0, jaw: 0, brain: 0, social: 0 }; acc.set(c.speciesId, a); }
      a.n++; a.size += c.ph.radius; a.speed += c.maxSpeed() * 30; a.diet += c.genome.t[T.DIET]; a.aq += c.genome.t[T.AQUATIC];
      a.arm += c.genome.t[T.ARMOR]; a.jaw += c.genome.t[T.JAW]; a.brain += c.brain.hidden; a.social += c.socialSamples ? c.socialSum / c.socialSamples : 0;
    }
    for (const [id, a] of acc) {
      const s = this.species.map.get(id);
      if (!s) continue;
      s.traits = { size: a.size / a.n, speed: a.speed / a.n, diet: a.diet / a.n, aquatic: a.aq / a.n, armor: a.arm / a.n, jaw: a.jaw / a.n, brain: a.brain / a.n, social: a.social / a.n };
    }
  }

  private detectPopulationEvents(n: number, aliveSorted: Species[]): void {
    const tick = this.tick;
    // 历史最高
    if (n > this.popRecord) {
      if (n > this.popRecord * 1.15 && tick - this.popRecordTick > 6000 && tick > 2000) {
        this.addEvent({ tick, type: 'popRecord', title: '种群数量创历史新高', text: `生物总数达到 ${n}，超过此前最高纪录 ${this.popRecord}。`, importance: 2 });
        this.popRecordTick = tick;
      }
      this.popRecord = n;
    }
    // 生态危机：较近期峰值下降 45% 以上
    this.recentPops.push(n);
    if (this.recentPops.length > 50) this.recentPops.shift();
    const peak = Math.max(...this.recentPops);
    if (peak >= 60 && n < peak * 0.55 && tick - this.lastCrisisTick > 8000) {
      this.lastCrisisTick = tick;
      this.addEvent({ tick, type: 'crisis', title: '大规模生态危机', text: `生物总数在短期内从 ${peak} 降至 ${n}（下降 ${Math.round((1 - n / peak) * 100)}%）。${this.lastDeathSummary()}`, importance: 3 });
    }
    // 优势物种更替
    const top = aliveSorted[0];
    if (top) {
      if (top.id !== this.dominantId) {
        if (top.id === this.dominantCandidate) this.dominantStreak++; else { this.dominantCandidate = top.id; this.dominantStreak = 1; }
        const cur = this.species.map.get(this.dominantId);
        if (this.dominantStreak >= 5 && (!cur || cur.count === 0 || top.count > cur.count * 1.2)) {
          const old = cur ? cur.name : '无';
          this.dominantId = top.id;
          if (tick > 1000) this.addEvent({ tick, type: 'dominance', title: '优势物种更替', text: `${top.name}（${top.count} 个体，${dietName(top.traits.diet)}）取代 ${old} 成为数量最多的物种。`, importance: 2, speciesId: top.id });
        }
      } else this.dominantStreak = 0;
    }
  }

  /* ───────────────────────── 记录 ───────────────────────── */

  private onBirthRecord(child: Creature, a: Creature, b: Creature | null): void {
    this.totalBirths++; this.winBirths++;
    this.lineageBirths.set(child.lineage, (this.lineageBirths.get(child.lineage) ?? 0) + 1);
    this.checkRecord('largest', child.ph.radius, child);
    this.checkRecord('fastest', child.maxSpeed() * 30, child);
    this.checkRecord('biggestBrain', child.brain.hidden + child.brain.enabledConns * 0.1, child);
    const ra = this.deadRecords.get(a.id); if (ra) ra.children.push(child.id);
    if (b) { const rb = this.deadRecords.get(b.id); if (rb) rb.children.push(child.id); }
  }

  private checkRecord(key: keyof World['records'], value: number, c: Creature): void {
    const r = this.records[key];
    if (!r || value > r.value) {
      const s = this.species.map.get(c.speciesId);
      this.records[key] = { value, id: c.id, speciesId: c.speciesId, speciesName: s?.name ?? '', tick: this.tick, name: c.name };
    }
  }

  private storeDeadRecord(c: Creature, cause: DeathCause): void {
    const rec: CreatureRecord = {
      id: c.id, parentA: c.parentA, parentB: c.parentB, speciesId: c.speciesId, generation: c.generation,
      birthTick: c.birthTick, deathTick: this.tick, cause, children: [], lineage: c.lineage,
      radius: c.ph.radius, hue: c.genome.t[T.HUE], name: c.name, kills: c.kills, age: c.age,
    };
    this.deadRecords.set(c.id, rec);
    this.deadQueue.push(c.id);
    while (this.deadQueue.length > this.deadRecordCap) {
      const old = this.deadQueue.shift()!;
      this.deadRecords.delete(old);
    }
  }

  private prunePredation(): void {
    const arr = [...this.predation.entries()].sort((a, b) => b[1] - a[1]).slice(0, 400);
    this.predation = new Map(arr);
  }

  addEvent(e: WorldEvent): void { this.events.add(e); }

  /* ───────────────────────── 查询 ───────────────────────── */

  totalMatter(): number {
    let cm = 0;
    for (const c of this.creatures) cm += c.energy + c.ph.structure;
    for (const c of this.newborns) cm += c.energy + c.ph.structure;
    return this.env.totalNutrients() + this.plants.totalEnergy() + this.corpses.totalEnergy() + cm;
  }

  matterAudit(): { total: number; expected: number; drift: number } {
    const total = this.totalMatter();
    const expected = this.matterInitial + this.matterExternal;
    return { total, expected, drift: (total - expected) / Math.max(1, expected) };
  }

  summary(): WorldSummary {
    const cs = this.creatures;
    const n = cs.length || 1;
    let size = 0, speed = 0, brain = 0, conns = 0, life = 0, diet = 0, aq = 0, gen = 0, maxGen = 0;
    const dd = [0, 0, 0, 0];
    for (const c of cs) {
      size += c.ph.radius; speed += c.maxSpeed() * 30; brain += c.brain.hidden; conns += c.brain.enabledConns; life += c.ph.lifespan;
      diet += c.genome.t[T.DIET]; aq += c.genome.t[T.AQUATIC]; gen += c.generation; if (c.generation > maxGen) maxGen = c.generation;
      dd[dietClass(c.genome.t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten)]++;
    }
    const alive = this.species.alive().sort((a, b) => b.count - a.count);
    return {
      tick: this.tick, pop: cs.length, species: this.species.aliveCount, plants: this.plants.n,
      avgSize: size / n, avgSpeed: speed / n, avgBrain: brain / n, avgConns: conns / n, avgLifespan: life / n,
      avgDiet: diet / n, avgAquatic: aq / n, avgGen: gen / n, maxGen, diet: dd,
      dominant: alive[0] ? { id: alive[0].id, name: alive[0].name, count: alive[0].count } : null,
      temp: this.globalTemp, totalBirths: this.totalBirths, totalDeaths: this.totalDeaths,
    };
  }

  /** 家族关系：祖先（向上若干代）与后代 */
  family(id: number, upDepth = 5, downDepth = 3): { nodes: any[]; edges: [number, number][] } {
    const nodes = new Map<number, any>();
    const edges: [number, number][] = [];
    const info = (cid: number): any => {
      const c = this.byId.get(cid);
      if (c) return { id: cid, alive: true, speciesId: c.speciesId, generation: c.generation, name: c.name, hue: c.genome.t[T.HUE], radius: c.ph.radius, children: c.children, parentA: c.parentA, parentB: c.parentB };
      const r = this.deadRecords.get(cid);
      if (r) return { id: cid, alive: false, speciesId: r.speciesId, generation: r.generation, name: r.name, hue: r.hue, radius: r.radius, children: r.children.length, parentA: r.parentA, parentB: r.parentB, cause: r.cause };
      return null;
    };
    const up = (cid: number, d: number) => {
      const i = info(cid);
      if (!i || nodes.has(cid)) return;
      nodes.set(cid, i);
      if (d <= 0) return;
      for (const p of [i.parentA, i.parentB]) if (p) { if (info(p)) { edges.push([p, cid]); up(p, d - 1); } }
    };
    up(id, upDepth);
    // 后代：遍历现存与档案中的子代
    const childIndex = new Map<number, number[]>();
    const addChild = (p: number, ch: number) => { if (!p) return; let a = childIndex.get(p); if (!a) { a = []; childIndex.set(p, a); } a.push(ch); };
    for (const c of this.creatures) { addChild(c.parentA, c.id); addChild(c.parentB, c.id); }
    for (const r of this.deadRecords.values()) { addChild(r.parentA, r.id); addChild(r.parentB, r.id); }
    const down = (cid: number, d: number) => {
      if (d <= 0) return;
      const kids = childIndex.get(cid) ?? [];
      for (const k of kids.slice(0, 24)) {
        const i = info(k);
        if (!i) continue;
        if (!nodes.has(k)) nodes.set(k, i);
        edges.push([cid, k]);
        down(k, d - 1);
      }
    };
    down(id, downDepth);
    return { nodes: [...nodes.values()], edges };
  }

  /* ───────────────────────── 上帝模式 ───────────────────────── */

  intervention(title: string, text: string, x?: number, y?: number): void {
    this.addEvent({ tick: this.tick, type: 'intervention', title: '【人为】' + title, text: text + '（上帝模式干预）', importance: 2, x, y });
  }

  godDropFood(x: number, y: number, radius: number, count: number): number {
    let added = 0;
    for (let i = 0; i < count; i++) {
      const a = this.rng.next() * TWO_PI, d = Math.sqrt(this.rng.next()) * radius;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      if (px < 0 || py < 0 || px >= this.cfg.width || py >= this.cfg.height) continue;
      const ci = this.terrain.cellIndex(px, py);
      if (this.terrain.obstacle[ci]) continue;
      const type = plantTypeForBiome(this.terrain.biome[ci]);
      const e = PLANT_TYPES[type].maxE;
      if (this.plants.add(px, py, e, type) >= 0) { this.matterExternal += e; added++; }
    }
    this.plantGridDirty = true;
    this.intervention('投放食物', `在 (${Math.round(x)}, ${Math.round(y)}) 半径 ${Math.round(radius)} 内投放了 ${added} 株植物`, x, y);
    return added;
  }

  godSpawn(x: number, y: number, genome: Genome | null, count: number, label = '创造生物'): Creature[] {
    const out: Creature[] = [];
    const g0 = genome ? cloneGenome(genome) : randomGenome(this.rng, this.reg);
    this.registerGenomeInnovations(g0);
    let sp: Species | null = null;
    for (const s of this.species.alive()) if (s.rep && geneticDistance(g0, s.rep) < this.params.speciesThreshold) { sp = s; break; }
    if (!sp) sp = this.species.create(g0, 0, this.tick, true);
    for (let i = 0; i < count; i++) {
      const g = cloneGenome(g0);
      const px = Math.max(10, Math.min(this.cfg.width - 10, x + (count > 1 ? this.rng.gauss() * 30 : 0)));
      const py = Math.max(10, Math.min(this.cfg.height - 10, y + (count > 1 ? this.rng.gauss() * 30 : 0)));
      const c = this.spawnCreature(g, px, py, 0, 0, 0, 0, sp.id, 0.7);
      c.age = c.ph.maturity;
      c.artificial = true;
      this.matterExternal += c.energy + c.ph.structure;
      out.push(c);
    }
    this.species.newSpecies.length = 0;
    this.intervention(label, `在 (${Math.round(x)}, ${Math.round(y)}) 放入 ${count} 个生物（${sp.name}）`, x, y);
    return out;
  }

  /** 导入的基因组可能来自其他世界：确保其连接在本世界的创新号表中登记 */
  private registerGenomeInnovations(g: Genome): void {
    for (const c of g.conns) {
      const k = c.from + '>' + c.to;
      if (!this.reg.conn.has(k)) { this.reg.conn.set(k, c.inn); if (c.inn >= this.reg.nextInn) this.reg.nextInn = c.inn + 1; }
      else c.inn = this.reg.conn.get(k)!;
    }
    for (const n of g.nodes) if (n.id >= this.reg.nextNode) this.reg.nextNode = n.id + 1;
  }

  godClone(id: number, count = 1): Creature[] {
    const c = this.byId.get(id);
    if (!c) return [];
    return this.godSpawn(c.x + 20, c.y + 20, c.genome, count, '克隆生物');
  }

  godEditGenome(id: number, traits: Record<number, number>, parts?: { k: number; pos: number; size: number }[]): boolean {
    const c = this.byId.get(id);
    if (!c) return false;
    const before = c.energy + c.ph.structure;
    const changed: string[] = [];
    for (const [k, v] of Object.entries(traits)) {
      const i = Number(k);
      if (i >= 0 && i < T_COUNT) { c.genome.t[i] = Math.max(0, Math.min(1, v)); changed.push(String(i)); }
    }
    if (parts) c.genome.parts = parts.slice(0, 14).map((p) => ({ k: p.k, pos: p.pos, size: p.size }));
    const prevVal = c.brain.val;
    c.ph = computePhenotype(c.genome);
    c.brain = new Brain(c.genome);
    if (prevVal.length === c.brain.val.length) c.brain.val.set(prevVal);
    if (c.energy > c.ph.maxEnergy) c.energy = c.ph.maxEnergy;
    c.health = Math.min(c.health, c.ph.maxHealth);
    c.artificial = true;
    this.matterExternal += c.energy + c.ph.structure - before;
    this.intervention('编辑基因', `修改了生物 #${id} 的 ${changed.length} 个性状基因${parts ? '与身体部件' : ''}`, c.x, c.y);
    return true;
  }

  godKill(id: number): boolean {
    const c = this.byId.get(id);
    if (!c) return false;
    c.health = 0; c.dmgCause = 'god';
    this.intervention('移除生物', `移除了生物 #${id}`, c.x, c.y);
    return true;
  }

  godSetParam<K extends keyof SimParams>(key: K, value: SimParams[K]): void {
    const old = this.params[key];
    if (old === value) return;
    this.params[key] = value;
    const names: Partial<Record<keyof SimParams, string>> = {
      mutationMultiplier: '全局突变率倍数', sunlight: '光照强度', disasterFrequency: '自然灾害频率', climateOffset: '气候温度偏移',
      rainfall: '降雨倍数', speciesThreshold: '物种判定阈值', recoveryEnabled: '生态恢复选项', recoveryThreshold: '生态恢复阈值',
    };
    this.intervention('修改参数', `${names[key] ?? key}：${fmtParam(old)} → ${fmtParam(value)}`);
  }

  godResourceDensity(factor: number): void {
    const before = this.env.totalNutrients();
    for (let i = 0; i < this.env.nutrients.length; i++) this.env.nutrients[i] *= factor;
    const after = this.env.totalNutrients();
    this.matterExternal += after - before;
    this.intervention('改变资源密度', `土壤与水体营养总量 ×${factor.toFixed(2)}（${Math.round(before)} → ${Math.round(after)}）`);
  }

  godBarrier(x0: number, y0: number, x1: number, y1: number): void {
    this.terrain.applyBarrier(x0, y0, x1, y1, 30);
    this.plantGridDirty = true;
    this.intervention('创建地理隔离', `从 (${Math.round(x0)}, ${Math.round(y0)}) 到 (${Math.round(x1)}, ${Math.round(y1)}) 建造了岩石屏障`, (x0 + x1) / 2, (y0 + y1) / 2);
  }

  /* ───────────────────────── 运行会话（挂机 / 早晨报告） ───────────────────────── */

  startSession(label: string, realNow: number): RunSession {
    const s: RunSession = {
      id: this.sessions.length + 1, label, startReal: realNow, endReal: realNow, startTick: this.tick, endTick: this.tick,
      start: this.summary(), end: null, startBirths: this.totalBirths, startDeaths: this.totalDeaths,
      startSpeciesCreated: this.species.nextId - 1, startExtinctions: this.countExtinct(), activeMs: 0,
    };
    this.sessions.push(s);
    if (this.sessions.length > 50) this.sessions.shift();
    return s;
  }
  updateSession(realNow: number, activeMs: number): void {
    const s = this.sessions[this.sessions.length - 1];
    if (!s) return;
    s.endReal = realNow; s.endTick = this.tick; s.end = this.summary(); s.activeMs = activeMs;
  }
  countExtinct(): number { let n = 0; for (const s of this.species.map.values()) if (s.extinctTick !== null) n++; return n; }

  /* ───────────────────────── 序列化 ───────────────────────── */

  toJSON(): any {
    const p = this.plants, k = this.corpses;
    const plants = { n: p.n, x: f32ToB64(p.x.slice(0, p.n)), y: f32ToB64(p.y.slice(0, p.n)), e: f32ToB64(p.e.slice(0, p.n)), age: f32ToB64(p.age.slice(0, p.n)), type: u8ToB64(p.type.slice(0, p.n)) };
    const corpses = { n: k.n, x: f32ToB64(k.x.slice(0, k.n)), y: f32ToB64(k.y.slice(0, k.n)), e: f32ToB64(k.e.slice(0, k.n)), e0: f32ToB64(k.e0.slice(0, k.n)), size: f32ToB64(k.size.slice(0, k.n)), hue: f32ToB64(k.hue.slice(0, k.n)), age: f32ToB64(k.age.slice(0, k.n)), species: Array.from(k.species.slice(0, k.n)) };
    const creatures = this.creatures.map((c) => serializeCreature(c));
    return {
      format: 'EvoGenesis-World', version: 1,
      cfg: this.cfg, params: this.params, tick: this.tick, rng: this.rng.getState(), nextId: this.nextId,
      terrain: { biome: u8ToB64(this.terrain.biome), elevation: f32ToB64(this.terrain.elevation), version: this.terrain.version },
      env: {
        moisture: f32ToB64(this.env.moisture), nutrients: f32ToB64(this.env.nutrients), climateDrift: this.env.climateDrift,
        rainIndex: this.env.rainIndex, rainTarget: this.env.rainTarget, storms: this.env.storms, disasters: this.env.disasters,
        nextDisasterId: this.env.nextDisasterId, windX: this.env.windX, windY: this.env.windY,
      },
      plants, corpses, creatures,
      reg: this.reg.toJSON(), species: this.species.toJSON(),
      series: this.series.toJSON(), speciesSeries: this.speciesSeries.toJSON(), events: this.events.events, eventsTotal: this.events.total,
      stats: {
        totalBirths: this.totalBirths, totalDeaths: this.totalDeaths, deathsByCause: this.deathsByCause, totalKills: this.totalKills,
        records: this.records, lineageBirths: [...this.lineageBirths], lineageFounderSpecies: [...this.lineageFounderSpecies],
        predation: [...this.predation], dietPredation: this.dietPredation, matterExternal: this.matterExternal, matterInitial: this.matterInitial,
        milestones: this.milestones, dominantId: this.dominantId, dominantCandidate: this.dominantCandidate, dominantStreak: this.dominantStreak,
        popRecord: this.popRecord, popRecordTick: this.popRecordTick, recentPops: this.recentPops, lastCrisisTick: this.lastCrisisTick,
        lastMassExtTick: this.lastMassExtTick, lastMorphTick: this.lastMorphTick, recentExtinctions: this.recentExtinctions, capWarnTick: this.capWarnTick,
        win: [this.winBirths, this.winDeaths, this.winCause, this.winAgeAtDeath, this.winAgeN, this.winKills],
      },
      deadRecords: [...this.deadRecords.values()].slice(-8000),
      sessions: this.sessions,
    };
  }

  static fromJSON(o: any): World {
    if (o.format !== 'EvoGenesis-World') throw new Error('不是有效的 EvoGenesis 世界存档');
    const w = new World(o.cfg, { ...defaultParams(), ...o.params }, { skipPopulate: true });
    w.tick = o.tick; w.rng.setState(o.rng); w.nextId = o.nextId;
    w.terrain.biome.set(b64ToU8(o.terrain.biome));
    w.terrain.elevation.set(b64ToF32(o.terrain.elevation));
    w.terrain.refreshDerived();
    w.terrain.version = o.terrain.version;
    const e = o.env;
    w.env.moisture.set(b64ToF32(e.moisture)); w.env.nutrients.set(b64ToF32(e.nutrients));
    w.env.climateDrift = e.climateDrift; w.env.rainIndex = e.rainIndex; w.env.rainTarget = e.rainTarget;
    w.env.storms = e.storms; w.env.disasters = e.disasters; w.env.nextDisasterId = e.nextDisasterId; w.env.windX = e.windX; w.env.windY = e.windY;
    const p = o.plants;
    const px = b64ToF32(p.x), py = b64ToF32(p.y), pe = b64ToF32(p.e), pa = b64ToF32(p.age), pt = b64ToU8(p.type);
    for (let i = 0; i < p.n; i++) { const j = w.plants.add(px[i], py[i], pe[i], pt[i]); if (j >= 0) w.plants.age[j] = pa[i]; }
    const k = o.corpses;
    const kx = b64ToF32(k.x), ky = b64ToF32(k.y), ke = b64ToF32(k.e), ke0 = b64ToF32(k.e0), ks = b64ToF32(k.size), kh = b64ToF32(k.hue), ka = b64ToF32(k.age);
    for (let i = 0; i < k.n; i++) { const j = w.corpses.add(kx[i], ky[i], ke[i], ks[i], kh[i], k.species[i]); w.corpses.e0[j] = ke0[i]; w.corpses.age[j] = ka[i]; }
    w.reg = InnovationRegistry.fromJSON(o.reg);
    w.species = SpeciesRegistry.fromJSON(o.species);
    for (const cj of o.creatures) { const c = deserializeCreature(cj); w.creatures.push(c); w.byId.set(c.id, c); }
    w.series = CompactSeries.fromJSON(o.series);
    w.speciesSeries = SpeciesSeries.fromJSON(o.speciesSeries);
    w.events.events = o.events; w.events.total = o.eventsTotal ?? o.events.length;
    const s = o.stats;
    w.totalBirths = s.totalBirths; w.totalDeaths = s.totalDeaths; w.deathsByCause = s.deathsByCause; w.totalKills = s.totalKills ?? 0;
    w.records = s.records; w.lineageBirths = new Map(s.lineageBirths); w.lineageFounderSpecies = new Map(s.lineageFounderSpecies ?? []);
    w.predation = new Map(s.predation); w.dietPredation = s.dietPredation;
    w.matterExternal = s.matterExternal; w.matterInitial = s.matterInitial; w.milestones = s.milestones;
    w.dominantId = s.dominantId; w.dominantCandidate = s.dominantCandidate; w.dominantStreak = s.dominantStreak;
    w.popRecord = s.popRecord; w.popRecordTick = s.popRecordTick; w.recentPops = s.recentPops; w.lastCrisisTick = s.lastCrisisTick;
    w.lastMassExtTick = s.lastMassExtTick; w.lastMorphTick = s.lastMorphTick; w.recentExtinctions = s.recentExtinctions; w.capWarnTick = s.capWarnTick;
    [w.winBirths, w.winDeaths, w.winCause, w.winAgeAtDeath, w.winAgeN, w.winKills] = s.win;
    for (const r of o.deadRecords ?? []) { w.deadRecords.set(r.id, r); w.deadQueue.push(r.id); }
    w.sessions = o.sessions ?? [];
    w.env.lastTick = w.tick;
    w.plantGridDirty = true;
    return w;
  }

  /** 状态哈希（用于确定性与存档恢复测试） */
  stateHash(): string {
    let h = 2166136261 >>> 0;
    const mix = (v: number) => { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; };
    mix(this.tick); mix(this.creatures.length); mix(this.plants.n); mix(this.corpses.n);
    for (const c of this.creatures) { mix(c.id); mix(c.x); mix(c.y); mix(c.energy); mix(c.health); mix(c.heading); }
    for (let i = 0; i < this.plants.n; i += 7) mix(this.plants.e[i]);
    return h.toString(16);
  }
}

function fmtParam(v: unknown): string { return typeof v === 'number' ? (Math.round(v * 100) / 100).toString() : typeof v === 'boolean' ? (v ? '开' : '关') : String(v); }
export function dietName(d: number): string { return d < 0.35 ? '偏植食' : d > 0.65 ? '偏肉食' : '杂食'; }


function now(): number { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }

export function serializeCreature(c: Creature): any {
  return {
    id: c.id, g: genomeToJSON(c.genome), x: c.x, y: c.y, vx: c.vx, vy: c.vy, h: c.heading, e: c.energy, hp: c.health, age: c.age,
    gen: c.generation, pa: c.parentA, pb: c.parentB, sp: c.speciesId, lin: c.lineage, bt: c.birthTick, ch: c.children,
    cd: c.cooldown, acd: c.attackCooldown, dmg: c.damage, sig: c.signal, inf: c.infected, imm: c.immunity,
    out: Array.from(c.outputs), bv: Array.from(c.brain.val), st: [c.plantEaten, c.meatEaten, c.corpseEaten, c.energyGained, c.energySpent, c.kills, c.distance, c.socialSum, c.socialSamples],
    la: c.lastAttacker, las: c.lastAttackerSpecies, ldt: c.lastDamageTick, dc: c.dmgCause, sp2: c.speed, iw: c.inWater ? 1 : 0, an: c.anim,
    name: c.name, fav: c.favorite ? 1 : 0, art: c.artificial ? 1 : 0, mc: c.moveCost,
  };
}

export function deserializeCreature(j: any): Creature {
  const g = genomeFromJSON(j.g as GenomeJSON);
  const c = new Creature(j.id, g, j.x, j.y, j.h, j.e, j.gen, j.pa, j.pb, j.lin, j.bt);
  c.vx = j.vx; c.vy = j.vy; c.health = j.hp; c.age = j.age; c.speciesId = j.sp; c.children = j.ch;
  c.cooldown = j.cd; c.attackCooldown = j.acd; c.damage = j.dmg; c.signal = j.sig; c.infected = j.inf; c.immunity = j.imm;
  c.outputs.set(j.out);
  if (j.bv && j.bv.length === c.brain.val.length) c.brain.val.set(j.bv);
  [c.plantEaten, c.meatEaten, c.corpseEaten, c.energyGained, c.energySpent, c.kills, c.distance, c.socialSum, c.socialSamples] = j.st;
  c.lastAttacker = j.la; c.lastAttackerSpecies = j.las; c.lastDamageTick = j.ldt; c.dmgCause = j.dc;
  c.speed = j.sp2 ?? 0; c.inWater = j.iw === 1; c.anim = j.an ?? 0;
  c.name = j.name ?? ''; c.favorite = j.fav === 1; c.artificial = j.art === 1; c.moveCost = j.mc ?? 0;
  return c;
}

export { BIOME_NAMES, genomeToJSON, genomeFromJSON };
