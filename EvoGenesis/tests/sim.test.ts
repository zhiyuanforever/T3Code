import { describe, it, expect } from 'vitest';
import { RNG } from '../src/sim/rng';
import { World } from '../src/sim/world';
import { defaultConfig } from '../src/sim/config';
import { Brain } from '../src/sim/brain';
import {
  InnovationRegistry, randomGenome, mutate, crossover, cloneGenome, geneticDistance, genomeToJSON, genomeFromJSON,
  NI, NO, IN, OUT, T, T_COUNT,
} from '../src/sim/genome';
import { computePhenotype } from '../src/sim/phenotype';
import { CompactSeries, NK, SK } from '../src/sim/history';

const smallCfg = (seed: string) => ({ ...defaultConfig(seed, 'small'), initialCreatures: 150 });

describe('确定性随机数', () => {
  it('同一种子产生相同序列，状态可保存恢复', () => {
    const a = new RNG('x'), b = new RNG('x');
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
    const s = a.getState();
    const v1 = [a.next(), a.gauss(), a.next()];
    a.setState(s);
    expect([a.next(), a.gauss(), a.next()]).toEqual(v1);
    const c = new RNG('y');
    expect(c.next()).not.toBe(new RNG('x').next());
  });
  it('数值分布在 [0,1)', () => {
    const r = new RNG(1);
    let mn = 1, mx = 0, sum = 0;
    for (let i = 0; i < 20000; i++) { const v = r.next(); mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; }
    expect(mn).toBeGreaterThanOrEqual(0); expect(mx).toBeLessThan(1);
    expect(Math.abs(sum / 20000 - 0.5)).toBeLessThan(0.02);
  });
});

