import { Genome, PART, PART_COUNT, T } from './genome';

/**
 * 表型：由基因组计算出的生理参数。所有优势都有对应成本（见 costs）。
 * 能量单位 = 物质单位（整个世界物质守恒，见 ARCHITECTURE.md）。
 */
export interface Phenotype {
  radius: number;
  length: number;       // 身体长度（渲染用）
  segments: number;
  structure: number;    // 结构物质（构建身体所需，死亡后回归尸体）
  mass: number;         // 物理质量
  maxEnergy: number;
  maxHealth: number;
  // 运动
  landForce: number;
  waterForce: number;
  landDrag: number;
  waterDrag: number;
  turnRate: number;
  // 感知
  viewRange: number;
  viewHalfAngle: number;
  hearRange: number;
  eyes: number;
  // 战斗
  attack: number;
  defense: number;
  thorns: number;
  // 消化
  plantEff: number;
  meatEff: number;
  biteSize: number;
  // 环境
  aquatic: number;
  tempOpt: number;
  tempTol: number;
  // 生命周期
  lifespan: number;
  maturity: number;
  reproThresh: number;
  reproInvest: number;
  clutch: number;
  sexuality: number;
  mateDist: number;
  memorySlots: number;
  oscFreq: number;
  metabolism: number;
  visibility: number;   // 被看见的概率系数（透明度）
  partCounts: number[];
  // 成本（每 tick 物质消耗）
  baseCost: number;
  senseCost: number;
  moveCostK: number;
}

