import type { SimParams } from './config';
import type { Environment } from './environment';
import { RNG } from './rng';
import { Biome, BIOME_FERTILITY, Terrain } from './terrain';

/** 植物类型 */
export const PLANT_TYPES = [
  { name: '草', maxE: 11, rate: 0.016, seedDist: 28, life: 7000 },
  { name: '浆果灌木', maxE: 28, rate: 0.025, seedDist: 42, life: 22000 },
  { name: '藻类', maxE: 8, rate: 0.018, seedDist: 38, life: 4500 },
  { name: '仙人掌', maxE: 18, rate: 0.006, seedDist: 34, life: 26000 },
  { name: '苔藓', maxE: 6, rate: 0.009, seedDist: 22, life: 9000 },
];

export function plantTypeForBiome(b: number): number {
  switch (b) {
    case Biome.Forest: case Biome.Swamp: return 1;
    case Biome.DeepOcean: case Biome.Shallow: case Biome.Lake: case Biome.River: return 2;
    case Biome.Desert: case Biome.Beach: return 3;
    case Biome.Tundra: case Biome.Mountain: case Biome.Snow: return 4;
    default: return 0;
  }
}

/**
 * 植物池（结构数组）。植物通过光合作用把土壤营养转化为自身物质，
 * 成熟后播种繁殖；死亡后物质回归土壤。
 */
export class PlantPool {
  cap: number;
  n = 0;
  x: Float32Array; y: Float32Array; e: Float32Array; age: Float32Array; type: Uint8Array;
  /** 本 tick 是否被啃食（渲染动画） */
  constructor(cap: number) {
    this.cap = cap;
    this.x = new Float32Array(cap); this.y = new Float32Array(cap);
    this.e = new Float32Array(cap); this.age = new Float32Array(cap);
    this.type = new Uint8Array(cap);
  }
  add(x: number, y: number, e: number, type: number): number {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.e[i] = e; this.age[i] = 0; this.type[i] = type;
    return i;
  }
  remove(i: number): void {
    const last = --this.n;
    if (i !== last) {
      this.x[i] = this.x[last]; this.y[i] = this.y[last]; this.e[i] = this.e[last];
      this.age[i] = this.age[last]; this.type[i] = this.type[last];
    }
  }
  totalEnergy(): number { let s = 0; for (let i = 0; i < this.n; i++) s += this.e[i]; return s; }
}

/** 尸体池 */
export class CorpsePool {
  cap: number;
  n = 0;
  x: Float32Array; y: Float32Array; e: Float32Array; e0: Float32Array; size: Float32Array; hue: Float32Array; age: Float32Array; species: Int32Array;
  constructor(cap: number) {
    this.cap = cap;
    this.x = new Float32Array(cap); this.y = new Float32Array(cap); this.e = new Float32Array(cap); this.e0 = new Float32Array(cap);
    this.size = new Float32Array(cap); this.hue = new Float32Array(cap); this.age = new Float32Array(cap); this.species = new Int32Array(cap);
  }
  grow(): void {
    const cap = this.cap * 2;
    const r = (a: Float32Array) => { const b = new Float32Array(cap); b.set(a); return b; };
    this.x = r(this.x); this.y = r(this.y); this.e = r(this.e); this.e0 = r(this.e0); this.size = r(this.size); this.hue = r(this.hue); this.age = r(this.age);
    const s = new Int32Array(cap); s.set(this.species); this.species = s;
    this.cap = cap;
  }
  add(x: number, y: number, e: number, size: number, hue: number, species: number): number {
    if (this.n >= this.cap) this.grow();
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.e[i] = e; this.e0[i] = e; this.size[i] = size; this.hue[i] = hue; this.age[i] = 0; this.species[i] = species;
    return i;
  }
  remove(i: number): void {
    const last = --this.n;
    if (i !== last) {
      this.x[i] = this.x[last]; this.y[i] = this.y[last]; this.e[i] = this.e[last]; this.e0[i] = this.e0[last];
      this.size[i] = this.size[last]; this.hue[i] = this.hue[last]; this.age[i] = this.age[last]; this.species[i] = this.species[last];
    }
  }
  totalEnergy(): number { let s = 0; for (let i = 0; i < this.n; i++) s += this.e[i]; return s; }
}

const PLANT_UPDATE_EVERY = 4;

