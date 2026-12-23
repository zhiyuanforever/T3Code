/**
 * 运行一次真实模拟并生成离线静态可视化报告（HTML，不依赖外部 CDN）。
 * 用法：node dist-cli/snapshot.mjs [seed] [ticks] [outHtml]
 */
import fs from 'node:fs';
import path from 'node:path';
import { World } from '../src/sim/world';
import { defaultConfig } from '../src/sim/config';
import { BIOME_NAMES } from '../src/sim/terrain';
import { T, PART } from '../src/sim/genome';
import { DEATH_CAUSE_NAMES, DeathCause } from '../src/sim/creature';
import { dietClass, DIET_CLASS_NAMES } from '../src/sim/phenotype';

const seed = process.argv[2] ?? 's1';
const ticks = Number(process.argv[3] ?? 15000);
const outPath = process.argv[4] ?? 'docs/snapshot-s1.html';

const t0 = Date.now();
const w = new World(defaultConfig(seed, 'medium'));
for (let i = 0; i < ticks; i++) {
  w.step();
  if (w.creatures.length === 0) break;
}
const elapsedSec = (Date.now() - t0) / 1000;
const sum = w.summary();
const audit = w.matterAudit();

// 采样时间序列
const col = (k: any) => w.series.column(k, 'full').map((v) => Math.round(v * 100) / 100);
const ts = {
  tick: col('tick'),
  pop: col('pop'),
  species: col('species'),
  plants: col('plants'),
  avgSize: col('avgSize'),
  avgSpeed: col('avgSpeed'),
  avgGen: col('avgGen'),
  maxGen: col('maxGen'),
  avgBrainHidden: col('avgBrainHidden'),
  avgBrainConns: col('avgBrainConns'),
  diversity: col('diversity'),
  temp: col('temp'),
  plantMatter: col('plantMatter'),
  nutrients: col('nutrients'),
  creatureMatter: col('creatureMatter'),
};

// 地形数据（200x140）
const terrainData = {
  cols: w.terrain.cols,
  rows: w.terrain.rows,
  width: w.cfg.width,
  height: w.cfg.height,
  biome: Array.from(w.terrain.biome),
  elev: Array.from(w.terrain.elevation, (v) => Math.round(v * 100)),
};

// 植物抽样（最多 4000 株，避免 HTML 过大）
const pStep = Math.max(1, Math.floor(w.plants.n / 4000));
const plantsData: number[] = [];
for (let i = 0; i < w.plants.n; i += pStep) {
  plantsData.push(Math.round(w.plants.x[i]), Math.round(w.plants.y[i]), w.plants.type[i], Math.round(w.plants.e[i] * 10) / 10);
}

// 生物全量数据（用于地图渲染）
const creaturesData = w.creatures.map((c) => ({
  id: c.id,
  x: Math.round(c.x),
  y: Math.round(c.y),
  h: Math.round(c.heading * 100) / 100,
  r: Math.round(c.ph.radius * 10) / 10,
  el: Math.round(c.genome.t[T.ELONG] * 100) / 100,
  seg: c.ph.segments,
  hue: Math.round(c.genome.t[T.HUE] * 360),
  sat: Math.round((45 + c.genome.t[T.SAT] * 50)),
  lit: Math.round((38 + c.genome.t[T.LIGHT] * 40)),
  alp: Math.round((0.45 + c.genome.t[T.ALPHA] * 0.55) * 100) / 100,
  arm: Math.round(c.genome.t[T.ARMOR] * 100) / 100,
  jaw: Math.round(c.genome.t[T.JAW] * 100) / 100,
  sp: c.speciesId,
  gen: c.generation,
  parts: c.genome.parts.map((p) => [p.k, Math.round(p.pos * 100) / 100, Math.round(p.size * 100) / 100]),
}));

