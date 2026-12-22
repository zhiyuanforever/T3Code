import { Brain } from './brain';
import { Genome, NO, T } from './genome';
import { computePhenotype, Phenotype } from './phenotype';

export const DEATH_CAUSES = ['starvation', 'oldAge', 'predation', 'cold', 'heat', 'disease', 'fire', 'meteor', 'drowning', 'god'] as const;
export type DeathCause = typeof DEATH_CAUSES[number];
export const DEATH_CAUSE_NAMES: Record<DeathCause, string> = {
  starvation: '饥饿', oldAge: '衰老', predation: '被捕食', cold: '严寒', heat: '酷热',
  disease: '疾病', fire: '火灾', meteor: '陨石', drowning: '介质不适', god: '人为移除',
};

/** 生物个体 */
export class Creature {
  id: number;
  genome: Genome;
  ph: Phenotype;
  brain: Brain;
  x: number; y: number;
  vx = 0; vy = 0;
  heading: number;
  energy: number;
  health: number;
  age = 0;
  generation: number;
  parentA: number;
  parentB: number;
  speciesId = 0;
  /** 最初祖先（家族/谱系标识） */
  lineage: number;
  birthTick: number;
  children = 0;
  cooldown = 0;
  attackCooldown = 0;
  damage = 0;       // 最近受伤（衰减）
  signal = 0;
  infected = 0;     // 感染剩余 tick
  immunity = 0;
  outputs = new Float32Array(NO);
  // 动作状态（渲染动画）
  actEat = 0; actAttack = 0; actRepro = 0;
  thrust = 0;
  anim = 0;
  speed = 0;
  inWater = false;
  // 行为统计（用于生态分类与研究）
  plantEaten = 0; meatEaten = 0; corpseEaten = 0;
  energyGained = 0; energySpent = 0;
  kills = 0;
  distance = 0;
  socialSum = 0; socialSamples = 0;
  lastAttacker = 0;
  lastAttackerSpecies = 0;
  lastDamageTick = -99999;
  name = '';
  favorite = false;
  alive = true;
  /** 是否由上帝模式创造/导入 */
  artificial = false;
  // 感知缓存（本 tick）
  nearPlant = -1; nearPlantD = 0; nearPlantA = 0;
  nearMeat = -1; nearMeatD = 0; nearMeatA = 0;
  nearCre: Creature | null = null; nearCreD = 0; nearCreA = 0;
  dmgCause: DeathCause = 'starvation';
  moveCost = 0;

  constructor(id: number, genome: Genome, x: number, y: number, heading: number, energy: number, generation: number, parentA: number, parentB: number, lineage: number, tick: number) {
    this.id = id;
    this.genome = genome;
    this.ph = computePhenotype(genome);
    this.brain = new Brain(genome);
    this.x = x; this.y = y; this.heading = heading;
    this.energy = energy;
    this.health = this.ph.maxHealth;
    this.generation = generation;
    this.parentA = parentA; this.parentB = parentB;
    this.lineage = lineage;
    this.birthTick = tick;
  }

  /** 神经网络复杂度 */
  get brainSize(): number { return this.brain.hidden; }
  get hue(): number { return this.genome.t[T.HUE]; }

  /** 实际最高速度估计（陆/水中较大者，单位/tick） */
  maxSpeed(): number {
    const p = this.ph;
    return Math.max(p.landForce / p.mass / p.landDrag, p.waterForce / p.mass / p.waterDrag);
  }
}
