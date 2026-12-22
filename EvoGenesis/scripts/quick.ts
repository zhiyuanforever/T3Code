// 快速无界面试运行：node dist-cli/quick.mjs <seed> <ticks> [preset]
import { World } from '../src/sim/world';
import { defaultConfig, PresetName } from '../src/sim/config';
import { SK } from '../src/sim/history';

const seed = process.argv[2] ?? 'test';
const ticks = Number(process.argv[3] ?? 6000);
const preset = (process.argv[4] ?? 'medium') as PresetName;
const t0 = Date.now();
const w = new World(defaultConfig(seed, preset));
console.log(`init ${Date.now() - t0}ms pop=${w.creatures.length} plants=${w.plants.n} cells=${w.terrain.cols}x${w.terrain.rows}`);
const a0 = w.matterAudit();
let last = Date.now();
for (let i = 0; i < ticks; i++) {
  w.step();
  if (w.tick % 1000 === 0) {
    const s = w.summary();
    const a = w.matterAudit();
    const dt = Date.now() - last; last = Date.now();
    const row = w.series.last();
    let ate = 0, fwd = 0, eatOn = 0, rep = 0, mature = 0;
    for (const c of w.creatures) { if (c.plantEaten + c.meatEaten + c.corpseEaten > 0) ate++; if (c.outputs[0] > 0.1) fwd++; if (c.outputs[4] > 0) eatOn++; if (c.outputs[6] > 0) rep++; if (c.age >= c.ph.maturity) mature++; }
    const N = Math.max(1, w.creatures.length);
    console.log(`   ate=${(ate / N * 100).toFixed(0)}% fwd=${(fwd / N * 100).toFixed(0)}% eat=${(eatOn / N * 100).toFixed(0)}% repro=${(rep / N * 100).toFixed(0)}% mature=${(mature / N * 100).toFixed(0)}% plantMatter=${w.plants.totalEnergy().toFixed(0)} nutr=${w.env.totalNutrients().toFixed(0)}`);
    console.log(`t=${w.tick} pop=${s.pop} sp=${s.species} plants=${s.plants} size=${s.avgSize.toFixed(1)} spd=${s.avgSpeed.toFixed(1)} brain=${s.avgBrain.toFixed(2)}/${s.avgConns.toFixed(1)} gen=${s.avgGen.toFixed(1)}/${s.maxGen} diet=${s.diet.join(',')} births=${s.totalBirths} deaths=${s.totalDeaths} drift=${(a.drift * 100).toFixed(3)}% ${(1000 / dt * 1000).toFixed(0)}tps causes=${JSON.stringify(w.deathsByCause)} kills=${w.totalKills} temp=${w.globalTemp.toFixed(1)} rain=${w.env.rainIndex.toFixed(2)} eff=${row ? row[SK.efficiency].toFixed(2) : '-'}`);
    if (s.pop === 0) break;
  }
}
console.log('matter start', a0.total.toFixed(1), 'end', w.matterAudit().total.toFixed(1));
console.log('events:', w.events.events.slice(-12).map((e) => `[${e.tick}] ${e.title}: ${e.text}`).join('\n'));