// 挑出 6 个代表性个体做“显微镜特写”（各物种代表 + 最高世代 + 最多后代）
const pickedIds = new Set<number>();
const specimens: any[] = [];
const pushSpec = (c: typeof w.creatures[number] | undefined, tag: string) => {
  if (!c || pickedIds.has(c.id)) return;
  pickedIds.add(c.id);
  const sp = w.species.map.get(c.speciesId);
  specimens.push({
    tag,
    id: c.id,
    speciesName: sp?.name ?? `物种${c.speciesId}`,
    gen: c.generation,
    age: c.age,
    lifespan: c.ph.lifespan,
    radius: Math.round(c.ph.radius * 10) / 10,
    speed: Math.round(c.maxSpeed() * 30 * 10) / 10,
    diet: DIET_CLASS_NAMES[dietClass(c.genome.t[T.DIET], c.plantEaten, c.meatEaten, c.corpseEaten)],
    children: c.children,
    kills: c.kills,
    hidden: c.brain.hidden,
    conns: c.brain.enabledConns,
    rec: c.brain.recurrentConns,
    hue: Math.round(c.genome.t[T.HUE] * 360),
    sat: Math.round(45 + c.genome.t[T.SAT] * 50),
    lit: Math.round(38 + c.genome.t[T.LIGHT] * 40),
    alp: Math.round((0.45 + c.genome.t[T.ALPHA] * 0.55) * 100) / 100,
    el: Math.round(c.genome.t[T.ELONG] * 100) / 100,
    seg: c.ph.segments,
    arm: Math.round(c.genome.t[T.ARMOR] * 100) / 100,
    jaw: Math.round(c.genome.t[T.JAW] * 100) / 100,
    parts: c.genome.parts.map((p) => [p.k, Math.round(p.pos * 100) / 100, Math.round(p.size * 100) / 100]),
    partSummary: {
      eyes: c.ph.partCounts[PART.EYE],
      legs: c.ph.partCounts[PART.LEG],
      fins: c.ph.partCounts[PART.FIN],
      tails: c.ph.partCounts[PART.TAIL],
      spikes: c.ph.partCounts[PART.SPIKE],
      antennas: c.ph.partCounts[PART.ANTENNA],
    },
  });
};

const sortedByGen = [...w.creatures].sort((a, b) => b.generation - a.generation);
const sortedByKids = [...w.creatures].sort((a, b) => b.children - a.children);
const sortedBySize = [...w.creatures].sort((a, b) => b.ph.radius - a.ph.radius);
const sortedBySpeed = [...w.creatures].sort((a, b) => b.maxSpeed() - a.maxSpeed());
pushSpec(sortedByGen[0], '最高世代');
pushSpec(sortedByKids[0], '最多后代');
pushSpec(sortedBySize[0], '最大体型');
pushSpec(sortedBySpeed[0], '最快速度');
for (const sp of w.species.alive().sort((a, b) => b.count - a.count)) {
  if (specimens.length >= 6) break;
  pushSpec(w.creatures.find((c) => c.speciesId === sp.id), `现存物种 (${sp.count}只)`);
}

const deaths = Object.entries(w.deathsByCause)
  .sort((a, b) => b[1] - a[1])
  .map(([k, v]) => ({ name: DEATH_CAUSE_NAMES[k as DeathCause] ?? k, value: v }));

const events = w.events.events
  .filter((e) => e.importance >= 2)
  .slice(-14)
  .map((e) => ({ tick: e.tick, title: e.title, text: e.text, imp: e.importance }));

