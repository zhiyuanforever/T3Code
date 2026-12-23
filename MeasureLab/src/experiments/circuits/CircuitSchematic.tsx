/**
 * 动态 SVG 电路原理图：支持 RC 串联、RL 串联、RLC 串联、RLC 并联。
 * 标准电子元件符号 + 实时元件值标注 + 输出端探针高亮 + 随瞬时电流方向/大小流动的电流粒子。
 */
import { fmtSI } from '@/components/chart';
import { useTheme } from '@/theme';
import { hasC, hasL, type CircuitParams, type OutputNode, type Outputs } from '@/lib/circuits/model';
import type { SourceParams } from '@/lib/circuits/source';

interface Props {
  params: CircuitParams;
  source: SourceParams;
  outputNode: OutputNode;
  live: Outputs;
  /** 主回路与并联支路电流粒子相位（0..1 循环） */
  particlePhase: { main: number; L: number; C: number };
  onToggleStepSwitch?: () => void;
}

interface Pt {
  x: number;
  y: number;
}

/** 沿折线路径按归一化进度 u ∈ [0, 1) 插值坐标 */
function samplePolyline(pts: Pt[], u: number): Pt {
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lens.push(d);
    total += d;
  }
  const target = (((u % 1) + 1) % 1) * total;
  let acc = 0;
  for (let i = 0; i < lens.length; i++) {
    if (acc + lens[i] >= target || i === lens.length - 1) {
      const t = lens[i] > 0 ? (target - acc) / lens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
      };
    }
    acc += lens[i];
  }
  return pts[0];
}

/** 渲染一组沿折线流动的电流粒子 */
function CurrentParticles({
  pts,
  phase,
  current,
  count,
  color,
}: {
  pts: Pt[];
  phase: number;
  current: number;
  count: number;
  color: string;
}) {
  const mag = Math.abs(current);
  const opacity = mag < 1e-9 ? 0.15 : Math.min(0.95, 0.35 + 0.6 * Math.tanh(mag * 40));
  const r = mag < 1e-9 ? 2.2 : Math.min(4.2, 2.4 + 1.6 * Math.tanh(mag * 30));
  const dots = [];
  for (let k = 0; k < count; k++) {
    const u = (k / count + phase) % 1;
    const p = samplePolyline(pts, u);
    dots.push(<circle key={k} cx={p.x} cy={p.y} r={r} fill={color} opacity={opacity} />);
  }
  return <g className="ckt-particles">{dots}</g>;
}

