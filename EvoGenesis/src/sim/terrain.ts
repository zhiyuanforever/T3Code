import { RNG } from './rng';
import { Simplex2D } from './noise';
import type { WorldConfig } from './config';

/** 生物群系编号 */
export const Biome = {
  DeepOcean: 0, Shallow: 1, Lake: 2, River: 3, Beach: 4, Grassland: 5,
  Forest: 6, Desert: 7, Tundra: 8, Mountain: 9, Rock: 10, Snow: 11, Swamp: 12,
} as const;

export const BIOME_NAMES = ['深海', '浅海', '湖泊', '河流', '沙滩', '草原', '森林', '沙漠', '苔原', '山地', '岩石', '冰原', '沼泽'];
/** 群系的植物肥力基础值（0..1） */
export const BIOME_FERTILITY = [0.12, 0.75, 0.7, 0.8, 0.15, 0.7, 1.0, 0.12, 0.3, 0.3, 0, 0.05, 0.9];
/** 是否为水域 */
export const BIOME_WATER = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];

/**
 * 静态地形：程序化生成的高度、温度、湿度和群系网格。
 * 动态变化（陨石坑、地理隔离墙）会修改 biome 并递增 version。
 */
export class Terrain {
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly width: number;
  readonly height: number;
  elevation: Float32Array;
  baseTemp: Float32Array;
  baseMoisture: Float32Array;
  biome: Uint8Array;
  isWater: Uint8Array;
  obstacle: Uint8Array;
  /** 每格到水的距离（格） */
  waterDist: Int16Array;
  /** 地形版本号（被改动时 +1，渲染器据此重绘） */
  version = 0;

  constructor(cfg: WorldConfig) {
    this.cellSize = cfg.cellSize;
    this.width = cfg.width;
    this.height = cfg.height;
    this.cols = Math.ceil(cfg.width / cfg.cellSize);
    this.rows = Math.ceil(cfg.height / cfg.cellSize);
    const n = this.cols * this.rows;
    this.elevation = new Float32Array(n);
    this.baseTemp = new Float32Array(n);
    this.baseMoisture = new Float32Array(n);
    this.biome = new Uint8Array(n);
    this.isWater = new Uint8Array(n);
    this.obstacle = new Uint8Array(n);
    this.waterDist = new Int16Array(n);
    this.generate(cfg);
  }

  cellIndex(x: number, y: number): number {
    let cx = (x / this.cellSize) | 0, cy = (y / this.cellSize) | 0;
    if (cx < 0) cx = 0; else if (cx >= this.cols) cx = this.cols - 1;
    if (cy < 0) cy = 0; else if (cy >= this.rows) cy = this.rows - 1;
    return cy * this.cols + cx;
  }

