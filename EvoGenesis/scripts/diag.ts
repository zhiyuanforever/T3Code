import { World } from '../src/sim/world';
import { defaultConfig } from '../src/sim/config';
const w = new World(defaultConfig(process.argv[2] ?? 's1', 'medium'));
for (let i = 0; i < Number(process.argv[3] ?? 2500); i++) w.step();
for (const c of w.creatures.slice(0, 30)) {
  const p = c.ph;
  console.log(`#${c.id} sp${c.speciesId} E=${(c.energy / p.maxEnergy).toFixed(2)} thr=${p.reproThresh.toFixed(2)} rep=${c.outputs[6].toFixed(2)} sex=${p.sexuality.toFixed(2)} clutch=${p.clutch} inv=${p.reproInvest.toFixed(2)} struct=${p.structure.toFixed(1)} maxE=${p.maxEnergy.toFixed(0)} age=${c.age}/${p.maturity}/${p.lifespan} cd=${c.cooldown} hp=${(c.health / p.maxHealth).toFixed(2)} eat=${c.outputs[4].toFixed(2)} gain=${c.energyGained.toFixed(1)} spent=${c.energySpent.toFixed(1)} base=${p.baseCost.toFixed(3)} move=${c.moveCost.toFixed(3)} sense=${p.senseCost.toFixed(3)} children=${c.children}`);
}
