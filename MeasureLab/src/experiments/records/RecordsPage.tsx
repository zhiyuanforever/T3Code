import { useMemo, useRef, useState } from 'react';
import { LabPage, type ExperimentDoc } from '@/components/LabPage';
import { Panel, Button, Badge, Select, toast } from '@/components/ui';
import { EChart } from '@/components/EChart';
import { baseOption, axis, line, fmtNum } from '@/components/chart';
import { Icon } from '@/components/icons';
import { useRecords } from '@/hooks';
import { useTheme } from '@/theme';
import { deleteRecord, clearRecords, importRecords, updateRecord, loadRecords, type ExperimentRecord } from '@/lib/data/store';
import { downloadCSV, downloadText, timestampForFile } from '@/lib/data/csv';
import { generateReportHTML, defaultReportMeta, type ReportMeta } from '@/lib/data/report';
import { EXPERIMENTS } from '@/experiments/registry';
import './records.css';

const doc: ExperimentDoc = {
  objective: ['掌握实验数据的记录、整理与导出方法', '学会对实验数据进行可视化与对比分析', '能够规范撰写测控类实验报告'],
  principle: [
    <>
      在各实验页面点击右上角 <strong>「保存记录」</strong>，系统会把当前的实验参数、自动测量结果以及曲线数据（每条序列最多 4000 行，超出部分等间隔抽取）保存到浏览器本地存储（localStorage），关闭浏览器后依然保留。
    </>,
    <>
      <strong>CSV（逗号分隔值）</strong>是最通用的数据交换格式，可以直接用 Excel、MATLAB、Python（pandas）、Origin 打开。导出文件带 UTF-8 BOM，Excel 打开中文列名不会乱码。第一行为列名（含单位），其后每行为一个采样点。
    </>,
    <>
      <strong>实验报告</strong>按照“实验信息 → 实验参数 → 测量结果 → 数据曲线 → 数据表 → 结论分析”的规范结构自动生成，曲线以矢量 SVG 内嵌，可下载为独立 HTML 文件，也可以在浏览器中打印并“另存为 PDF”。
    </>,
    <>
      <strong>JSON 备份</strong>包含全部记录的完整信息，可在另一台电脑上导入恢复，导入时会根据记录编号自动去重。
    </>,
  ],
  formulas: [
    { tex: '\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i', desc: '算术平均值，用于多次重复测量结果的最佳估计。' },
    { tex: 's = \\sqrt{\\frac{1}{n-1}\\sum_{i=1}^{n}(x_i-\\bar{x})^2}', desc: '实验标准差（贝塞尔公式），表征单次测量的分散性。' },
    { tex: 'u_A = \\frac{s}{\\sqrt{n}}', desc: 'A 类标准不确定度：平均值的实验标准差。' },
    { tex: 'U = k\\,u_c,\\quad u_c=\\sqrt{u_A^2+u_B^2}', desc: '扩展不确定度，包含因子 k 通常取 2（约 95% 置信概率）。' },
    { tex: '\\delta = \\frac{x - x_0}{x_0}\\times 100\\%', desc: '相对误差，x₀ 为约定真值或理论值。' },
  ],
  steps: [
    '在任一实验页面调整参数，得到需要记录的实验现象。',
    '点击「保存记录」，填写记录名称和备注，确认保存。',
    '进入本页面，在左侧记录列表中查看、筛选、重命名或删除记录。',
    '选中一条记录，在右侧查看参数、测量结果和数据曲线，可单独导出 CSV。',
    '勾选需要写入报告的多条记录，填写实验者信息与实验结论。',
    '点击「生成报告预览」，确认无误后下载 HTML 报告或打印为 PDF。',
    '定期使用「导出备份」保存 JSON 文件，防止浏览器数据被清除。',
  ],
  params: [
    { name: '记录名称', desc: '默认格式为“实验名 #序号”，可在保存时或本页修改。' },
    { name: '数据序列', unit: '行', range: '≤ 4000', desc: '每条曲线保存的数据点数上限，超出时等间隔抽取。' },
    { name: '报告信息', desc: '实验者、学号、班级、指导教师、日期与实验结论，会写入报告页眉与结论部分。' },
  ],
  questions: ['为什么数据导出时要在列名中标注单位？', '等间隔抽取会对频谱分析结果产生什么影响？', '如何根据多次测量结果正确表示测量结果及其不确定度？'],
};

function SeriesChart({ rec, index }: { rec: ExperimentRecord; index: number }) {
  const { palette } = useTheme();
  const s = rec.series[index];
  const option = useMemo(() => {
    if (!s) return {};
    return {
      ...baseOption(palette, { legend: true, grid: { bottom: 46 } }),
      xAxis: axis(palette, { name: s.columns[0], scale: true }),
      yAxis: axis(palette, { name: '', scale: true }),
      series: s.columns.slice(1).map((c, j) => line(c, s.rows.map((r) => [r[0], r[j + 1]]), palette.series[j % palette.series.length])),
    };
  }, [s, palette]);
  if (!s) return <p className="muted small">该记录没有曲线数据。</p>;
  return <EChart option={option} height={280} />;
}

