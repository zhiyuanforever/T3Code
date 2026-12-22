import { useEffect, useRef, useState } from 'react';
import { Segmented } from './components/ui';
import { EXPERIMENTS, GROUPS } from './experiments/registry';
import { useRecords } from './hooks';
import { useTheme } from './theme';
import { Icon } from './components/icons';

/** 首页动态示波器背景：实时计算的调幅波 + 噪声扫描 */
function HeroScope() {
  const ref = useRef<HTMLCanvasElement>(null);
  const { palette } = useTheme();
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0;
    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // 网格
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 10; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 10, 0);
        ctx.lineTo((w * i) / 10, h);
        ctx.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(0, (h * i) / 6);
        ctx.lineTo(w, (h * i) / 6);
        ctx.stroke();
      }
      const t = now / 1000;
      const traces: [string, (x: number) => number][] = [
        [palette.series[0], (x) => 0.55 * Math.sin(2 * Math.PI * (6 * x - t * 0.6)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * (x - t * 0.15)))],
        [palette.series[1], (x) => 0.35 * Math.sign(Math.sin(2 * Math.PI * (3 * x - t * 0.3))) * (1 - Math.exp(-((x * 30) % 5)))],
        [palette.series[2], (x) => 0.3 * Math.exp(-2.2 * ((x * 2 + t * 0.2) % 1)) * Math.cos(2 * Math.PI * 9 * ((x * 2 + t * 0.2) % 1))],
      ];
      traces.forEach(([color, f], k) => {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.shadowColor = color;
        ctx.shadowBlur = palette.mode === 'dark' ? 8 : 0;
        const off = h * (0.3 + k * 0.22);
        for (let i = 0; i <= w; i += 2) {
          const y = off - f(i / w) * h * 0.22;
          if (i === 0) ctx.moveTo(i, y);
          else ctx.lineTo(i, y);
        }
        ctx.stroke();
      });
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [palette]);
  return <canvas ref={ref} className="hero-scope" aria-hidden="true" />;
}

export default function Home() {
  const records = useRecords();
  const [group, setGroup] = useState<string>('all');
  return (
    <div className="home" data-testid="page-home">
      <section className="hero">
        <HeroScope />
        <div className="hero-content">
          <div className="hero-kicker">
            <span className="led led-ok on" /> VIRTUAL INSTRUMENTATION LAB
          </div>
          <h1>
            MeasureLab
            <span>测控技术与仪器虚拟实验室</span>
          </h1>
          <p>
            覆盖信号测量、数字信号处理、自动控制、物理仿真、电路分析与传感检测的一体化虚拟实验平台。
            所有曲线均由实时数值仿真计算生成，参数调节即时联动。
          </p>
          <div className="hero-actions">
            <a className="btn btn-primary btn-lg" href="#/oscilloscope">
              <Icon name="play" size={16} />
              <span>开始实验</span>
            </a>
            <a className="btn btn-default btn-lg" href="#/records">
              <Icon name="report" size={16} />
              <span>实验报告</span>
            </a>
          </div>
        </div>
        <div className="hero-stats">
          <div>
            <strong>{EXPERIMENTS.length - 1}</strong>
            <span>实验模块</span>
          </div>
          <div>
            <strong>RK4</strong>
            <span>数值积分</span>
          </div>
          <div>
            <strong>FFT</strong>
            <span>频谱引擎</span>
          </div>
          <div>
            <strong>{records.length}</strong>
            <span>已存记录</span>
          </div>
        </div>
      </section>

      <section className="home-group">
        <div className="home-group-head">
          <h2>
            <span className="h-bar" />
            实验模块
          </h2>
          <Segmented size="sm" value={group} onChange={setGroup} options={[{ value: 'all', label: '全部' }, ...GROUPS.map((g) => ({ value: g, label: g }))]} />
        </div>
        <div className="card-grid">
          {EXPERIMENTS.filter((e) => group === 'all' || e.group === group).map((e, i) => (
              <a key={e.id} className="exp-card" href={`#/${e.id}`} style={{ animationDelay: `${i * 50}ms` }} data-testid={`card-${e.id}`}>
                <div className="exp-card-top">
                  <div className="exp-icon">
                    <Icon name={e.icon} size={22} />
                  </div>
                  <div className="exp-meta">
                    <span className="exp-group">{e.group}</span>
                    <span className="exp-code">{e.code}</span>
                  </div>
                </div>
                <h3>{e.title}</h3>
                <p>{e.summary}</p>
                <div className="exp-tags">
                  {e.tags.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
                <span className="exp-go">
                  进入实验 <Icon name="chevron" size={14} />
                </span>
              </a>
          ))}
        </div>
      </section>

      <section className="home-group">
        <h2>
          <span className="h-bar" />
          使用流程
        </h2>
        <div className="flow">
          {[
            ['target', '选择实验', '从左侧导航或上方卡片进入实验模块'],
            ['pid', '调节参数', '拖动滑块或直接输入数值，图表实时联动'],
            ['book', '学习原理', '页面底部提供原理、公式、步骤与参数说明'],
            ['save', '保存数据', '保存记录并导出 CSV，便于后续处理'],
            ['report', '生成报告', '在数据管理页一键生成可打印实验报告'],
          ].map(([icon, t, d], i) => (
            <div key={t} className="flow-step">
              <span className="flow-no">{String(i + 1).padStart(2, '0')}</span>
              <Icon name={icon} size={20} />
              <strong>{t}</strong>
              <span>{d}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
