import type { SimParams, WorldConfig } from './config';
import { RNG } from './rng';
import { BIOME_FERTILITY, Terrain } from './terrain';

export interface Storm { x: number; y: number; r: number; vx: number; vy: number; intensity: number; life: number; maxLife: number }

export type DisasterType = 'wildfire' | 'coldSnap' | 'heatWave' | 'drought' | 'plague' | 'meteor' | 'iceAge' | 'storm';
export const DISASTER_NAMES: Record<DisasterType, string> = {
  wildfire: '野火', coldSnap: '寒潮', heatWave: '热浪', drought: '大旱', plague: '瘟疫', meteor: '陨石撞击', iceAge: '冰河时代', storm: '大风暴',
};
export interface Disaster {
  id: number; type: DisasterType; x: number; y: number; r: number; maxR: number;
  start: number; duration: number; intensity: number; manual: boolean;
}

export const SEASON_NAMES = ['春', '夏', '秋', '冬'];

/**
 * 动态环境：昼夜、四季、气候漂移、降雨/干旱、风暴、营养场与灾害状态。
 */
export class Environment {
  readonly terrain: Terrain;
  moisture: Float32Array;
  nutrients: Float32Array;
  /** 当前全局指标（每 tick 更新） */
  light = 1;
  dayFrac = 0;
  yearFrac = 0;
  season = 0;
  seasonTemp = 0;
  diurnalTemp = 0;
  /** 长期气候漂移（随机游走） */
  climateDrift = 0;
  rainIndex = 1;
  rainTarget = 1;
  storms: Storm[] = [];
  disasters: Disaster[] = [];
  nextDisasterId = 1;
  windX = 0.3; windY = 0.1;