/** 标准水平电阻符号（锯齿波，宽 64，居中于 cx, cy） */
function ResistorH({
  cx,
  cy,
  color,
  highlight,
  label,
  valText,
  voltText,
}: {
  cx: number;
  cy: number;
  color: string;
  highlight: boolean;
  label: string;
  valText: string;
  voltText: string;
}) {
  const x0 = cx - 32;
  const d = `M ${x0} ${cy} l 6 -9 l 9 18 l 9 -18 l 9 18 l 9 -18 l 9 18 l 7 -9 l 6 0`;
  return (
    <g>
      {highlight && (
        <rect
          x={cx - 42}
          y={cy - 18}
          width={84}
          height={36}
          rx={6}
          fill={color}
          fillOpacity={0.12}
          stroke={color}
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" />
      <text x={cx} y={cy - 22} textAnchor="middle" fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        {label} = {valText}
      </text>
      <text x={cx} y={cy + 29} textAnchor="middle" fill="var(--text-dim)" fontSize={11} fontFamily="var(--mono)">
        {voltText}
      </text>
    </g>
  );
}

/** 标准水平电感符号（4 匝半圆线圈，宽 68，居中于 cx, cy） */
function InductorH({
  cx,
  cy,
  color,
  highlight,
  label,
  valText,
  voltText,
}: {
  cx: number;
  cy: number;
  color: string;
  highlight: boolean;
  label: string;
  valText: string;
  voltText: string;
}) {
  const x0 = cx - 32;
  const d = `M ${x0} ${cy} a 8 9 0 0 1 16 0 a 8 9 0 0 1 16 0 a 8 9 0 0 1 16 0 a 8 9 0 0 1 16 0`;
  return (
    <g>
      {highlight && (
        <rect
          x={cx - 42}
          y={cy - 18}
          width={84}
          height={36}
          rx={6}
          fill={color}
          fillOpacity={0.12}
          stroke={color}
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={2.3} strokeLinecap="round" />
      <text x={cx} y={cy - 22} textAnchor="middle" fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        {label} = {valText}
      </text>
      <text x={cx} y={cy + 29} textAnchor="middle" fill="var(--text-dim)" fontSize={11} fontFamily="var(--mono)">
        {voltText}
      </text>
    </g>
  );
}

/** 标准竖直电感符号（4 匝半圆线圈，高 64，居中于 cx, cy） */
function InductorV({
  cx,
  cy,
  color,
  highlight,
  label,
  valText,
  voltText,
  labelSide = 'right',
}: {
  cx: number;
  cy: number;
  color: string;
  highlight: boolean;
  label: string;
  valText: string;
  voltText: string;
  labelSide?: 'left' | 'right';
}) {
  const y0 = cy - 32;
  const d = `M ${cx} ${y0} a 9 8 0 0 1 0 16 a 9 8 0 0 1 0 16 a 9 8 0 0 1 0 16 a 9 8 0 0 1 0 16`;
  const tx = labelSide === 'right' ? cx + 18 : cx - 18;
  const anchor = labelSide === 'right' ? 'start' : 'end';
  return (
    <g>
      {highlight && (
        <rect
          x={cx - 18}
          y={cy - 40}
          width={36}
          height={80}
          rx={6}
          fill={color}
          fillOpacity={0.12}
          stroke={color}
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={2.3} strokeLinecap="round" />
      <text x={tx} y={cy - 5} textAnchor={anchor} fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        {label} = {valText}
      </text>
      <text x={tx} y={cy + 13} textAnchor={anchor} fill="var(--text-dim)" fontSize={11} fontFamily="var(--mono)">
        {voltText}
      </text>
    </g>
  );
}

/** 标准竖直电容符号（双平行极板，高 16，居中于 cx, cy） */
function CapacitorV({
  cx,
  cy,
  color,
  highlight,
  label,
  valText,
  voltText,
}: {
  cx: number;
  cy: number;
  color: string;
  highlight: boolean;
  label: string;
  valText: string;
  voltText: string;
}) {
  return (
    <g>
      {highlight && (
        <rect
          x={cx - 24}
          y={cy - 30}
          width={48}
          height={60}
          rx={6}
          fill={color}
          fillOpacity={0.12}
          stroke={color}
          strokeWidth={1.2}
          strokeDasharray="4 3"
        />
      )}
      <line x1={cx - 18} y1={cy - 6} x2={cx + 18} y2={cy - 6} stroke={color} strokeWidth={2.6} strokeLinecap="round" />
      <line x1={cx - 18} y1={cy + 6} x2={cx + 18} y2={cy + 6} stroke={color} strokeWidth={2.6} strokeLinecap="round" />
      <text x={cx + 24} y={cy - 5} textAnchor="start" fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        {label} = {valText}
      </text>
      <text x={cx + 24} y={cy + 13} textAnchor="start" fill="var(--text-dim)" fontSize={11} fontFamily="var(--mono)">
        {voltText}
      </text>
    </g>
  );
}

/** 电源符号（含内部波形图标 + 极性符号 + 瞬时电压标注） */
function SourceSymbol({
  cx,
  cy,
  source,
  vs,
  color,
}: {
  cx: number;
  cy: number;
  source: SourceParams;
  vs: number;
  color: string;
}) {
  let glyph: string;
  switch (source.type) {
    case 'sine':
      glyph = `M ${cx - 11} ${cy} q 5.5 -10 11 0 t 11 0`;
      break;
    case 'square':
      glyph = `M ${cx - 11} ${cy + 5} v -10 h 11 v 10 h 11 v -10`;
      break;
    case 'pulse':
      glyph = `M ${cx - 11} ${cy + 5} h 5 v -10 h 8 v 10 h 9`;
      break;
    case 'triangle':
      glyph = `M ${cx - 11} ${cy + 5} l 6 -10 l 10 10 l 6 -10`;
      break;
    case 'step':
    default:
      glyph = `M ${cx - 10} ${cy + 5} h 8 v -10 h 12`;
      break;
  }
  return (
    <g>
      <circle cx={cx} cy={cy} r={22} fill="var(--panel)" stroke={color} strokeWidth={2.2} />
      <path d={glyph} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <text x={cx - 12} y={cy - 27} fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        +
      </text>
      <text x={cx - 12} y={cy + 36} fill="var(--text-mute)" fontSize={13} fontWeight={700} fontFamily="var(--mono)">
        −
      </text>
      <text x={cx - 28} y={cy - 4} textAnchor="end" fill={color} fontSize={12} fontWeight={700} fontFamily="var(--mono)">
        vs(t)
      </text>
      <text x={cx - 28} y={cy + 14} textAnchor="end" fill="var(--text-dim)" fontSize={11} fontFamily="var(--mono)">
        {fmtSI(vs, 'V', 3)}
      </text>
    </g>
  );
}

/** 接地符号 */
function GroundSymbol({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g stroke={color} strokeWidth={1.8} strokeLinecap="round">
      <line x1={x} y1={y} x2={x} y2={y + 10} />
      <line x1={x - 12} y1={y + 10} x2={x + 12} y2={y + 10} />
      <line x1={x - 7} y1={y + 15} x2={x + 7} y2={y + 15} />
      <line x1={x - 3} y1={y + 20} x2={x + 3} y2={y + 20} />
    </g>
  );
}

/** 阶跃模式下的可点击开关 */
function StepSwitch({
  x,
  y,
  on,
  color,
  onToggle,
}: {
  x: number;
  y: number;
  on: boolean;
  color: string;
  onToggle?: () => void;
}) {
  return (
    <g className="ckt-switch-btn" onClick={onToggle} role="button" aria-label="切换阶跃开关">
      <rect x={x - 16} y={y - 18} width={32} height={32} fill="transparent" />
      <circle cx={x - 12} cy={y} r={3} fill="var(--panel)" stroke={color} strokeWidth={1.8} />
      <circle cx={x + 12} cy={y} r={3} fill="var(--panel)" stroke={color} strokeWidth={1.8} />
      <line
        x1={x - 10}
        y1={y}
        x2={x + 10}
        y2={on ? y : y - 12}
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <text x={x} y={y - 16} textAnchor="middle" fill={color} fontSize={10} fontFamily="var(--mono)">
        {on ? 'S:闭合' : 'S:断开'}
      </text>
    </g>
  );
}

export function CircuitSchematic({ params, source, outputNode, live, particlePhase, onToggleStepSwitch }: Props) {
  const { palette } = useTheme();
  const cVs = palette.series[0]; // CH1 黄：电源
  const cOut = palette.series[1]; // CH2 青：电容/主输出
  const cL = palette.series[2]; // CH3 品红：电感
  const cR = palette.series[3]; // CH4 绿：电阻
  const cI = palette.accent2; // 电流粒子色
  const wire = palette.gridStrong;

  const { topology, R, L, C } = params;
  const rText = fmtSI(R, 'Ω', 3);
  const lText = fmtSI(L, 'H', 3);
  const cText = fmtSI(C, 'F', 3);

  // 电流方向箭头（放置在底部左段回线上，远离顶部开关与元件，正电流向左回流电源负极）
  const iDir = live.i >= 0 ? -1 : 1;
  const arrowX = 166;
  const arrowY = 196;
  const arrowPts =
    iDir >= 0
      ? `${arrowX - 6},${arrowY - 5} ${arrowX + 6},${arrowY} ${arrowX - 6},${arrowY + 5}`
      : `${arrowX + 6},${arrowY - 5} ${arrowX - 6},${arrowY} ${arrowX + 6},${arrowY + 5}`;

  // 定义各拓扑的导线路径与电流粒子轨迹
  const mainLoopPts: Pt[] =
    topology === 'rlcp'
      ? [
          { x: 96, y: 100 },
          { x: 96, y: 56 },
          { x: 280, y: 56 },
        ]
      : [
          { x: 96, y: 144 },
          { x: 96, y: 196 },
          { x: 400, y: 196 },
          { x: 400, y: 56 },
          { x: 96, y: 56 },
          { x: 96, y: 100 },
        ];

  const rlcpReturnPts: Pt[] = [
    { x: 280, y: 196 },
    { x: 96, y: 196 },
    { x: 96, y: 144 },
  ];

  const rlcpLPts: Pt[] = [
    { x: 280, y: 56 },
    { x: 280, y: 196 },
  ];

  const rlcpCPts: Pt[] = [
    { x: 280, y: 56 },
    { x: 400, y: 56 },
    { x: 400, y: 196 },
    { x: 280, y: 196 },
  ];

  // 对于串联回路，顺时针方向（源正极向上 -> 顶线向右 -> 右侧向下 -> 底线向左）为正电流方向
  const seriesCwPts: Pt[] = [
    { x: 96, y: 100 },
    { x: 96, y: 56 },
    { x: 400, y: 56 },
    { x: 400, y: 196 },
    { x: 96, y: 196 },
    { x: 96, y: 144 },
  ];

  return (
    <div className="ckt-screen ckt-screen-grid" data-testid="circuit-schematic">
      <svg className="ckt-svg" viewBox="0 0 540 236" role="img" aria-label="交互式电路原理图">
        {/* 基础导线骨架 */}
        <g stroke={wire} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* 左侧电源上下引线 */}
          <line x1={96} y1={56} x2={96} y2={100} />
          <line x1={96} y1={144} x2={96} y2={196} />

          {/* 顶部总线（在元件与开关位置留空） */}
          {source.type === 'step' ? (
            <>
              <line x1={96} y1={56} x2={116} y2={56} />
              <line x1={140} y1={56} x2={176} y2={56} />
            </>
          ) : (
            <line x1={96} y1={56} x2={176} y2={56} />
          )}

          {topology === 'rc' && (
            <>
              <line x1={240} y1={56} x2={400} y2={56} />
              <line x1={400} y1={56} x2={400} y2={120} />
              <line x1={400} y1={132} x2={400} y2={196} />
              <line x1={96} y1={196} x2={400} y2={196} />
            </>
          )}

          {topology === 'rl' && (
            <>
              <line x1={240} y1={56} x2={400} y2={56} />
              <line x1={400} y1={56} x2={400} y2={94} />
              <line x1={400} y1={158} x2={400} y2={196} />
              <line x1={96} y1={196} x2={400} y2={196} />
            </>
          )}

          {topology === 'rlc' && (
            <>
              <line x1={240} y1={56} x2={292} y2={56} />
              <line x1={356} y1={56} x2={400} y2={56} />
              <line x1={400} y1={56} x2={400} y2={120} />
              <line x1={400} y1={132} x2={400} y2={196} />
              <line x1={96} y1={196} x2={400} y2={196} />
            </>
          )}

          {topology === 'rlcp' && (
            <>
              <line x1={240} y1={56} x2={400} y2={56} />
              {/* L 支路 */}
              <line x1={280} y1={56} x2={280} y2={94} />
              <line x1={280} y1={158} x2={280} y2={196} />
              {/* C 支路 */}
              <line x1={400} y1={56} x2={400} y2={120} />
              <line x1={400} y1={132} x2={400} y2={196} />
              {/* 底部回线 */}
              <line x1={96} y1={196} x2={400} y2={196} />
            </>
          )}
        </g>

        {/* 并联节点圆点 */}
        {topology === 'rlcp' && (
          <g fill={palette.accent}>
            <circle cx={280} cy={56} r={3.5} />
            <circle cx={280} cy={196} r={3.5} />
          </g>
        )}

        {/* 电流粒子动画 */}
        {topology === 'rlcp' ? (
          <>
            <CurrentParticles pts={mainLoopPts} phase={particlePhase.main} current={live.i} count={5} color={cI} />
            <CurrentParticles pts={rlcpReturnPts} phase={particlePhase.main} current={live.i} count={5} color={cI} />
            <CurrentParticles pts={rlcpLPts} phase={particlePhase.L} current={live.iL} count={4} color={cL} />
            <CurrentParticles pts={rlcpCPts} phase={particlePhase.C} current={live.iC} count={6} color={cOut} />
          </>
        ) : (
          <CurrentParticles pts={seriesCwPts} phase={particlePhase.main} current={live.i} count={14} color={cI} />
        )}

        {/* 瞬时电流方向箭头与读数 */}
        <g>
          <polygon points={arrowPts} fill={cI} opacity={Math.abs(live.i) < 1e-9 ? 0.3 : 0.95} />
          <text x={arrowX} y={arrowY - 11} textAnchor="middle" fill={cI} fontSize={10.5} fontFamily="var(--mono)">
            i = {fmtSI(live.i, 'A', 3)}
          </text>
        </g>

        {/* 阶跃开关 */}
        {source.type === 'step' && (
          <StepSwitch x={128} y={56} on={source.on} color={cVs} onToggle={onToggleStepSwitch} />
        )}

        {/* 电源符号 */}
        <SourceSymbol cx={96} cy={122} source={source} vs={live.vs} color={cVs} />

        {/* 电阻 R（全部拓扑均位于顶部左侧） */}
        <ResistorH
          cx={208}
          cy={56}
          color={cR}
          highlight={outputNode === 'R'}
          label="R"
          valText={rText}
          voltText={`vR = ${fmtSI(live.vR, 'V', 3)}`}
        />

        {/* 串联 RLC 的 L+C 联合输出观测框 */}
        {topology === 'rlc' && outputNode === 'LC' && (
          <g>
            <rect
              x={276}
              y={32}
              width={158}
              height={138}
              rx={8}
              fill={palette.accent}
              fillOpacity={0.07}
              stroke={palette.accent}
              strokeWidth={1.3}
              strokeDasharray="5 4"
            />
            <text x={428} y={47} textAnchor="end" fill={palette.accent} fontSize={10.5} fontWeight={700} fontFamily="var(--mono)">
              Vout = vL+vC
            </text>
          </g>
        )}

        {/* 拓扑特定元件：L 与 C */}
        {topology === 'rc' && (
          <CapacitorV
            cx={400}
            cy={126}
            color={cOut}
            highlight={outputNode === 'C'}
            label="C"
            valText={cText}
            voltText={`vC = ${fmtSI(live.vC, 'V', 3)}`}
          />
        )}

        {topology === 'rl' && (
          <InductorV
            cx={400}
            cy={126}
            color={cL}
            highlight={outputNode === 'L'}
            label="L"
            valText={lText}
            voltText={`vL = ${fmtSI(live.vL, 'V', 3)}`}
          />
        )}

        {topology === 'rlc' && (
          <>
            <InductorH
              cx={324}
              cy={56}
              color={cL}
              highlight={outputNode === 'L'}
              label="L"
              valText={lText}
              voltText={`vL = ${fmtSI(live.vL, 'V', 3)}`}
            />
            <CapacitorV
              cx={400}
              cy={126}
              color={cOut}
              highlight={outputNode === 'C'}
              label="C"
              valText={cText}
              voltText={`vC = ${fmtSI(live.vC, 'V', 3)}`}
            />
          </>
        )}

        {topology === 'rlcp' && (
          <>
            {outputNode === 'C' && (
              <rect
                x={260}
                y={72}
                width={170}
                height={108}
                rx={8}
                fill={cOut}
                fillOpacity={0.08}
                stroke={cOut}
                strokeWidth={1.2}
                strokeDasharray="5 4"
              />
            )}
            <InductorV
              cx={280}
              cy={126}
              color={cL}
              highlight={false}
              label="L"
              valText={lText}
              voltText={`iL = ${fmtSI(live.iL, 'A', 3)}`}
              labelSide="left"
            />
            <CapacitorV
              cx={400}
              cy={126}
              color={cOut}
              highlight={false}
              label="C"
              valText={cText}
              voltText={`iC = ${fmtSI(live.iC, 'A', 3)}`}
            />
          </>
        )}

        {/* 接地符号 */}
        <GroundSymbol x={248} y={196} color={palette.textMute} />

        {/* 输出端标识徽章 */}
        <g transform="translate(12, 206)">
          <rect x={0} y={0} width={128} height={22} rx={4} fill="var(--panel-2)" stroke="var(--border)" />
          <text x={8} y={15} fill={palette.accent} fontSize={10.5} fontWeight={700} fontFamily="var(--mono)">
            Vout 观测：{outputNode === 'LC' ? 'vL+vC' : topology === 'rlcp' && outputNode === 'C' ? 'vLC' : `v${outputNode}`}
          </text>
        </g>
      </svg>

      {/* 底部实时瞬时电气量条 */}
      <div className="ckt-live-strip">
        <span className="ckt-live-item">
          <span className="ckt-swatch" style={{ background: cVs }} />
          <span className="ckt-live-key">vs</span>
          <span className="ckt-live-val">{fmtSI(live.vs, 'V', 3)}</span>
        </span>
        <span className="ckt-live-item">
          <span className="ckt-swatch" style={{ background: cR }} />
          <span className="ckt-live-key">vR</span>
          <span className="ckt-live-val">{fmtSI(live.vR, 'V', 3)}</span>
        </span>
        {hasL(topology) && (
          <span className="ckt-live-item">
            <span className="ckt-swatch" style={{ background: cL }} />
            <span className="ckt-live-key">vL</span>
            <span className="ckt-live-val">{fmtSI(live.vL, 'V', 3)}</span>
          </span>
        )}
        {hasC(topology) && (
          <span className="ckt-live-item">
            <span className="ckt-swatch" style={{ background: cOut }} />
            <span className="ckt-live-key">vC</span>
            <span className="ckt-live-val">{fmtSI(live.vC, 'V', 3)}</span>
          </span>
        )}
        <span className="ckt-live-item">
          <span className="ckt-swatch" style={{ background: cI }} />
          <span className="ckt-live-key">i</span>
          <span className="ckt-live-val">{fmtSI(live.i, 'A', 3)}</span>
        </span>
      </div>
    </div>
  );
}
