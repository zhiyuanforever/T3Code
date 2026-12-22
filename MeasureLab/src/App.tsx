import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { EXPERIMENTS, GROUPS, getExperiment } from './experiments/registry';
import { useHashRoute, useRecords } from './hooks';
import { useTheme } from './theme';
import { Icon } from './components/icons';
import { Toaster } from './components/ui';
import Home from './Home';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div className="error-box" role="alert">
          <h2>模块运行出错</h2>
          <pre>{this.state.error.message}</pre>
          <button className="btn btn-primary" onClick={() => this.setState({ error: null })}>
            重试
          </button>
        </div>
      );
    return this.props.children;
  }
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="mono clock">{now.toLocaleTimeString('zh-CN', { hour12: false })}</span>;
}

export default function App() {
  const route = useHashRoute();
  const meta = getExperiment(route);
  const { mode, toggle } = useTheme();
  const records = useRecords();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    document.title = meta ? `${meta.title} · MeasureLab` : 'MeasureLab · 测控技术与仪器虚拟实验室';
    setNavOpen(false);
    document.querySelector('.content')?.scrollTo({ top: 0 });
  }, [meta]);

  return (
    <div className={`app ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" aria-label="实验导航">
        <a className="brand" href="#/">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
            <rect width="32" height="32" rx="8" className="brand-bg" />
            <path d="M4 18h5l3-9 4 15 4-12 3 6h5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <strong>MeasureLab</strong>
            <small>测控技术与仪器虚拟实验室</small>
          </div>
        </a>
        <nav>
          <a href="#/" className={`nav-item ${!meta ? 'active' : ''}`}>
            <Icon name="home" />
            <span>实验室总览</span>
          </a>
          {GROUPS.map((g) => (
            <div key={g} className="nav-group">
              <div className="nav-group-title">{g}</div>
              {EXPERIMENTS.filter((e) => e.group === g).map((e) => (
                <a key={e.id} href={`#/${e.id}`} className={`nav-item ${route === e.id ? 'active' : ''}`} data-testid={`nav-${e.id}`}>
                  <Icon name={e.icon} />
                  <span>{e.title}</span>
                  {e.id === 'records' && records.length > 0 && <em className="nav-count">{records.length}</em>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="led led-ok on" /> 仿真引擎就绪 · v1.0
        </div>
      </aside>
      <div className="nav-mask" onClick={() => setNavOpen(false)} />
      <main className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" aria-label="打开导航" onClick={() => setNavOpen((o) => !o)}>
            <Icon name="menu" />
          </button>
          <div className="crumbs">
            <a href="#/">MeasureLab</a>
            {meta && (
              <>
                <Icon name="chevron" size={14} />
                <span className="crumb-group">{meta.group}</span>
                <Icon name="chevron" size={14} />
                <span className="crumb-cur">{meta.title}</span>
              </>
            )}
          </div>
          <div className="topbar-right">
            <span className="status-pill">
              <span className="led led-ok on" />
              实时仿真
            </span>
            <Clock />
            <button className="icon-btn" onClick={toggle} aria-label={mode === 'dark' ? '切换到浅色模式' : '切换到深色模式'} title={mode === 'dark' ? '浅色模式' : '深色模式'} data-testid="theme-toggle">
              <Icon name={mode === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </header>
        <div className="content">
          <ErrorBoundary key={route}>
            <Suspense
              fallback={
                <div className="loading">
                  <div className="spinner" />
                  正在加载实验模块…
                </div>
              }
            >
              {meta ? <meta.Component /> : <Home />}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
      <Toaster />
    </div>
  );
}
