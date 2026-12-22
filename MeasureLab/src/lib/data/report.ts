/** 实验报告生成：把实验记录渲染为可独立打开、可打印的 HTML 文档（内联 SVG 曲线） */
import type { DataSeries, ExperimentRecord, ParamValue } from './store';

export interface ReportMeta {
  title: string;
  author: string;
  studentId: string;
  className: string;
  teacher: string;
  date: string;
  conclusion: string;
}

/** 本地日期 YYYY-MM-DD（避免 toISOString 的 UTC 偏差） */
export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const defaultReportMeta = (): ReportMeta => ({
  title: '测控技术与仪器虚拟实验报告',
  author: '',
  studentId: '',
  className: '',
  teacher: '',
  date: localDate(),
  conclusion: '',
});

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** 计算“好看”的坐标刻度（1-2-5 步长） */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const d = Math.abs(min) || 1;
    min -= d / 2;
    max += d / 2;
  }
  const raw = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

const fmt = (v: number) => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return v.toExponential(1);
  return String(Number(v.toPrecision(4)));
};

const COLORS = ['#c48a00', '#0891b2', '#db2777', '#16a34a', '#7c3aed', '#ea580c', '#2563eb', '#c026d3'];

/** 将数据序列（第 1 列为横轴）渲染为 SVG 折线图 */
export function seriesToSvg(s: DataSeries, width = 680, height = 260): string {
  const rows = s.rows.filter((r) => r.every((v) => Number.isFinite(v)));
  if (rows.length < 2 || s.columns.length < 2) return '<p class="muted">（数据点不足，无法绘图）</p>';
  const ml = 56;
  const mr = 16;
  const mt = 24;
  const mb = 40;
  const pw = width - ml - mr;
  const ph = height - mt - mb;
  const xs = rows.map((r) => r[0]);
  let ymin = Infinity;
  let ymax = -Infinity;
  for (const r of rows) for (let j = 1; j < r.length; j++) {
    ymin = Math.min(ymin, r[j]);
    ymax = Math.max(ymax, r[j]);
  }
  const xt = niceTicks(Math.min(...xs), Math.max(...xs), 6);
  const yt = niceTicks(ymin, ymax, 5);
  const x0 = xt[0];
  const x1 = xt[xt.length - 1];
  const y0 = yt[0];
  const y1 = yt[yt.length - 1];
  const X = (v: number) => ml + ((v - x0) / (x1 - x0 || 1)) * pw;
  const Y = (v: number) => mt + ph - ((v - y0) / (y1 - y0 || 1)) * ph;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" style="max-width:${width}px" font-family="Consolas, monospace" font-size="10">`);
  parts.push(`<rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="#fff" stroke="#c3cedb"/>`);
  for (const t of xt) {
    const x = X(t).toFixed(1);
    parts.push(`<line x1="${x}" y1="${mt}" x2="${x}" y2="${mt + ph}" stroke="#e5eaf0"/><text x="${x}" y="${mt + ph + 14}" text-anchor="middle" fill="#4a5d73">${fmt(t)}</text>`);
  }
  for (const t of yt) {
    const y = Y(t).toFixed(1);
    parts.push(`<line x1="${ml}" y1="${y}" x2="${ml + pw}" y2="${y}" stroke="#e5eaf0"/><text x="${ml - 6}" y="${Number(y) + 3}" text-anchor="end" fill="#4a5d73">${fmt(t)}</text>`);
  }
  // 抽稀到最多 1200 点
  const step = Math.max(1, Math.floor(rows.length / 1200));
  for (let j = 1; j < s.columns.length; j++) {
    const pts: string[] = [];
    for (let i = 0; i < rows.length; i += step) pts.push(`${X(rows[i][0]).toFixed(1)},${Y(rows[i][j]).toFixed(1)}`);
    parts.push(`<polyline fill="none" stroke="${COLORS[(j - 1) % COLORS.length]}" stroke-width="1.4" points="${pts.join(' ')}"/>`);
  }
  parts.push(`<text x="${ml + pw / 2}" y="${height - 6}" text-anchor="middle" fill="#122033" font-family="Microsoft YaHei, sans-serif" font-size="11">${escapeHtml(s.columns[0])}</text>`);
  // 图例
  let lx = ml + 4;
  for (let j = 1; j < s.columns.length; j++) {
    const label = escapeHtml(s.columns[j]);
    parts.push(`<rect x="${lx}" y="8" width="14" height="3" fill="${COLORS[(j - 1) % COLORS.length]}"/><text x="${lx + 18}" y="13" fill="#122033" font-family="Microsoft YaHei, sans-serif" font-size="10.5">${label}</text>`);
    lx += 30 + label.length * 7;
  }
  parts.push('</svg>');
  return parts.join('');
}