  constructor(terrain: Terrain, cfg: WorldConfig) {
    this.terrain = terrain;
    const n = terrain.cols * terrain.rows;
    this.moisture = Float32Array.from(terrain.baseMoisture);
    this.nutrients = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const f = BIOME_FERTILITY[terrain.biome[i]];
      this.nutrients[i] = (terrain.isWater[i] ? 3.5 : 8) * (0.25 + f) * cfg.nutrientDensity;
    }
  }

  /** 全局温度偏移（季节 + 昼夜 + 气候漂移 + 冰河时代等） */
  globalTempOffset(params: SimParams): number {
    let ice = 0;
    for (const d of this.disasters) if (d.type === 'iceAge') ice -= d.intensity * this.envelope(d);
    return this.seasonTemp + this.diurnalTemp + this.climateDrift + params.climateOffset + ice;
  }

  /** 灾害强度包络（渐入渐出） */
  envelope(d: Disaster, tick = this.lastTick): number {
    const age = tick - d.start;
    const ramp = Math.min(d.duration * 0.15, 600);
    if (age < ramp) return age / ramp;
    if (age > d.duration - ramp) return Math.max(0, (d.duration - age) / ramp);
    return 1;
  }
  lastTick = 0;

  /** 位置温度（℃） */
  temperatureAt(x: number, y: number, globalOffset: number): number {
    const i = this.terrain.cellIndex(x, y);
    let t = this.terrain.baseTemp[i] + globalOffset * (this.terrain.isWater[i] ? 0.6 : 1);
    for (const d of this.disasters) {
      if (d.type !== 'coldSnap' && d.type !== 'heatWave') continue;
      const dx = x - d.x, dy = y - d.y;
      const r2 = d.r * d.r, d2 = dx * dx + dy * dy;
      if (d2 < r2) t += (d.type === 'coldSnap' ? -1 : 1) * d.intensity * (1 - d2 / r2) * this.envelope(d);
    }
    return t;
  }

  lightAt(x: number, y: number): number {
    let l = this.light;
    for (const s of this.storms) {
      const dx = x - s.x, dy = y - s.y;
      if (dx * dx + dy * dy < s.r * s.r) { l *= 1 - 0.45 * s.intensity; break; }
    }
    return l;
  }

  update(tick: number, params: SimParams, rng: RNG): void {
    this.lastTick = tick;
    const day = params.dayLength;
    const year = day * params.yearDays;
    this.dayFrac = (tick % day) / day;
    this.yearFrac = (tick % year) / year;
    const sun = Math.sin(2 * Math.PI * (this.dayFrac - 0.25));
    this.light = Math.max(0.08, Math.min(1, 0.2 + 0.85 * sun));
    this.diurnalTemp = 3.5 * sun;
    this.seasonTemp = 7.5 * Math.sin(2 * Math.PI * this.yearFrac);
    this.season = Math.floor(((this.yearFrac + 0.125) % 1) * 4) % 4;

    // 长期气候漂移与降雨指数（每 100 tick）
    if (tick % 100 === 0) {
      this.climateDrift += rng.gauss() * 0.05 - this.climateDrift * 0.0015;
      if (this.climateDrift > 5) this.climateDrift = 5; else if (this.climateDrift < -5) this.climateDrift = -5;
      const seasonal = [1.2, 0.9, 1.1, 0.8][this.season];
      let drought = 1;
      for (const d of this.disasters) if (d.type === 'drought') drought = Math.min(drought, 1 - 0.85 * this.envelope(d));
      this.rainTarget = seasonal * drought;
      this.rainIndex += (this.rainTarget - this.rainIndex) * 0.05 + rng.gauss() * 0.03;
      this.rainIndex = Math.max(0.05, Math.min(1.8, this.rainIndex));
      // 风向缓慢变化
      const a = Math.atan2(this.windY, this.windX) + rng.gauss() * 0.1;
      this.windX = Math.cos(a) * 0.35; this.windY = Math.sin(a) * 0.35;
    }

    // 风暴生成与移动
    const area = this.terrain.width * this.terrain.height;
    const spawnP = 0.0012 * this.rainIndex * params.rainfall * (area / 11e6);
    if (rng.next() < spawnP && this.storms.length < 24) {
      const maxLife = 800 + rng.int(2400);
      this.storms.push({
        x: rng.next() * this.terrain.width, y: rng.next() * this.terrain.height,
        r: 120 + rng.next() * 280, vx: this.windX + rng.gauss() * 0.15, vy: this.windY + rng.gauss() * 0.15,
        intensity: 0.4 + rng.next() * 0.6, life: 0, maxLife,
      });
    }
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const s = this.storms[i];
      s.x += s.vx; s.y += s.vy; s.life++;
      if (s.life > s.maxLife || s.x < -500 || s.y < -500 || s.x > this.terrain.width + 500 || s.y > this.terrain.height + 500) this.storms.splice(i, 1);
    }

    // 湿度场（每 20 tick）
    if (tick % 20 === 0) this.updateMoisture(params);
    // 营养扩散（每 50 tick）
    if (tick % 50 === 25) this.diffuseNutrients();
    // 灾害过期
    for (let i = this.disasters.length - 1; i >= 0; i--) {
      const d = this.disasters[i];
      if (tick - d.start > d.duration) this.disasters.splice(i, 1);
    }
  }

  private updateMoisture(params: SimParams): void {
    const t = this.terrain;
    const cs = t.cellSize;
    const k = 0.012;
    const rain = this.rainIndex * params.rainfall;
    const evapBase = this.seasonTemp + this.climateDrift + params.climateOffset;
    for (let i = 0; i < this.moisture.length; i++) {
      if (t.isWater[i]) { this.moisture[i] = 1; continue; }
      const evap = Math.max(0, (t.baseTemp[i] + evapBase - 15) * 0.006);
      const target = Math.max(0, Math.min(1, t.baseMoisture[i] * (0.35 + 0.55 * Math.min(1.5, rain)) - evap));
      this.moisture[i] += (target - this.moisture[i]) * k;
    }
    for (const s of this.storms) {
      const c0 = Math.max(0, Math.floor((s.x - s.r) / cs)), c1 = Math.min(t.cols - 1, Math.floor((s.x + s.r) / cs));
      const r0 = Math.max(0, Math.floor((s.y - s.r) / cs)), r1 = Math.min(t.rows - 1, Math.floor((s.y + s.r) / cs));
      const r2 = s.r * s.r;
      for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
        const dx = (cx + 0.5) * cs - s.x, dy = (cy + 0.5) * cs - s.y;
        if (dx * dx + dy * dy > r2) continue;
        const i = cy * t.cols + cx;
        if (!t.isWater[i]) this.moisture[i] = Math.min(1, this.moisture[i] + 0.03 * s.intensity * params.rainfall);
      }
    }
  }

  /** 守恒的营养扩散：相邻格之间按差值交换 */
  private diffuseNutrients(): void {
    const { cols, rows } = this.terrain;
    const n = this.nutrients;
    const k = 0.08;
    for (let cy = 0; cy < rows; cy++) {
      const row = cy * cols;
      for (let cx = 0; cx < cols - 1; cx++) {
        const i = row + cx;
        const f = (n[i] - n[i + 1]) * k;
        n[i] -= f; n[i + 1] += f;
      }
    }
    for (let cy = 0; cy < rows - 1; cy++) {
      const row = cy * cols;
      for (let cx = 0; cx < cols; cx++) {
        const i = row + cx;
        const f = (n[i] - n[i + cols]) * k;
        n[i] -= f; n[i + cols] += f;
      }
    }
  }

  addNutrient(x: number, y: number, amount: number): void {
    if (amount <= 0) return;
    this.nutrients[this.terrain.cellIndex(x, y)] += amount;
  }

  totalNutrients(): number {
    let s = 0;
    for (let i = 0; i < this.nutrients.length; i++) s += this.nutrients[i];
    return s;
  }
}