export function computePhenotype(g: Genome): Phenotype {
  const t = g.t;
  const pc = new Array(PART_COUNT).fill(0);
  const ps = new Array(PART_COUNT).fill(0);
  for (const p of g.parts) { pc[p.k]++; ps[p.k] += 0.3 + p.size; }

  const radius = 3.5 + 13 * Math.pow(t[T.SIZE], 1.25);
  const elong = 1 + 1.6 * t[T.ELONG];
  const segments = 1 + Math.floor(t[T.SEGMENTS] * 5.99);
  const area = Math.PI * radius * radius * (0.6 + 0.4 * elong);
  const armor = t[T.ARMOR];
  const jaw = t[T.JAW];
  const partMass = (ps[PART.LEG] * 0.06 + ps[PART.FIN] * 0.05 + ps[PART.SPIKE] * 0.05 + ps[PART.TAIL] * 0.05 + ps[PART.EYE] * 0.02 + ps[PART.ANTENNA] * 0.015) * area * 0.02;
  const structure = area * 0.02 * (1 + armor * 1.1 + jaw * 0.3 + segments * 0.04) + partMass;
  const mass = structure;
  const maxEnergy = area * 0.4;
  const maxHealth = 10 + structure * 6 * (1 + armor * 0.8);
  const metabolism = 0.6 + t[T.METABOLISM] * 1.0; // 0.6~1.6

  // 运动：足在陆地、鳍与尾在水中；纤毛提供基础动力
  const cilia = 0.25;
  const legs = ps[PART.LEG], fins = ps[PART.FIN], tail = ps[PART.TAIL];
  const landForce = (cilia + 0.9 * Math.min(legs, 4) / (1 + 0.1 * Math.max(0, legs - 4))) * mass * metabolism * 0.08;
  const waterForce = (cilia + 0.8 * Math.min(fins, 4) + 0.6 * Math.min(tail, 2)) * mass * metabolism * 0.08;
  const shape = 1 / (0.7 + 0.3 * elong); // 细长 -> 阻力小
  const landDrag = 0.16 * (1 + armor * 0.4) * (0.8 + 0.2 / shape);
  const waterDrag = 0.11 * (0.7 + 0.5 / elong) * (1 + armor * 0.3);
  const turnRate = (0.07 + 0.05 * Math.min(tail, 2)) / Math.pow(mass, 0.18) / (0.6 + 0.4 * elong) * metabolism;

  // 感知：没有眼睛则几乎失明（只能感知接触范围）
  const eyes = pc[PART.EYE];
  const eyePower = ps[PART.EYE];
  const viewRange = eyes > 0 ? (30 + 190 * t[T.VIEW_RANGE]) * Math.min(1.25, 0.65 + 0.25 * eyePower) + radius : radius + 12;
  const maxHalf = eyes === 0 ? Math.PI : eyes === 1 ? Math.PI / 3 : eyes === 2 ? Math.PI * 0.66 : Math.PI * 0.94;
  const viewHalfAngle = eyes === 0 ? Math.PI : Math.min(maxHalf, (0.25 + 2.9 * t[T.VIEW_ANGLE]) / 2 + 0.1);
  const hearRange = radius + 10 + 60 * Math.min(1.5, ps[PART.ANTENNA] * 0.6);

  const spikes = ps[PART.SPIKE];
  const attack = jaw * radius * 0.9 * metabolism * (1 + 0.15 * Math.min(spikes, 3));
  const defense = Math.min(0.85, armor * 0.7 + Math.min(spikes, 4) * 0.04);
  const thorns = Math.min(spikes, 4) * 0.25 * radius * 0.2;

  const d = t[T.DIET];
  const digest = t[T.DIGEST];
  const plantEff = (0.25 + 0.65 * Math.pow(1 - d, 0.8)) * (0.75 + 0.3 * digest);
  const meatEff = (0.2 + 0.75 * Math.pow(d, 0.8)) * (0.75 + 0.3 * digest);
  const biteSize = radius * radius * 0.09 * (1.25 - 0.6 * digest) * (1 + jaw * 0.5);

  const tempOpt = -10 + 50 * t[T.TEMP_OPT];
  const tempTol = 3 + 17 * t[T.TEMP_TOL];
  const lifespan = Math.round(2500 + 12000 * t[T.LIFESPAN]);
  const maturity = Math.round(lifespan * (0.03 + 0.2 * t[T.MATURITY]));
  const memorySlots = Math.min(3, Math.floor(t[T.MEMORY] * 4));

  // ── 成本 ──
  // 基础代谢（Kleiber 3/4 幂律）× 代谢率 × 寿命维护 × 温度耐受宽度 × 器官维护
  const organUpkeep = 1 + armor * 0.35 + jaw * 0.45 + spikes * 0.05 + pc[PART.LEG] * 0.03 + pc[PART.FIN] * 0.03 + memorySlots * 0.04;
  const baseCost = 0.0055 * Math.pow(mass, 0.75) * metabolism * (0.8 + 0.4 * t[T.LIFESPAN]) * (0.85 + 0.3 * t[T.TEMP_TOL]) * organUpkeep;
  const senseCost = (eyes > 0 ? viewRange * viewHalfAngle * 0.000045 * (0.6 + 0.2 * eyes) : 0) + hearRange * 0.00006;
  const moveCostK = 0.9;

  return {
    radius, length: radius * elong, segments, structure, mass, maxEnergy, maxHealth,
    landForce, waterForce, landDrag, waterDrag, turnRate,
    viewRange, viewHalfAngle, hearRange, eyes,
    attack, defense, thorns, plantEff, meatEff, biteSize,
    aquatic: t[T.AQUATIC], tempOpt, tempTol, lifespan, maturity,
    reproThresh: 0.2 + 0.55 * t[T.REPRO_THRESH],
    reproInvest: 0.2 + 0.6 * t[T.REPRO_INVEST],
    clutch: 1 + Math.floor(t[T.CLUTCH] * 3.99),
    sexuality: t[T.SEXUALITY],
    mateDist: 0.6 + 4 * (1 - t[T.MATE_SELECT]),
    memorySlots,
    oscFreq: 0.005 + 0.12 * t[T.OSC_FREQ],
    metabolism,
    visibility: 0.35 + 0.65 * t[T.ALPHA],
    partCounts: pc,
    baseCost, senseCost, moveCostK,
  };
}

/** 生态类型分类（只基于真实基因与真实行为记录，非预设职业） */
export function dietClass(dietGene: number, plantEaten: number, meatEaten: number, corpseEaten: number): number {
  const total = plantEaten + meatEaten + corpseEaten;
  if (total < 1) return dietGene < 0.35 ? 0 : dietGene > 0.65 ? 1 : 2;
  const p = plantEaten / total, m = meatEaten / total, c = corpseEaten / total;
  if (p > 0.75) return 0; // 食草
  if (m > 0.6) return 1;  // 食肉（捕猎活体）
  if (c > 0.5) return 3;  // 食腐
  return 2;               // 杂食
}
export const DIET_CLASS_NAMES = ['食草', '食肉', '杂食', '食腐'];
