// 经济可行性测试：给所有个体一个手工“觅食”大脑，检查能量经济是否在原理上可持续（仅用于诊断，不用于正式模拟）
import { World } from '../src/sim/world';
import { defaultConfig } from '../src/sim/config';
import { Brain } from '../src/sim/brain';
import { NI, IN, OUT } from '../src/sim/genome';
const w = new World(defaultConfig('s1', 'medium'));
for (const c of w.creatures) {
  const g = c.genome;
  g.conns = [
    { inn: 1, from: IN.BIAS, to: NI + OUT.THRUST, w: 1.0, en: true },
    { inn: 2, from: IN.BIAS, to: NI + OUT.EAT, w: 2, en: true },
    { inn: 3, from: IN.PLANT_ANG, to: NI + OUT.TURN, w: 4, en: true },
    { inn: 4, from: IN.BIAS, to: NI + OUT.REPRO, w: 2, en: true },
  ];
  for (const n of g.nodes) n.bias = 0;
  c.brain = new Brain(g);
}
for (let i = 0; i < 6000; i++) {
  w.step();
  if (w.tick % 500 === 0) {
    let gain = 0, spent = 0, e = 0;
    for (const c of w.creatures) { gain += c.energyGained; spent += c.energySpent; e += c.energy / c.ph.maxEnergy; }
    console.log(`t=${w.tick} pop=${w.creatures.length} births=${w.totalBirths} gain/spent=${(gain / spent).toFixed(2)} E=${(e / w.creatures.length).toFixed(2)} causes=${JSON.stringify(w.deathsByCause)}`);
  }
}
