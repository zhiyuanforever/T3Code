// 汇总 .cpuprofile 的自耗时热点：node scripts/prof.cjs <file>
const fs = require('fs');
const p = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const byId = {}; p.nodes.forEach((n) => (byId[n.id] = n));
const t = {};
p.samples.forEach((s, i) => { t[s] = (t[s] || 0) + (p.timeDeltas[i] || 0); });
const self = {};
for (const id in t) { const n = byId[id]; const k = `${n.callFrame.functionName || '(anon)'} L${n.callFrame.lineNumber}`; self[k] = (self[k] || 0) + t[id]; }
const tot = Object.values(self).reduce((a, b) => a + b, 0);
Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log((v / tot * 100).toFixed(1) + '%', k));