function kvTable(obj: Record<string, ParamValue>, head: [string, string]): string {
  const entries = Object.entries(obj);
  if (!entries.length) return '<p class="muted">（无）</p>';
  const cell = (v: ParamValue) => (typeof v === 'number' ? fmtValue(v) : typeof v === 'boolean' ? (v ? '是' : '否') : escapeHtml(String(v)));
  return `<table><thead><tr><th>${head[0]}</th><th>${head[1]}</th></tr></thead><tbody>${entries
    .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td class="num">${cell(v)}</td></tr>`)
    .join('')}</tbody></table>`;
}

function fmtValue(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-4)) return v.toExponential(4);
  return String(Number(v.toPrecision(6)));
}

function dataPreview(s: DataSeries, maxRows = 12): string {
  const step = Math.max(1, Math.floor(s.rows.length / maxRows));
  const rows = s.rows.filter((_, i) => i % step === 0).slice(0, maxRows);
  return `<table class="data"><thead><tr>${s.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((v) => `<td class="num">${fmtValue(v)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table><p class="muted">共 ${s.rows.length} 行数据，上表为等间隔抽样 ${rows.length} 行。</p>`;
}

export function generateReportHTML(records: ExperimentRecord[], meta: ReportMeta): string {
  const date = (t: number) => new Date(t).toLocaleString('zh-CN', { hour12: false });
  const sections = records
    .map(
      (r, i) => `
<section class="exp">
  <h2>${i + 1}. ${escapeHtml(r.name)}</h2>
  <p class="meta">实验项目：${escapeHtml(r.experimentTitle)}　|　记录时间：${date(r.createdAt)}</p>
  <div class="cols">
    <div><h3>实验参数</h3>${kvTable(r.params, ['参数', '取值'])}</div>
    <div><h3>测量结果</h3>${kvTable(r.metrics, ['指标', '数值'])}</div>
  </div>
  ${r.series
    .map(
      (s) => `<h3>数据曲线：${escapeHtml(s.name)}</h3><figure>${seriesToSvg(s)}<figcaption>图 ${i + 1}-${escapeHtml(s.name)}</figcaption></figure>${dataPreview(s)}`,
    )
    .join('')}
  ${r.notes ? `<h3>实验记录备注</h3><p class="notes">${escapeHtml(r.notes)}</p>` : ''}
</section>`,
    )
    .join('');

  const info = [
    ['实验者', meta.author],
    ['学号', meta.studentId],
    ['班级', meta.className],
    ['指导教师', meta.teacher],
    ['报告日期', meta.date],
    ['实验记录数', String(records.length)],
  ]
    .map(([k, v]) => `<div><span>${k}</span><b>${escapeHtml(v || '—')}</b></div>`)
    .join('');

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(meta.title)}</title>
<style>
body{font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:#122033;max-width:860px;margin:0 auto;padding:32px 28px;line-height:1.6;background:#fff}
h1{text-align:center;font-size:24px;margin:0 0 4px}
.sub{text-align:center;color:#4a5d73;margin:0 0 20px;font-size:13px;letter-spacing:.2em}
.info{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #c3cedb;border-radius:6px;overflow:hidden;margin-bottom:24px}
.info div{padding:8px 12px;border-bottom:1px solid #e5eaf0;border-right:1px solid #e5eaf0;font-size:13px}
.info span{color:#4a5d73;margin-right:8px}
h2{font-size:18px;border-left:4px solid #0e7490;padding-left:10px;margin:28px 0 6px}
h3{font-size:14px;margin:16px 0 8px;color:#0e7490}
.meta{color:#4a5d73;font-size:12px;margin:0 0 8px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:12px}
th,td{border:1px solid #dbe2ea;padding:4px 8px;text-align:left}
th{background:#f1f5f9}
td.num{font-family:Consolas,monospace;text-align:right}
table.data td,table.data th{text-align:right}
figure{margin:8px 0;text-align:center}
figcaption{font-size:12px;color:#4a5d73}
.muted{color:#8a9bb0;font-size:12px}
.notes,.conclusion{white-space:pre-wrap;background:#f6f8fb;border:1px solid #dbe2ea;border-radius:6px;padding:10px 12px;font-size:13px}
footer{margin-top:36px;text-align:center;color:#8a9bb0;font-size:12px}
.exp{page-break-inside:auto}
@media print{body{padding:0}h2{page-break-after:avoid}figure{page-break-inside:avoid}}
</style></head><body>
<h1>${escapeHtml(meta.title)}</h1>
<p class="sub">MEASURELAB VIRTUAL INSTRUMENTATION LAB</p>
<div class="info">${info}</div>
${sections || '<p class="muted">未选择实验记录。</p>'}
<h2>实验结论与分析</h2>
<p class="conclusion">${escapeHtml(meta.conclusion || '（请填写实验结论、误差分析与心得体会）')}</p>
<footer>本报告由 MeasureLab 测控技术与仪器虚拟实验室自动生成 · ${date(Date.now())}</footer>
</body></html>`;
}
