/** 实验页面统一框架：标题栏 + 工作区 + 实验指导（原理 / 公式 / 步骤 / 参数） */
import { useRef, useState, type ReactNode } from 'react';
import { getExperiment } from '@/experiments/registry';
import { Icon } from './icons';
import { Tex } from './Tex';

export interface FormulaItem {
  /** LaTeX 公式 */
  tex: string;
  /** 公式说明 */
  desc: string;
}

export interface ParamItem {
  name: string;
  symbol?: string;
  unit?: string;
  range?: string;
  desc: string;
}

export interface ExperimentDoc {
  /** 实验目的 */
  objective: string[];
  /** 原理介绍（段落数组，可包含 ReactNode） */
  principle: ReactNode[];
  formulas: FormulaItem[];
  steps: string[];
  params: ParamItem[];
  /** 思考题 / 注意事项 */
  questions?: string[];
}

type Tab = 'principle' | 'formulas' | 'steps' | 'params';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'principle', label: '原理介绍', icon: 'book' },
  { id: 'formulas', label: '数学公式', icon: 'cpu' },
  { id: 'steps', label: '实验步骤', icon: 'check' },
  { id: 'params', label: '参数说明', icon: 'info' },
];

export function LabPage({ id, doc, actions, children }: { id: string; doc: ExperimentDoc; actions?: ReactNode; children: ReactNode }) {
  const meta = getExperiment(id);
  const [tab, setTab] = useState<Tab>('principle');
  const guideRef = useRef<HTMLDivElement>(null);
  return (
    <div className="lab-page" data-testid={`page-${id}`}>
      <div className="lab-head">
        <div className="lab-title">
          <div className="lab-icon">
            <Icon name={meta?.icon ?? 'info'} size={22} />
          </div>
          <div>
            <div className="lab-code">{meta?.code}</div>
            <h1>{meta?.title}</h1>
          </div>
        </div>
        <div className="lab-actions">
          {actions}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => guideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <Icon name="book" size={15} />
            <span>实验指导</span>
          </button>
        </div>
      </div>
      <div className="lab-body">{children}</div>
      <section className="guide" ref={guideRef} data-testid="guide">
        <div className="guide-head">
          <h2>
            <Icon name="book" size={18} /> 实验指导
          </h2>
          <div className="guide-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
                <Icon name={t.icon} size={14} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="guide-body">
          {tab === 'principle' && (
            <div className="guide-principle">
              <div className="guide-objective">
                <h4>实验目的</h4>
                <ul>
                  {doc.objective.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              </div>
              <div className="guide-text">
                {doc.principle.map((p, i) => (
                  <div key={i} className="guide-para">
                    {p}
                  </div>
                ))}
              </div>
            </div>
          )}
          {tab === 'formulas' && (
            <div className="formula-grid">
              {doc.formulas.map((f, i) => (
                <div key={i} className="formula-card">
                  <Tex block>{f.tex}</Tex>
                  <p>{f.desc}</p>
                </div>
              ))}
            </div>
          )}
          {tab === 'steps' && (
            <div className="guide-steps">
              <ol>
                {doc.steps.map((s, i) => (
                  <li key={i}>
                    <span className="step-no">{String(i + 1).padStart(2, '0')}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              {doc.questions && doc.questions.length > 0 && (
                <div className="guide-questions">
                  <h4>思考题</h4>
                  <ul>
                    {doc.questions.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {tab === 'params' && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>参数</th>
                    <th>符号</th>
                    <th>单位</th>
                    <th>范围</th>
                    <th>说明</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.params.map((p, i) => (
                    <tr key={i}>
                      <td>{p.name}</td>
                      <td>{p.symbol ? <Tex>{p.symbol}</Tex> : '—'}</td>
                      <td>{p.unit ?? '—'}</td>
                      <td className="mono">{p.range ?? '—'}</td>
                      <td>{p.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
