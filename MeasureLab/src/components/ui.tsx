/** 通用仪器风格 UI 控件 */
import { useEffect, useId, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { Icon } from './icons';

/* ---------------------------------- 面板 ---------------------------------- */

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className,
  pad = true,
  tag,
  ...rest
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  pad?: boolean;
  /** 右上角小标签，例如 "LIVE" */
  tag?: ReactNode;
  'data-testid'?: string;
}) {
  return (
    <section className={`panel ${className ?? ''}`} data-testid={rest['data-testid']}>
      {(title || actions) && (
        <header className="panel-head">
          <div className="panel-title">
            <span className="panel-dot" />
            <h3>{title}</h3>
            {subtitle && <span className="panel-sub">{subtitle}</span>}
            {tag && <span className="panel-tag">{tag}</span>}
          </div>
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'panel-body' : 'panel-body nopad'}>{children}</div>
    </section>
  );
}

/* ---------------------------------- 滑块 ---------------------------------- */

export interface SliderProps {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  /** 对数刻度（min 必须 > 0） */
  log?: boolean;
  /** 显示格式化 */
  format?: (v: number) => string;
  hint?: string;
  disabled?: boolean;
  testId?: string;
}

const LOG_STEPS = 1000;

export function Slider({ label, value, min, max, step = 0.01, unit, onChange, log, format, hint, disabled, testId }: SliderProps) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const safeVal = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  const toPos = (v: number) => (log ? (Math.log(Math.max(v, min) / min) / Math.log(max / min || 2)) * LOG_STEPS : v);
  const fromPos = (p: number) => {
    if (!log) return p;
    const v = min * Math.pow(max / min, p / LOG_STEPS);
    // 对数刻度下保留 3 位有效数字
    return Number(v.toPrecision(3));
  };
  const display = format ? format(safeVal) : fmtVal(safeVal, step);
  const span = toPos(max) - toPos(min);
  const pct = span > 0 ? ((toPos(safeVal) - toPos(min)) / span) * 100 : 0;
  const commit = () => {
    if (text === null) return;
    const v = Number(text);
    if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
    setText(null);
  };
  return (
    <div className={`ctl slider ${disabled ? 'disabled' : ''}`} title={hint}>
      <div className="ctl-row">
        <label htmlFor={id}>{label}</label>
        <span className="ctl-value">
          <input
            className="num-input"
            aria-label={typeof label === 'string' ? `${label}数值` : '数值'}
            value={text ?? display}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setText(String(value))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setText(null);
            }}
            disabled={disabled}
          />
          {unit && <em>{unit}</em>}
        </span>
      </div>
      <input
        id={id}
        type="range"
        data-testid={testId}
        min={log ? 0 : min}
        max={log ? LOG_STEPS : max}
        step={log ? 1 : step}
        value={toPos(value)}
        disabled={disabled}
        style={{ ['--pct' as string]: `${Math.min(100, Math.max(0, pct))}%` }}
        onChange={(e) => onChange(fromPos(Number(e.target.value)))}
      />
    </div>
  );
}

function fmtVal(v: number, step: number): string {
  const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)));
  return v.toFixed(decimals);
}

/* --------------------------------- 下拉框 --------------------------------- */

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: ReactNode;
  value: T;
  options: { value: T; label: string }[] | Record<T, string>;
  onChange: (v: T) => void;
  testId?: string;
}) {
  const id = useId();
  const list = Array.isArray(options) ? options : (Object.entries(options) as [T, string][]).map(([v, l]) => ({ value: v, label: l }));
  return (
    <div className="ctl select">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} data-testid={testId} onChange={(e) => onChange(e.target.value as T)}>
        {list.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ---------------------------------- 开关 ---------------------------------- */

export function Toggle({ label, checked, onChange, testId }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; testId?: string }) {
  return (
    <label className="ctl toggle">
      <input type="checkbox" checked={checked} data-testid={testId} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track">
        <span className="toggle-thumb" />
      </span>
      <span>{label}</span>
    </label>
  );
}

/* -------------------------------- 分段按钮 -------------------------------- */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  testId,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  testId?: string;
}) {
  return (
    <div className={`segmented ${size}`} role="tablist" data-testid={testId}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={o.value === value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------- 按钮 ---------------------------------- */

export function Button({
  variant = 'default',
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'ghost' | 'danger'; icon?: string }) {
  return (
    <button type="button" className={`btn btn-${variant} ${className ?? ''}`} {...rest}>
      {icon && <Icon name={icon} size={15} />}
      {children && <span>{children}</span>}
    </button>
  );
}

/* --------------------------------- 数显表 --------------------------------- */

export function Readout({
  label,
  value,
  unit,
  tone,
  sub,
  testId,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: string;
  tone?: 'accent' | 'ok' | 'warn' | 'danger' | 'ch1' | 'ch2' | 'ch3' | 'ch4';
  sub?: ReactNode;
  testId?: string;
}) {
  return (
    <div className={`readout ${tone ? `tone-${tone}` : ''}`}>
      <div className="readout-label">{label}</div>
      <div className="readout-value" data-testid={testId}>
        {value}
        {unit && <span className="readout-unit">{unit}</span>}
      </div>
      {sub && <div className="readout-sub">{sub}</div>}
    </div>
  );
}

export function ReadoutGrid({ children, cols }: { children: ReactNode; cols?: number }) {
  return (
    <div className="readout-grid" style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
      {children}
    </div>
  );
}

/* ---------------------------------- 其他 ---------------------------------- */

export function Badge({ children, tone = 'accent' }: { children: ReactNode; tone?: 'accent' | 'ok' | 'warn' | 'danger' | 'mute' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function ControlGroup({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <div className="ctl-group">
      {title && <div className="ctl-group-title">{title}</div>}
      {children}
    </div>
  );
}

/** 状态指示灯 */
export function Led({ on, tone = 'ok', label }: { on: boolean; tone?: 'ok' | 'warn' | 'danger' | 'accent'; label?: ReactNode }) {
  return (
    <span className="led-wrap">
      <span className={`led led-${tone} ${on ? 'on' : ''}`} />
      {label}
    </span>
  );
}

/* ---------------------------------- 提示 ---------------------------------- */

type ToastItem = { id: number; text: string; tone: 'ok' | 'warn' | 'danger' | 'accent' };
const toastListeners = new Set<(t: ToastItem) => void>();
let toastId = 0;

export function toast(text: string, tone: ToastItem['tone'] = 'ok') {
  const t = { id: ++toastId, text, tone };
  toastListeners.forEach((l) => l(t));
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const on = (t: ToastItem) => {
      setItems((l) => [...l, t]);
      setTimeout(() => setItems((l) => l.filter((x) => x.id !== t.id)), 2800);
    };
    toastListeners.add(on);
    return () => {
      toastListeners.delete(on);
    };
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          <Icon name={t.tone === 'ok' ? 'check' : 'info'} size={16} />
          {t.text}
        </div>
      ))}
    </div>
  );
}