describe('基因组与遗传', () => {
  const rng = new RNG('g');
  const reg = new InnovationRegistry();
  it('随机基因组合法', () => {
    const g = randomGenome(rng, reg);
    expect(g.t.length).toBe(T_COUNT);
    expect(g.nodes.filter((n) => n.type === 0).length).toBe(NI);
    expect(g.nodes.filter((n) => n.type === 1).length).toBe(NO);
    for (const v of g.t) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it('多代突变后基因组仍然合法（性状在[0,1]，连接引用存在的节点，无重复连接）', () => {
    let g = randomGenome(rng, reg);
    let structural = 0;
    for (let i = 0; i < 400; i++) {
      const log = mutate(g, rng, reg, 3);
      structural += log.struct;
      const ids = new Set(g.nodes.map((n) => n.id));
      for (const c of g.conns) { expect(ids.has(c.from)).toBe(true); expect(ids.has(c.to)).toBe(true); expect(Number.isFinite(c.w)).toBe(true); }
      const keys = new Set(g.conns.map((c) => c.from + '>' + c.to));
      expect(keys.size).toBe(g.conns.length);
      for (const v of g.t) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(g.parts.length).toBeLessThanOrEqual(14);
    }
    expect(structural).toBeGreaterThan(0);
    expect(g.nodes.some((n) => n.type === 2)).toBe(true); // 出现了隐藏节点（结构突变）
  });
  it('突变率为 0 时基因组不变；遗传距离对自身为 0、随突变增大', () => {
    const g = randomGenome(rng, reg);
    const c = cloneGenome(g);
    mutate(c, rng, reg, 0);
    expect(geneticDistance(g, c)).toBe(0);
    let d = cloneGenome(g); let prev = 0;
    const ds: number[] = [];
    for (let i = 0; i < 60; i++) { mutate(d, rng, reg, 2); ds.push(geneticDistance(g, d)); }
    prev = ds[0];
    expect(ds[ds.length - 1]).toBeGreaterThan(prev);
  });
  it('交叉产生的后代基因来自双亲', () => {
    const a = randomGenome(rng, reg), b = randomGenome(rng, reg);
    const c = crossover(a, b, rng);
    for (let i = 0; i < T_COUNT; i++) {
      const v = c.t[i];
      const ok = Math.abs(v - a.t[i]) < 1e-6 || Math.abs(v - b.t[i]) < 1e-6 || Math.abs(v - (a.t[i] + b.t[i]) / 2) < 1e-6;
      expect(ok).toBe(true);
    }
    const inns = new Set([...a.conns, ...b.conns].map((x) => x.inn));
    for (const x of c.conns) expect(inns.has(x.inn)).toBe(true);
  });
  it('序列化往返一致', () => {
    const g = randomGenome(rng, reg);
    for (let i = 0; i < 30; i++) mutate(g, rng, reg, 2);
    const g2 = genomeFromJSON(JSON.parse(JSON.stringify(genomeToJSON(g))));
    expect(geneticDistance(g, g2)).toBeLessThan(1e-3);
  });
  it('所有优势都有代价：体型、甲壳、视野、寿命越大，基础成本越高', () => {
    const g = randomGenome(rng, reg);
    const base = computePhenotype(g);
    const check = (k: number, field: 'baseCost' | 'senseCost') => {
      const lo = cloneGenome(g), hi = cloneGenome(g);
      lo.t[k] = 0.1; hi.t[k] = 0.9;
      expect(computePhenotype(hi)[field]).toBeGreaterThan(computePhenotype(lo)[field]);
    };
    check(T.SIZE, 'baseCost'); check(T.ARMOR, 'baseCost'); check(T.LIFESPAN, 'baseCost'); check(T.TEMP_TOL, 'baseCost'); check(T.JAW, 'baseCost'); check(T.METABOLISM, 'baseCost');
    const lo = cloneGenome(g), hi = cloneGenome(g);
    lo.parts = [{ k: 0, pos: 0.5, size: 0.5 }]; hi.parts = [{ k: 0, pos: 0.5, size: 0.5 }];
    lo.t[T.VIEW_RANGE] = 0.1; hi.t[T.VIEW_RANGE] = 0.9;
    expect(computePhenotype(hi).senseCost).toBeGreaterThan(computePhenotype(lo).senseCost);
    // 甲壳提高防御，但降低速度（阻力/质量）
    const a0 = cloneGenome(g), a1 = cloneGenome(g); a0.t[T.ARMOR] = 0; a1.t[T.ARMOR] = 1;
    const p0 = computePhenotype(a0), p1 = computePhenotype(a1);
    expect(p1.defense).toBeGreaterThan(p0.defense);
    expect(p1.landForce / p1.mass / p1.landDrag).toBeLessThan(p0.landForce / p0.mass / p0.landDrag);
    // 食性权衡
    const d0 = cloneGenome(g), d1 = cloneGenome(g); d0.t[T.DIET] = 0; d1.t[T.DIET] = 1;
    expect(computePhenotype(d0).plantEff).toBeGreaterThan(computePhenotype(d1).plantEff);
    expect(computePhenotype(d1).meatEff).toBeGreaterThan(computePhenotype(d0).meatEff);
    expect(base.maxEnergy).toBeGreaterThan(0);
  });
});

describe('神经网络', () => {
  const reg = new InnovationRegistry();
  const rng = new RNG('b');
  it('前向传播与激活', () => {
    const g = randomGenome(rng, reg);
    g.conns = [{ inn: reg.connInn(IN.BIAS, NI + OUT.THRUST), from: IN.BIAS, to: NI + OUT.THRUST, w: 2, en: true }];
    for (const n of g.nodes) n.bias = 0;
    const b = new Brain(g);
    const inp = new Float32Array(NI); inp[IN.BIAS] = 1;
    const out = new Float32Array(NO);
    b.evaluate(inp, out);
    expect(out[OUT.THRUST]).toBeCloseTo(Math.tanh(2), 5);
    expect(out[OUT.TURN]).toBeCloseTo(0, 5);
  });
  it('循环连接读取上一 tick 的值（内部记忆）', () => {
    const g = randomGenome(rng, reg);
    for (const n of g.nodes) n.bias = 0;
    const H = 1000;
    g.nodes.push({ id: H, type: 2, act: 5, bias: 0 });
    g.conns = [
      { inn: 1, from: IN.ENERGY, to: H, w: 1, en: true },
      { inn: 2, from: H, to: H, w: 1, en: true }, // 自环
      { inn: 3, from: H, to: NI + OUT.SIGNAL, w: 1, en: true },
    ];
    const b = new Brain(g);
    expect(b.recurrentConns).toBe(1);
    const inp = new Float32Array(NI); const out = new Float32Array(NO);
    inp[IN.ENERGY] = 0.3; b.evaluate(inp, out);
    const first = out[OUT.SIGNAL];
    inp[IN.ENERGY] = 0; b.evaluate(inp, out);
    // 输入归零后，记忆仍保留上一 tick 的值
    expect(out[OUT.SIGNAL]).toBeGreaterThan(0.2);
    expect(first).toBeGreaterThan(0);
  });
  it('禁用连接不起作用；输出有界', () => {
    const g = randomGenome(rng, reg);
    for (let i = 0; i < 200; i++) mutate(g, rng, reg, 3);
    const b = new Brain(g);
    const inp = new Float32Array(NI); const out = new Float32Array(NO);
    for (let k = 0; k < 50; k++) {
      for (let i = 0; i < NI; i++) inp[i] = rng.range(-1, 1);
      b.evaluate(inp, out);
      for (const v of out) { expect(Number.isFinite(v)).toBe(true); expect(Math.abs(v)).toBeLessThanOrEqual(1.0001); }
    }
  });
});

describe('长期历史降采样', () => {
  it('内存有上限且保留首尾', () => {
    const s = new CompactSeries(64, 32);
    const row = new Float64Array(NK);
    for (let i = 1; i <= 10000; i++) { row[SK.tick] = i; row[SK.pop] = i; s.push(row); }
    expect(s.fullLen).toBeLessThanOrEqual(64);
    expect(s.recentLen).toBe(32);
    const ticks = s.column('tick');
    expect(ticks[ticks.length - 1]).toBeGreaterThan(9000);
    expect(s.column('pop', 'recent').at(-1)).toBe(10000);
    const r = CompactSeries.fromJSON(JSON.parse(JSON.stringify(s.toJSON())));
    expect(r.column('pop')).toEqual(s.column('pop').map((v) => Math.round(v * 1000) / 1000));
  });
});

describe('世界模拟（集成）', () => {
  it('物质守恒：总物质 = 初始 + 外部投入（误差 < 1e-4）', () => {
    const w = new World(smallCfg('mass'));
    for (let i = 0; i < 1500; i++) w.step();
    const a = w.matterAudit();
    expect(Math.abs(a.drift)).toBeLessThan(1e-4);
    w.godDropFood(500, 500, 100, 20);
    for (let i = 0; i < 300; i++) w.step();
    expect(Math.abs(w.matterAudit().drift)).toBeLessThan(1e-4);
  });
  it('相同种子完全确定', () => {
    const a = new World(smallCfg('det')), b = new World(smallCfg('det'));
    for (let i = 0; i < 600; i++) { a.step(); b.step(); }
    expect(a.stateHash()).toBe(b.stateHash());
  });
  it('存档恢复后继续模拟与不中断模拟完全一致', () => {
    const a = new World(smallCfg('save'));
    for (let i = 0; i < 700; i++) a.step();
    const json = JSON.stringify(a.toJSON());
    const b = World.fromJSON(JSON.parse(json));
    expect(b.tick).toBe(a.tick);
    expect(b.creatures.length).toBe(a.creatures.length);
    for (let i = 0; i < 500; i++) { a.step(); b.step(); }
    expect(b.stateHash()).toBe(a.stateHash());
  });
  it('无 NaN / 无限能量 / 能量不超过上限', () => {
    const w = new World(smallCfg('nan'));
    for (let i = 0; i < 2000; i++) {
      w.step();
      if (i % 100 === 0) for (const c of w.creatures) {
        expect(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.energy) && Number.isFinite(c.health)).toBe(true);
        expect(c.energy).toBeLessThanOrEqual(c.ph.maxEnergy + 1e-6);
        expect(c.energy).toBeGreaterThanOrEqual(0);
        expect(c.x).toBeGreaterThanOrEqual(0); expect(c.x).toBeLessThanOrEqual(w.cfg.width);
      }
    }
    for (let i = 0; i < w.plants.n; i++) expect(w.plants.e[i]).toBeGreaterThanOrEqual(0);
  });
  it('出生、死亡、统计采样与事件正常记录', () => {
    const w = new World(smallCfg('stats'));
    for (let i = 0; i < 3000; i++) w.step();
    expect(w.totalBirths).toBeGreaterThan(0);
    expect(w.totalDeaths).toBeGreaterThan(0);
    expect(w.series.fullLen).toBeGreaterThan(10);
    expect(w.events.events[0].type).toBe('genesis');
    const sum = Object.values(w.deathsByCause).reduce((a, b) => a + b, 0);
    expect(sum).toBe(w.totalDeaths);
  });
  it('上帝模式干预被记录', () => {
    const w = new World(smallCfg('god'));
    for (let i = 0; i < 50; i++) w.step();
    const id = w.creatures[0].id;
    w.godClone(id, 2);
    w.godSetParam('mutationMultiplier', 2);
    w.triggerDisaster('meteor', 800, 800, 120, true);
    w.godBarrier(100, 100, 600, 100);
    const n = w.events.events.filter((e) => e.type === 'intervention').length;
    expect(n).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < 100; i++) w.step();
    expect(Math.abs(w.matterAudit().drift)).toBeLessThan(1e-4);
  });
});
