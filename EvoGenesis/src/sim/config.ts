/**
 * 世界配置与可调参数。
 * WorldConfig 在创建世界时确定（地图大小、种子等）；
 * SimParams 可在运行中由上帝模式/环境面板调整（所有修改都会写入世界历史）。
 */
export interface WorldConfig {
  seed: string;
  name: string;
  width: number;
  height: number;
  /** 环境网格单元大小（世界单位） */
  cellSize: number;
  initialCreatures: number;
  /** 初始原始物种（祖先基因组）数量 */
  founders: number;
  /** 植物个体数上限（性能保护） */
  maxPlants: number;
  /** 生物数量硬上限（纯性能保护；达到时繁殖失败，会记录事件） */
  maxCreatures: number;
  /** 海平面 0..1（越高海洋越多） */
  seaLevel: number;
  /** 山地程度 0..1 */
  mountainness: number;
  /** 湿度偏置 -0.5..0.5 */
  moistureBias: number;
  /** 温度偏置（℃） */
  temperatureBias: number;
  /** 河流数量系数 */
  riverDensity: number;
  /** 全局营养总量系数（资源密度） */
  nutrientDensity: number;
}

export interface SimParams {
  /** 全局突变率倍数（与个体的可遗传突变率基因相乘） */
  mutationMultiplier: number;
  /** 光照/植物生长倍数 */
  sunlight: number;
  /** 自然灾害频率倍数（0 关闭） */
  disasterFrequency: number;
  /** 气候温度偏移（℃），上帝模式“修改温度”使用 */
  climateOffset: number;
  /** 降雨倍数 */
  rainfall: number;
  /** 物种判定的遗传距离阈值 */
  speciesThreshold: number;
  /** 生态恢复选项（默认关闭）：种群低于阈值时投放新的原始生命 */
  recoveryEnabled: boolean;
  recoveryThreshold: number;
  /** 一天的 tick 数 */
  dayLength: number;
  /** 一年的天数 */
  yearDays: number;
  /** 统计采样间隔（tick） */
  sampleInterval: number;
}

export const WORLD_PRESETS = {
  small: { width: 2400, height: 1600, initialCreatures: 300, maxPlants: 16000 },
  medium: { width: 4000, height: 2800, initialCreatures: 700, maxPlants: 40000 },
  large: { width: 6400, height: 4400, initialCreatures: 1500, maxPlants: 90000 },
  huge: { width: 9600, height: 6400, initialCreatures: 3000, maxPlants: 180000 },
} as const;

export type PresetName = keyof typeof WORLD_PRESETS;

export function defaultConfig(seed: string | number = 'genesis', preset: PresetName = 'medium'): WorldConfig {
  const p = WORLD_PRESETS[preset];
  return {
    seed: String(seed),
    name: `世界-${seed}`,
    width: p.width,
    height: p.height,
    cellSize: 20,
    initialCreatures: p.initialCreatures,
    founders: 4,
    maxPlants: p.maxPlants,
    maxCreatures: 20000,
    seaLevel: 0.42,
    mountainness: 0.5,
    moistureBias: 0,
    temperatureBias: 0,
    riverDensity: 1,
    nutrientDensity: 1,
  };
}

export function defaultParams(): SimParams {
  return {
    mutationMultiplier: 1,
    sunlight: 1,
    disasterFrequency: 1,
    climateOffset: 0,
    rainfall: 1,
    speciesThreshold: 2.2,
    recoveryEnabled: false,
    recoveryThreshold: 20,
    dayLength: 1200,
    yearDays: 24,
    sampleInterval: 60,
  };
}

/** 模拟 tick 与“模拟时间”的换算：1x 速度 = 30 tick/秒 */
export const TICKS_PER_SECOND_1X = 30;