const META_FIELDS: [keyof ReportMeta, string][] = [
  ['title', '报告标题'],
  ['author', '实验者'],
  ['studentId', '学号'],
  ['className', '班级'],
  ['teacher', '指导教师'],
  ['date', '日期'],
];

export default function RecordsPage() {
  const records = useRecords();
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [seriesIdx, setSeriesIdx] = useState(0);
  const [meta, setMeta] = useState<ReportMeta>(defaultReportMeta);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const list = records.filter((r) => (filter === 'all' || r.experimentId === filter) && (!query || r.name.includes(query) || r.experimentTitle.includes(query)));
  const active = records.find((r) => r.id === activeId) ?? list[0];
  const selected = records.filter((r) => checked.has(r.id));
  const sIdx = active ? Math.min(seriesIdx, Math.max(0, active.series.length - 1)) : 0;

  const toggle = (id: string) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const reportRecords = selected.length ? selected : active ? [active] : [];
  const buildReport = () => generateReportHTML(reportRecords, meta);

  const exportBackup = () => {
    downloadText(`MeasureLab-备份-${timestampForFile()}.json`, JSON.stringify(records, null, 1), 'application/json');
    toast(`已导出 ${records.length} 条记录`);
  };
  const onImport = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data)) throw new Error('文件内容不是记录数组');
      const before = loadRecords().length;
      importRecords(data as ExperimentRecord[]);
      toast(`导入完成，新增 ${loadRecords().length - before} 条记录`);
    } catch (e) {
      toast(`导入失败：${(e as Error).message}`, 'danger');
    }
  };

  const expCounts = useMemo(() => {
    const m = new Map<string, number>();
    records.forEach((r) => m.set(r.experimentId, (m.get(r.experimentId) ?? 0) + 1));
    return m;
  }, [records]);

  return (
    <LabPage
      id="records"
      doc={doc}
      actions={
        <>
          <Button icon="upload" onClick={() => fileRef.current?.click()}>
            导入备份
          </Button>
          <Button icon="download" onClick={exportBackup} disabled={!records.length}>
            导出备份
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImport(f);
              e.target.value = '';
            }}
          />
        </>
      }
    >
      <div className="lab-layout rec-layout">
        <div className="lab-controls">
          <Panel
            title="实验记录"
            subtitle={`${records.length} 条`}
            actions={
              records.length > 0 && (
                <Button
                  variant="danger"
                  icon="trash"
                  onClick={() => {
                    if (confirm('确定清空全部实验记录？此操作不可撤销。')) {
                      clearRecords();
                      setChecked(new Set());
                    }
                  }}
                  title="清空全部"
                  aria-label="清空全部记录"
                />
              )
            }
          >
            <div className="stack">
              <input className="rec-search" placeholder="搜索记录名称…" value={query} onChange={(e) => setQuery(e.target.value)} />
              <Select
                label="按实验筛选"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: `全部实验 (${records.length})` },
                  ...EXPERIMENTS.filter((e) => e.id !== 'records').map((e) => ({ value: e.id, label: `${e.title} (${expCounts.get(e.id) ?? 0})` })),
                ]}
              />
              {list.length === 0 ? (
                <div className="rec-empty">
                  <Icon name="records" size={36} />
                  <p>暂无实验记录</p>
                  <span>在任意实验页面点击「保存记录」即可在此管理数据。</span>
                  <a className="btn btn-primary" href="#/oscilloscope">
                    去做实验
                  </a>
                </div>
              ) : (
                <ul className="rec-list" data-testid="record-list">
                  {list.map((r) => (
                    <li key={r.id} className={active?.id === r.id ? 'active' : ''} onClick={() => setActiveId(r.id)}>
                      <input type="checkbox" checked={checked.has(r.id)} onChange={() => toggle(r.id)} onClick={(e) => e.stopPropagation()} aria-label="选入报告" />
                      <div className="rec-item">
                        <strong>{r.name}</strong>
                        <span>
                          {r.experimentTitle} · {new Date(r.createdAt).toLocaleString('zh-CN', { hour12: false })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {list.length > 0 && (
                <div className="row small">
                  <button className="link-btn" onClick={() => setChecked(new Set(list.map((r) => r.id)))}>
                    全选
                  </button>
                  <button className="link-btn" onClick={() => setChecked(new Set())}>
                    取消选择
                  </button>
                  <span className="spacer" />
                  <span className="muted">已选 {checked.size} 条用于报告</span>
                </div>
              )}
            </div>
          </Panel>
        </div>

        <div className="lab-main">
          {active ? (
            <Panel
              title={active.name}
              subtitle={active.experimentTitle}
              actions={
                <>
                  <Button
                    icon="report"
                    onClick={() => {
                      const n = prompt('重命名记录', active.name);
                      if (n && n.trim()) updateRecord(active.id, { name: n.trim() });
                    }}
                  >
                    重命名
                  </Button>
                  <a className="btn btn-default" href={`#/${active.experimentId}`}>
                    <Icon name="play" size={14} />
                    <span>打开实验</span>
                  </a>
                  <Button
                    variant="danger"
                    icon="trash"
                    onClick={() => {
                      deleteRecord(active.id);
                      setActiveId(null);
                      toast('记录已删除', 'warn');
                    }}
                  >
                    删除
                  </Button>
                </>
              }
            >
              <div className="grid-2">
                <div>
                  <h4 className="rec-h">实验参数</h4>
                  <KV obj={active.params} />
                </div>
                <div>
                  <h4 className="rec-h">测量结果</h4>
                  <KV obj={active.metrics} />
                </div>
              </div>
              {active.notes && <p className="rec-notes">{active.notes}</p>}
              {active.series.length > 0 && (
                <>
                  <div className="row rec-series-bar">
                    <h4 className="rec-h">数据曲线</h4>
                    <div className="spacer" />
                    {active.series.length > 1 && (
                      <select value={sIdx} onChange={(e) => setSeriesIdx(Number(e.target.value))} className="rec-select" aria-label="选择数据序列">
                        {active.series.map((s, i) => (
                          <option key={i} value={i}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button
                      icon="download"
                      onClick={() => {
                        const s = active.series[sIdx];
                        downloadCSV(`${active.name}-${s.name}`, s.columns, s.rows);
                        toast('CSV 已导出');
                      }}
                    >
                      导出 CSV
                    </Button>
                  </div>
                  <SeriesChart rec={active} index={sIdx} />
                  <DataPreview rec={active} index={sIdx} />
                </>
              )}
            </Panel>
          ) : (
            <Panel title="记录详情">
              <p className="muted">选择左侧的一条记录以查看详情。</p>
            </Panel>
          )}

          <Panel title="实验报告生成" subtitle={`将写入 ${reportRecords.length} 条记录`} tag="REPORT">
            <div className="rec-meta-grid">
              {META_FIELDS.map(([k, label]) => (
                <label key={k} className="field">
                  <span>{label}</span>
                  <input value={meta[k]} onChange={(e) => setMeta((m) => ({ ...m, [k]: e.target.value }))} data-testid={`report-${k}`} />
                </label>
              ))}
            </div>
            <label className="field">
              <span>实验结论与分析</span>
              <textarea rows={3} value={meta.conclusion} placeholder="总结实验现象、误差来源与改进方法…" onChange={(e) => setMeta((m) => ({ ...m, conclusion: e.target.value }))} />
            </label>
            <div className="row">
              <Button variant="primary" icon="report" disabled={!reportRecords.length} onClick={() => setPreview(buildReport())} data-testid="report-preview">
                生成报告预览
              </Button>
              <Button
                icon="download"
                disabled={!reportRecords.length}
                onClick={() => {
                  downloadText(`MeasureLab-实验报告-${timestampForFile()}.html`, buildReport(), 'text/html;charset=utf-8');
                  toast('报告已下载');
                }}
              >
                下载 HTML 报告
              </Button>
              <Button
                icon="camera"
                disabled={!reportRecords.length}
                onClick={() => {
                  const w = window.open('', '_blank');
                  if (!w) return toast('浏览器阻止了弹出窗口', 'warn');
                  w.document.write(buildReport());
                  w.document.close();
                  setTimeout(() => w.print(), 400);
                }}
              >
                打印 / 另存为 PDF
              </Button>
              {!reportRecords.length && <span className="muted small">请先保存或选择实验记录</span>}
            </div>
            {preview && (
              <div className="rec-preview">
                <div className="row rec-preview-bar">
                  <Badge tone="ok">预览</Badge>
                  <span className="spacer" />
                  <Button variant="ghost" icon="close" onClick={() => setPreview(null)}>
                    关闭预览
                  </Button>
                </div>
                <iframe title="报告预览" srcDoc={preview} data-testid="report-frame" />
              </div>
            )}
          </Panel>
        </div>
      </div>
    </LabPage>
  );
}

function KV({ obj }: { obj: Record<string, string | number | boolean> }) {
  const e = Object.entries(obj);
  if (!e.length) return <p className="muted small">（无）</p>;
  return (
    <div className="table-wrap">
      <table className="data-table compact">
        <tbody>
          {e.map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td className="num">{typeof v === 'number' ? fmtNum(v, 6) : typeof v === 'boolean' ? (v ? '是' : '否') : v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DataPreview({ rec, index }: { rec: ExperimentRecord; index: number }) {
  const s = rec.series[index];
  if (!s) return null;
  const rows = s.rows.slice(0, 8);
  return (
    <div className="table-wrap rec-data">
      <table className="data-table compact">
        <thead>
          <tr>
            {s.columns.map((c) => (
              <th key={c} className="num">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className="num">
                  {fmtNum(v, 6)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">前 8 行 / 共 {s.rows.length} 行</p>
    </div>
  );
}