  private generate(cfg: WorldConfig): void {
    const rng = new RNG(`terrain:${cfg.seed}`);
    const nElev = new Simplex2D(rng);
    const nWarp = new Simplex2D(rng);
    const nMoist = new Simplex2D(rng);
    const nTemp = new Simplex2D(rng);
    const nRidge = new Simplex2D(rng);
    const nRock = new Simplex2D(rng);
    const { cols, rows } = this;
    const scale = 1 / 900; // 世界单位 -> 噪声空间
    const sea = cfg.seaLevel;
    const mnt = cfg.mountainness;

    // 1. 高度
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const wx = (cx + 0.5) * this.cellSize, wy = (cy + 0.5) * this.cellSize;
        const px = wx * scale, py = wy * scale;
        const wxp = px + 0.9 * nWarp.fbm(px * 0.6 + 11.3, py * 0.6 - 4.1, 3);
        const wyp = py + 0.9 * nWarp.fbm(px * 0.6 - 7.7, py * 0.6 + 3.9, 3);
        let e = 0.5 + 0.5 * nElev.fbm(wxp * 0.75, wyp * 0.75, 6, 2, 0.5);
        // 山脊
        const r = nRidge.ridged(px * 0.9 + 5, py * 0.9 - 9, 4);
        e += mnt * 0.32 * r * Math.max(0, e - 0.35) * 2.2;
        // 地图边缘略低，形成外海
        const ex = Math.min(cx, cols - 1 - cx) / cols, ey = Math.min(cy, rows - 1 - cy) / rows;
        const edge = Math.min(ex, ey);
        if (edge < 0.08) e -= (0.08 - edge) * 3.2;
        this.elevation[cy * cols + cx] = Math.max(0, Math.min(1, e));
      }
    }
    // 2. 归一化到 [0,1]
    let mn = 1, mx = 0;
    for (let i = 0; i < this.elevation.length; i++) { mn = Math.min(mn, this.elevation[i]); mx = Math.max(mx, this.elevation[i]); }
    for (let i = 0; i < this.elevation.length; i++) this.elevation[i] = (this.elevation[i] - mn) / Math.max(1e-6, mx - mn);
    // 用分位数确定海平面，使海洋比例 ≈ seaLevel
    const sorted = Float32Array.from(this.elevation).sort();
    const seaE = sorted[Math.floor(sorted.length * Math.max(0.05, Math.min(0.85, sea)))];
    const deepE = sorted[Math.floor(sorted.length * Math.max(0.02, sea * 0.55))];
    const rockE = sorted[Math.floor(sorted.length * (0.985 - 0.04 * mnt))];
    const mountE = sorted[Math.floor(sorted.length * (0.94 - 0.08 * mnt))];

    // 3. 水域初分
    for (let i = 0; i < this.elevation.length; i++) {
      const e = this.elevation[i];
      if (e < deepE) this.biome[i] = Biome.DeepOcean;
      else if (e < seaE) this.biome[i] = Biome.Shallow;
      else this.biome[i] = Biome.Grassland;
    }
    // 4. 湖泊：内陆低洼噪声
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      if (this.biome[i] !== Biome.Grassland) continue;
      const e = this.elevation[i];
      const ln = nRock.fbm(cx * 0.045 + 50, cy * 0.045 - 30, 3);
      if (ln > 0.42 && e < mountE * 0.95) this.biome[i] = Biome.Lake;
    }
    // 5. 河流
    this.carveRivers(rng, cfg, seaE, mountE);
    // 6. 水体标记 + 到水距离
    for (let i = 0; i < this.biome.length; i++) this.isWater[i] = BIOME_WATER[this.biome[i]];
    this.computeWaterDist();

    // 7. 温度与湿度
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      const lat = cy / (rows - 1); // 0 北(冷) -> 1 南(热)
      const e = this.elevation[i];
      const landE = Math.max(0, (e - seaE) / Math.max(1e-6, 1 - seaE));
      let t = -6 + 40 * lat + 5 * nTemp.fbm(cx * 0.02, cy * 0.02, 3) - 26 * landE * landE + cfg.temperatureBias;
      if (this.isWater[i]) t = t * 0.85 + 3; // 水体调节
      this.baseTemp[i] = t;
      const wd = this.waterDist[i];
      let m = 0.5 + 0.38 * nMoist.fbm(cx * 0.03 + 100, cy * 0.03, 4) + 0.35 * Math.exp(-wd / 7) - 0.12 + cfg.moistureBias;
      if (t > 24) m -= (t - 24) * 0.012; // 炎热更干
      this.baseMoisture[i] = this.isWater[i] ? 1 : Math.max(0, Math.min(1, m));
    }

    // 8. 群系分类
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      const i = cy * cols + cx;
      if (this.isWater[i]) {
        if (this.biome[i] !== Biome.River && this.baseTemp[i] < -4 && this.biome[i] !== Biome.DeepOcean) this.biome[i] = Biome.Lake; // 保持水域
        continue;
      }
      const e = this.elevation[i], t = this.baseTemp[i], m = this.baseMoisture[i];
      const rockN = nRock.noise(cx * 0.18 + 7, cy * 0.18 + 3);
      let b: number;
      if (e >= rockE) b = Biome.Rock;
      else if (e >= mountE) b = t < -2 ? Biome.Snow : Biome.Mountain;
      else if (t < -3) b = Biome.Snow;
      else if (t < 3) b = Biome.Tundra;
      else if (this.waterDist[i] <= 1 && e < seaE + 0.03) b = Biome.Beach;
      else if (m < 0.3 && t > 12) b = Biome.Desert;
      else if (m > 0.78 && t > 10 && e < seaE + 0.1) b = Biome.Swamp;
      else if (m > 0.55) b = Biome.Forest;
      else b = Biome.Grassland;
      // 零散巨石（天然障碍）
      if ((b === Biome.Desert || b === Biome.Mountain || b === Biome.Grassland) && rockN > 0.86) b = Biome.Rock;
      this.biome[i] = b;
    }
    this.refreshDerived();
  }

  private carveRivers(rng: RNG, cfg: WorldConfig, seaE: number, mountE: number): void {
    const { cols, rows } = this;
    const count = Math.round(cfg.riverDensity * Math.max(3, (cols * rows) / 4500));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let r = 0; r < count; r++) {
      // 选取高处源头
      let src = -1;
      for (let tries = 0; tries < 200; tries++) {
        const i = rng.int(cols * rows);
        const e = this.elevation[i];
        if (this.biome[i] === Biome.Grassland && e > seaE + (mountE - seaE) * 0.45 && e < mountE) { src = i; break; }
      }
      if (src < 0) continue;
      let cur = src;
      const visited = new Set<number>();
      let len = 0;
      while (len < 2000) {
        visited.add(cur);
        const b = this.biome[cur];
        if (len > 0 && (b === Biome.Shallow || b === Biome.DeepOcean || b === Biome.Lake || b === Biome.River)) break;
        this.biome[cur] = Biome.River;
        const cx = cur % cols, cy = (cur / cols) | 0;
        if (len > 40) { // 下游变宽
          const side = cy * cols + Math.min(cols - 1, cx + 1);
          if (this.biome[side] === Biome.Grassland) this.biome[side] = Biome.River;
        }
        let best = -1, bestE = Infinity;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const ni = ny * cols + nx;
          if (visited.has(ni)) continue;
          const ne = this.elevation[ni] + rng.next() * 0.004;
          if (ne < bestE) { bestE = ne; best = ni; }
        }
        if (best < 0) break;
        if (this.elevation[best] > this.elevation[cur] + 0.01) {
          // 洼地：形成小湖并终止
          for (const [dx, dy] of dirs) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            this.biome[ny * cols + nx] = Biome.Lake;
          }
          break;
        }
        // 河流向下侵蚀
        this.elevation[best] = Math.min(this.elevation[best], this.elevation[cur]);
        cur = best; len++;
      }
    }
  }

  private computeWaterDist(): void {
    const { cols, rows } = this;
    const q = new Int32Array(cols * rows);
    let qh = 0, qt = 0;
    for (let i = 0; i < this.isWater.length; i++) {
      if (this.isWater[i]) { this.waterDist[i] = 0; q[qt++] = i; } else this.waterDist[i] = 32767;
    }
    while (qh < qt) {
      const i = q[qh++];
      const cx = i % cols, cy = (i / cols) | 0;
      const d = this.waterDist[i] + 1;
      if (cx > 0 && this.waterDist[i - 1] > d) { this.waterDist[i - 1] = d; q[qt++] = i - 1; }
      if (cx < cols - 1 && this.waterDist[i + 1] > d) { this.waterDist[i + 1] = d; q[qt++] = i + 1; }
      if (cy > 0 && this.waterDist[i - cols] > d) { this.waterDist[i - cols] = d; q[qt++] = i - cols; }
      if (cy < rows - 1 && this.waterDist[i + cols] > d) { this.waterDist[i + cols] = d; q[qt++] = i + cols; }
    }
  }

  /** 根据 biome 重新计算水体/障碍标记 */
  refreshDerived(): void {
    for (let i = 0; i < this.biome.length; i++) {
      this.isWater[i] = BIOME_WATER[this.biome[i]];
      this.obstacle[i] = this.biome[i] === Biome.Rock ? 1 : 0;
    }
    this.computeWaterDist();
  }

  isObstacleAt(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return true;
    return this.obstacle[this.cellIndex(x, y)] === 1;
  }

  /** 陨石坑：中心变湖、外圈岩石边缘 */
  applyCrater(x: number, y: number, radius: number): void {
    const cs = this.cellSize;
    const r2 = radius * radius;
    const c0 = Math.max(0, Math.floor((x - radius) / cs)), c1 = Math.min(this.cols - 1, Math.floor((x + radius) / cs));
    const r0 = Math.max(0, Math.floor((y - radius) / cs)), r1 = Math.min(this.rows - 1, Math.floor((y + radius) / cs));
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      const dx = (cx + 0.5) * cs - x, dy = (cy + 0.5) * cs - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const i = cy * this.cols + cx;
      const f = Math.sqrt(d2) / radius;
      if (f < 0.55) { this.biome[i] = Biome.Lake; this.elevation[i] *= 0.6; }
      else if (f > 0.8) { if (!this.isWater[i]) this.biome[i] = Biome.Rock; }
      else if (!this.isWater[i]) this.biome[i] = Biome.Desert;
    }
    this.refreshDerived();
    this.version++;
  }

  /** 地理隔离：沿线段建造岩石屏障（可跨越水域） */
  applyBarrier(x0: number, y0: number, x1: number, y1: number, thickness: number): void {
    const cs = this.cellSize;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(len / (cs * 0.5)));
    const tr = Math.max(1, Math.round(thickness / cs / 2));
    for (let s = 0; s <= steps; s++) {
      const px = x0 + (x1 - x0) * s / steps, py = y0 + (y1 - y0) * s / steps;
      const ccx = Math.floor(px / cs), ccy = Math.floor(py / cs);
      for (let dy = -tr; dy <= tr; dy++) for (let dx = -tr; dx <= tr; dx++) {
        const cx = ccx + dx, cy = ccy + dy;
        if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) continue;
        this.biome[cy * this.cols + cx] = Biome.Rock;
      }
    }
    this.refreshDerived();
    this.version++;
  }

  biomeCounts(): number[] {
    const c = new Array(BIOME_NAMES.length).fill(0);
    for (let i = 0; i < this.biome.length; i++) c[this.biome[i]]++;
    return c;
  }
}
