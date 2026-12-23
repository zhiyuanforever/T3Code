// 多种子生存性批量测试：node dist-cli/seeds.mjs <ticks> <preset> seed1 seed2 ...
import { World } from '../src/sim/world';
import { defaultConfig, PresetName } from '../src/sim/config';
const ticks = Number(process.argv[2] ?? 20000);
const preset = (process.argv[3] ?? 'medium') as PresetName;
const seeds = process.argv.slice(4);
for (const seed of seeds) {
  const t0 = Date.now();
  const w = new World(defaultConfig(seed, preset));
  let minPop = Infinity, maxPop = 0, extinctAt = -1;
  for (let i = 0; i < ticks; i++) {
    w.step();
    const n = w.creatures.length;
    if (n < minPop) minPop = n; if (n > maxPop) maxPop = n;
    if (n === 0) { extinctAt = w.tick; break; }
  }
  const s = w.summary();
  const created = w.species.nextId - 1;
  console.log(JSON.stringify({ seed, tick: w.tick, pop: s.pop, minPop, maxPop, extinctAt, species: s.species, speciesCreated: created, extinct: w.countExtinct(), maxGen: s.maxGen, avgGen: +s.avgGen.toFixed(1), births: s.totalBirths, kills: w.totalKills, diet: s.diet, avgSize: +s.avgSize.toFixed(2), avgSpeed: +s.avgSpeed.toFixed(1), brain: +s.avgBrain.toFixed(2), drift: w.matterAudit().drift, sec: (Date.now() - t0) / 1000, causes: w.deathsByCause }));
}