/** 植物生长、繁殖、死亡（每 4 tick 一次，dt=4） */
export function updatePlants(
  plants: PlantPool, env: Environment, terrain: Terrain, params: SimParams, rng: RNG, tick: number,
  cellCount: (x: number, y: number) => number, globalTemp: number,
): { born: number; died: number } {
  if (tick % PLANT_UPDATE_EVERY !== 0) return { born: 0, died: 0 };
  const dt = PLANT_UPDATE_EVERY;
  let born = 0, died = 0;
  const nut = env.nutrients;
  const moist = env.moisture;
  const light = env.light * params.sunlight;
  for (let i = plants.n - 1; i >= 0; i--) {
    const x = plants.x[i], y = plants.y[i];
    const ci = terrain.cellIndex(x, y);
    const type = plants.type[i];
    const pt = PLANT_TYPES[type];
    plants.age[i] += dt;
    const water = terrain.isWater[ci] === 1;
    const temp = terrain.baseTemp[ci] + globalTemp * (water ? 0.6 : 1);
    const m = water ? 1 : moist[ci];
    // 死亡：衰老 / 干旱 / 冰冻 / 地形改变（变成岩石）
    let dieP = 0;
    if (plants.age[i] > pt.life) dieP += 0.004 * dt;
    if (!water && m < 0.12 && type !== 3) dieP += (0.12 - m) * 0.02 * dt;
    if (temp < -8 && type !== 4) dieP += 0.0015 * dt;
    if (temp > 44) dieP += 0.002 * dt;
    if (terrain.obstacle[ci] || (water !== (type === 2))) dieP += 0.01 * dt;
    if (dieP > 0 && rng.next() < dieP) {
      nut[ci] += plants.e[i];
      plants.remove(i);
      died++;
      continue;
    }
    // 光合生长
    const tf = Math.max(0, 1 - ((temp - 22) * (temp - 22)) / (type === 4 ? 900 : type === 2 ? 600 : 420));
    const mf = water ? 1 : type === 3 ? Math.min(1, 0.4 + m) : Math.min(1, Math.max(0, (m - 0.08) / 0.5));
    const n = nut[ci];
    const nf = n / (n + 1.2);
    const depth = terrain.biome[ci] === Biome.DeepOcean ? 0.25 : 1;
    let g = pt.rate * light * tf * mf * nf * depth * dt * (0.5 + BIOME_FERTILITY[terrain.biome[ci]]);
    const room = pt.maxE - plants.e[i];
    if (g > room) g = room;
    if (g > n) g = n;
    if (g > 0) { plants.e[i] += g; nut[ci] -= g; }
    // 播种繁殖
    if (plants.e[i] > pt.maxE * 0.7 && rng.next() < 0.012 * dt) {
      const a = rng.next() * Math.PI * 2, d = pt.seedDist * (0.4 + rng.next());
      let sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d;
      if (type === 2) { sx += env.windX * 30; sy += env.windY * 30; }
      if (sx > 1 && sy > 1 && sx < terrain.width - 1 && sy < terrain.height - 1) {
        const si = terrain.cellIndex(sx, sy);
        const sb = terrain.biome[si];
        const fert = BIOME_FERTILITY[sb];
        if (fert > 0 && !terrain.obstacle[si] && cellCount(sx, sy) < 2 + fert * 6) {
          const st = plantTypeForBiome(sb);
          const seedE = Math.min(plants.e[i] * 0.4, PLANT_TYPES[st].maxE * 0.3);
          if (plants.add(sx, sy, seedE, st) >= 0) { plants.e[i] -= seedE; born++; }
        }
      }
    }
  }
  // 孢子：风携带的种子在肥沃空地自发萌发（物质来自土壤营养）
  const tries = Math.ceil(terrain.cols * terrain.rows * 0.0004 * dt);
  for (let k = 0; k < tries && plants.n < plants.cap; k++) {
    const ci = rng.int(terrain.cols * terrain.rows);
    const b = terrain.biome[ci];
    const fert = BIOME_FERTILITY[b];
    if (fert <= 0.05 || terrain.obstacle[ci] || nut[ci] < 1.5) continue;
    if (rng.next() > fert) continue;
    const cx = ci % terrain.cols, cy = (ci / terrain.cols) | 0;
    const sx = (cx + rng.next()) * terrain.cellSize, sy = (cy + rng.next()) * terrain.cellSize;
    if (cellCount(sx, sy) > 0) continue;
    const st = plantTypeForBiome(b);
    const e0 = Math.min(1, nut[ci] * 0.3);
    if (plants.add(sx, sy, e0, st) >= 0) { nut[ci] -= e0; born++; }
  }
  return { born, died };
}