const payload = {
  meta: {
    seed,
    ticks: w.tick,
    days: (w.tick / w.params.dayLength).toFixed(1),
    elapsedSec: elapsedSec.toFixed(1),
    tps: Math.round(w.tick / Math.max(0.1, elapsedSec)),
    pop: sum.pop,
    species: sum.species,
    speciesCreated: w.species.nextId - 1,
    extinctSpecies: w.countExtinct(),
    plants: sum.plants,
    births: sum.totalBirths,
    deaths: sum.totalDeaths,
    kills: w.totalKills,
    maxGen: sum.maxGen,
    avgGen: sum.avgGen.toFixed(1),
    driftPct: (audit.drift * 100).toFixed(4) + '%',
    dominant: sum.dominant ? `${sum.dominant.name}（${sum.dominant.count}）` : '无',
  },
  terrain: terrainData,
  biomeNames: BIOME_NAMES,
  plants: plantsData,
  creatures: creaturesData,
  specimens,
  ts,
  deaths,
  events,
};

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>EvoGenesis 现阶段演化快照 · 种子 ${seed}</title>
<style>
  :root {
    --bg: #070d17; --panel: #0e1726; --border: #1e2f4d;
    --text: #e2ecf8; --muted: #8aa0be; --cyan: #38bdf8; --emerald: #34d399; --amber: #fbbf24; --rose: #fb7185;
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px; background: radial-gradient(circle at 15% 0%, #10203a, var(--bg) 55%); color: var(--text); font-family: "Segoe UI", "Microsoft YaHei", sans-serif; line-height: 1.5; }
  .wrap { max-width: 1320px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 16px; border-bottom: 1px solid var(--border); padding-bottom: 12px; }
  h1 { margin: 0; font-size: 22px; letter-spacing: .5px; color: #f8fafc; }
  h1 span { color: var(--cyan); font-weight: 500; font-size: 14px; margin-left: 10px; }
  .sub { color: var(--muted); font-size: 13px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 10px; margin-bottom: 16px; }
  .kpi { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
  .kpi .l { font-size: 11px; color: var(--muted); }
  .kpi .v { font-size: 20px; font-weight: 700; margin-top: 2px; color: #f8fafc; }
  .kpi .s { font-size: 11px; color: var(--emerald); }
  .grid2 { display: grid; grid-template-columns: 1.35fr 1fr; gap: 14px; margin-bottom: 14px; }
  .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 14px; }
  @media (max-width: 980px) { .grid2, .grid3 { grid-template-columns: 1fr; } }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 14px; }
  .card h2 { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: #cbd5e1; display: flex; justify-content: space-between; align-items: center; }
  .card h2 small { color: var(--muted); font-weight: 400; font-size: 11px; }
  canvas.world { width: 100%; height: auto; display: block; border-radius: 8px; border: 1px solid #1b2a44; background: #040914; }
  .legend { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; font-size: 11px; color: var(--muted); }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
  .specs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .spec { display: flex; gap: 10px; align-items: center; background: #0a1220; border: 1px solid #192842; border-radius: 9px; padding: 8px; }
  .spec canvas { flex: 0 0 74px; border-radius: 8px; background: radial-gradient(circle, #12243b, #060b14); border: 1px solid #1d3254; }
  .spec .info { font-size: 11.5px; min-width: 0; }
  .spec .tag { display: inline-block; font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(56,189,248,.16); color: var(--cyan); margin-bottom: 3px; }
  .spec .name { font-weight: 600; color: #f1f5f9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .spec .meta { color: var(--muted); font-size: 11px; }
  canvas.chart { width: 100%; height: 190px; display: block; }
  .bars { display: flex; flex-direction: column; gap: 7px; }
  .bar-row { display: grid; grid-template-columns: 74px 1fr 56px; align-items: center; gap: 8px; font-size: 12px; }
  .bar-track { height: 10px; background: #0a1220; border-radius: 99px; overflow: hidden; border: 1px solid #1a2a45; }
  .bar-fill { height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--cyan), var(--emerald)); }
  .events { max-height: 210px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
  .ev { padding: 6px 9px; border-radius: 7px; background: #0a1220; border-left: 3px solid var(--cyan); }
  .ev.imp3 { border-left-color: var(--amber); }
  .ev .t { color: var(--muted); font-size: 11px; margin-right: 6px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>EvoGenesis —— 生命起源 <span>核心引擎实测快照</span></h1>
      <div class="sub">种子 <b>${payload.meta.seed}</b> · 模拟 <b>${payload.meta.ticks.toLocaleString()}</b> ticks（约 ${payload.meta.days} 天）· 耗时 ${payload.meta.elapsedSec}s（${payload.meta.tps} ticks/s）· 全部为真实模拟数据</div>
    </div>
    <div class="sub">物质守恒误差：<b>${payload.meta.driftPct}</b></div>
  </header>

  <section class="kpis">
    <div class="kpi"><div class="l">现存生物</div><div class="v">${payload.meta.pop}</div><div class="s">累计诞生 ${payload.meta.births.toLocaleString()}</div></div>
    <div class="kpi"><div class="l">现存物种</div><div class="v">${payload.meta.species}</div><div class="s">累计分化 ${payload.meta.speciesCreated} · 灭绝 ${payload.meta.extinctSpecies}</div></div>
    <div class="kpi"><div class="l">演化世代</div><div class="v">最高 ${payload.meta.maxGen}</div><div class="s">平均 ${payload.meta.avgGen} 代</div></div>
    <div class="kpi"><div class="l">植物数量</div><div class="v">${payload.meta.plants.toLocaleString()}</div><div class="s">主生产力基础</div></div>
    <div class="kpi"><div class="l">累计捕杀</div><div class="v">${payload.meta.kills}</div><div class="s">累计死亡 ${payload.meta.deaths.toLocaleString()}</div></div>
    <div class="kpi"><div class="l">优势物种</div><div class="v" style="font-size:15px;margin-top:6px">${payload.meta.dominant}</div><div class="s">自然选择结果</div></div>
  </section>

  <section class="grid2">
    <div class="card">
      <h2>二维生态世界俯视图 <small>4000×2800 程序化地形 + 植物 + ${payload.meta.pop} 个现存生物</small></h2>
      <canvas id="worldMap" class="world" width="800" height="560"></canvas>
      <div class="legend">
        <span><i class="dot" style="background:#0c2d48"></i>深海</span>
        <span><i class="dot" style="background:#145374"></i>浅海/湖河</span>
        <span><i class="dot" style="background:#3d6b47"></i>草原</span>
        <span><i class="dot" style="background:#214e34"></i>森林</span>
        <span><i class="dot" style="background:#a68a56"></i>沙漠</span>
        <span><i class="dot" style="background:#5c6670"></i>山地/岩石</span>
        <span><i class="dot" style="background:#b8c7d4"></i>冰原</span>
        <span><i class="dot" style="background:#5ef2a0"></i>植物</span>
        <span><i class="dot" style="background:#fff;border-radius:50%"></i>生物（颜色/大小由基因决定）</span>
      </div>
    </div>
    <div class="card">
      <h2>代表性个体显微镜特写 <small>按真实基因程序化绘制身体形态</small></h2>
      <div id="specimens" class="specs"></div>
    </div>
  </section>

  <section class="grid3">
    <div class="card">
      <h2>种群与物种数量曲线 <small>全程采样</small></h2>
      <canvas id="cPop" class="chart" width="400" height="190"></canvas>
    </div>
    <div class="card">
      <h2>性状演化趋势 <small>平均速度 · 平均体型 · 最高世代</small></h2>
      <canvas id="cTrait" class="chart" width="400" height="190"></canvas>
    </div>
    <div class="card">
      <h2>生态物质循环与守恒 <small>土壤营养 · 植物 · 生物总量</small></h2>
      <canvas id="cMatter" class="chart" width="400" height="190"></canvas>
    </div>
  </section>

  <section class="grid2">
    <div class="card">
      <h2>死因统计分布 <small>累计 ${payload.meta.deaths.toLocaleString()} 次死亡</small></h2>
      <div id="deaths" class="bars"></div>
    </div>
    <div class="card">
      <h2>重要演化事件记录 <small>由模拟自动捕获</small></h2>
      <div id="events" class="events"></div>
    </div>
  </section>
</div>

<script>
const D = ${JSON.stringify(payload)};

const BIOME_COLORS = [
  [10, 38, 66],    // 0 深海
  [21, 78, 112],   // 1 浅海
  [24, 96, 130],   // 2 湖泊
  [36, 122, 160],  // 3 河流
  [164, 148, 108], // 4 沙滩
  [58, 102, 68],   // 5 草原
  [32, 76, 52],    // 6 森林
  [158, 132, 84],  // 7 沙漠
  [92, 110, 104],  // 8 苔原
  [90, 96, 104],   // 9 山地
  [66, 70, 78],    // 10 岩石
  [178, 194, 208], // 11 冰原
  [44, 82, 72],    // 12 沼泽
];

// 1. 绘制世界地图
(function drawWorld() {
  const cv = document.getElementById('worldMap');
  const ctx = cv.getContext('2d');
  const { cols, rows, biome, elev, width, height } = D.terrain;
  const off = document.createElement('canvas');
  off.width = cols; off.height = rows;
  const octx = off.getContext('2d');
  const img = octx.createImageData(cols, rows);
  for (let i = 0; i < biome.length; i++) {
    const c = BIOME_COLORS[biome[i]] || [80, 80, 80];
    const shade = 0.85 + (elev[i] / 100) * 0.3;
    img.data[i * 4] = Math.min(255, c[0] * shade);
    img.data[i * 4 + 1] = Math.min(255, c[1] * shade);
    img.data[i * 4 + 2] = Math.min(255, c[2] * shade);
    img.data[i * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, cv.width, cv.height);

  const sx = cv.width / width, sy = cv.height / height;
  // 植物
  const p = D.plants;
  for (let i = 0; i < p.length; i += 4) {
    const x = p[i] * sx, y = p[i + 1] * sy, t = p[i + 2];
    ctx.fillStyle = t === 2 ? 'rgba(64,220,190,0.45)' : t === 1 ? 'rgba(52,211,153,0.55)' : 'rgba(134,239,172,0.42)';
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  // 生物
  for (const c of D.creatures) {
    const x = c.x * sx, y = c.y * sy;
    const r = Math.max(2.2, c.r * sx * 1.45);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(c.h);
    ctx.fillStyle = \`hsla(\${c.hue},\${c.sat}%,\${c.lit}%,\${Math.min(1, c.alp + 0.15)})\`;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (1 + c.el * 0.55), r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }
})();

// 2. 绘制单个生物特写（基于基因身体结构）
function drawCreatureIcon(cv, s) {
  const ctx = cv.getContext('2d');
  const cx = cv.width / 2, cy = cv.height / 2;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.translate(cx, cy);
  const rx = 14 + s.el * 9;
  const ry = 11;
  // 尾巴 & 鳍 & 足 & 尖刺
  for (const [k, pos, size] of s.parts) {
    const px = (pos - 0.5) * rx * 1.6;
    const sz = 4 + size * 8;
    ctx.strokeStyle = \`hsla(\${s.hue},\${s.sat}%,\${Math.min(88, s.lit + 18)}%,0.85)\`;
    ctx.lineWidth = 1.6;
    if (k === 5) { // 尾巴
      ctx.beginPath(); ctx.moveTo(-rx * 0.85, 0); ctx.quadraticCurveTo(-rx - sz, -sz * 0.5, -rx - sz * 1.4, 0); ctx.stroke();
    } else if (k === 2) { // 鳍
      ctx.fillStyle = \`hsla(\${s.hue},\${s.sat}%,\${s.lit + 10}%,0.45)\`;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(px, side * (ry + sz * 0.3), sz * 0.7, sz * 0.35, side * 0.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (k === 3) { // 足
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(px, side * ry * 0.8); ctx.lineTo(px - 2, side * (ry + sz * 0.7)); ctx.stroke();
      }
    } else if (k === 4) { // 尖刺
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(px, side * ry * 0.8); ctx.lineTo(px + 2, side * (ry + sz * 0.65)); ctx.stroke();
      }
    } else if (k === 1) { // 触角
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(rx * 0.8, side * 3); ctx.quadraticCurveTo(rx + sz * 0.6, side * (4 + sz * 0.6), rx + sz * 1.1, side * (6 + sz * 0.4)); ctx.stroke();
      }
    }
  }
  // 分节身体
  const segs = Math.max(1, Math.min(6, s.seg));
  for (let i = segs - 1; i >= 0; i--) {
    const f = segs === 1 ? 0 : (i / (segs - 1)) * 2 - 1;
    const x = -f * rx * 0.55;
    const sr = 1 - Math.abs(f) * 0.28;
    ctx.fillStyle = \`hsla(\${s.hue},\${s.sat}%,\${s.lit}%,\${s.alp})\`;
    ctx.beginPath();
    ctx.ellipse(x, 0, (rx / Math.sqrt(segs)) * 1.15 * sr, ry * sr, 0, 0, Math.PI * 2);
    ctx.fill();
    if (s.arm > 0.35) {
      ctx.strokeStyle = \`rgba(226,232,240,\${0.25 + s.arm * 0.5})\`;
      ctx.lineWidth = 1.2 + s.arm;
      ctx.stroke();
    }
  }
  // 颚
  if (s.jaw > 0.3) {
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(rx * 0.85, side * 3); ctx.lineTo(rx + 4 + s.jaw * 5, side * 1.5); ctx.stroke();
    }
  }
  // 眼睛
  const eyes = Math.max(0, s.partSummary.eyes);
  for (let e = 0; e < Math.min(4, eyes); e++) {
    const side = e % 2 === 0 ? -1 : 1;
    const row = Math.floor(e / 2);
    const ex = rx * (0.55 - row * 0.25), ey = side * (3.5 + row * 2.5);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 2.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#05080f'; ctx.beginPath(); ctx.arc(ex + 0.7, ey, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const specBox = document.getElementById('specimens');
for (const s of D.specimens) {
  const el = document.createElement('div');
  el.className = 'spec';
  el.innerHTML = \`<canvas width="74" height="74"></canvas><div class="info"><div class="tag">\${s.tag}</div><div class="name">\${s.speciesName} #\${s.id}</div><div class="meta">第 \${s.gen} 代 · \${s.diet} · 半径 \${s.radius}</div><div class="meta">速度 \${s.speed} · 后代 \${s.children} · 脑 \${s.hidden}隐/\${s.conns}连</div></div>\`;
  specBox.appendChild(el);
  drawCreatureIcon(el.querySelector('canvas'), s);
}

// 3. 轻量折线图绘制器
function drawLines(canvasId, xVals, series) {
  const cv = document.getElementById(canvasId);
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const pad = { l: 42, r: 12, t: 24, b: 24 };
  ctx.clearRect(0, 0, W, H);
  if (!xVals.length) return;
  // 网格
  ctx.strokeStyle = '#18263f'; ctx.lineWidth = 1;
  for (let g = 0; g <= 4; g++) {
    const y = pad.t + (H - pad.t - pad.b) * (g / 4);
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
  }
  // 图例
  let lx = pad.l;
  ctx.font = '11px "Segoe UI", sans-serif';
  for (const s of series) {
    ctx.fillStyle = s.color; ctx.fillRect(lx, 7, 10, 3);
    ctx.fillStyle = '#cbd5e1'; ctx.fillText(s.label, lx + 14, 12);
    lx += ctx.measureText(s.label).width + 26;
  }
  // 按轴分组归一化
  const groups = {};
  for (const s of series) {
    const g = s.axis || 0;
    if (!groups[g]) groups[g] = { min: Infinity, max: -Infinity };
    for (const v of s.data) { if (v < groups[g].min) groups[g].min = v; if (v > groups[g].max) groups[g].max = v; }
  }
  for (const g in groups) {
    if (groups[g].min === groups[g].max) { groups[g].min -= 1; groups[g].max += 1; }
    groups[g].min = Math.min(0, groups[g].min);
  }
  // 左侧刻度（主轴 0）
  const g0 = groups[0];
  ctx.fillStyle = '#7e93b2'; ctx.font = '10px sans-serif'; ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = g0.max - (g0.max - g0.min) * (i / 4);
    const y = pad.t + (H - pad.t - pad.b) * (i / 4) + 3;
    ctx.fillText(v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(v < 10 ? 1 : 0), pad.l - 5, y);
  }
  // X 轴首尾
  ctx.textAlign = 'left'; ctx.fillText('0', pad.l, H - 7);
  ctx.textAlign = 'right'; ctx.fillText(xVals[xVals.length - 1] + ' tick', W - pad.r, H - 7);

  for (const s of series) {
    const g = groups[s.axis || 0];
    ctx.strokeStyle = s.color; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < s.data.length; i++) {
      const x = pad.l + (W - pad.l - pad.r) * (i / Math.max(1, s.data.length - 1));
      const y = pad.t + (H - pad.t - pad.b) * (1 - (s.data[i] - g.min) / (g.max - g.min));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

drawLines('cPop', D.ts.tick, [
  { label: '生物数', data: D.ts.pop, color: '#38bdf8', axis: 0 },
  { label: '物种数', data: D.ts.species, color: '#fbbf24', axis: 1 },
]);
drawLines('cTrait', D.ts.tick, [
  { label: '平均速度', data: D.ts.avgSpeed, color: '#34d399', axis: 0 },
  { label: '平均体型', data: D.ts.avgSize, color: '#a78bfa', axis: 1 },
  { label: '最高世代', data: D.ts.maxGen, color: '#fb7185', axis: 2 },
]);
drawLines('cMatter', D.ts.tick, [
  { label: '土壤营养', data: D.ts.nutrients, color: '#fbbf24', axis: 0 },
  { label: '植物物质', data: D.ts.plantMatter, color: '#34d399', axis: 0 },
  { label: '生物物质', data: D.ts.creatureMatter, color: '#38bdf8', axis: 1 },
]);

// 4. 死因条形图
const maxD = Math.max(1, ...D.deaths.map((d) => d.value));
const dBox = document.getElementById('deaths');
for (const d of D.deaths) {
  const row = document.createElement('div');
  row.className = 'bar-row';
  row.innerHTML = \`<div>\${d.name}</div><div class="bar-track"><div class="bar-fill" style="width:\${(d.value / maxD * 100).toFixed(1)}%"></div></div><div style="text-align:right;color:#cbd5e1">\${d.value}</div>\`;
  dBox.appendChild(row);
}

// 5. 事件列表
const eBox = document.getElementById('events');
for (const e of D.events.slice().reverse()) {
  const div = document.createElement('div');
  div.className = 'ev' + (e.imp >= 3 ? ' imp3' : '');
  div.innerHTML = \`<span class="t">[\${e.tick} tick]</span><b>\${e.title}</b>：\${e.text}\`;
  eBox.appendChild(div);
}
</script>
</body>
</html>`;

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Snapshot saved -> ${path.resolve(outPath)} (${(html.length / 1024).toFixed(1)} KB), ticks=${w.tick}, pop=${sum.pop}, species=${sum.species}, maxGen=${sum.maxGen}, elapsed=${elapsedSec.toFixed(1)}s`);
