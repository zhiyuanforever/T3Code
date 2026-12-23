/**
 * 正弦稳态旋转相量图（SVG）：
 * 绘制 Vs、VR、VL、VC、I 复相量矢量 + 实时旋转投影到正弦波形 + 精确幅值/相角读数。
 */
import { fmtSI } from '@/components/chart';
import { useTheme } from '@/theme';
import { cabs, carg, type Complex } from '@/lib/math/complex';
import { hasC, hasL, phasors, transfer, type CircuitParams, type OutputNode } from '@/lib/circuits/model';

interface Props {
  params: CircuitParams;
  outputNode: OutputNode;
  /** 正弦激励幅值 (V) */
  amp: number;
  /** 参考角频率对应的频率 (Hz) */
  freq: number;
  /** 当前旋转相位角 ωt (rad) */
  angle: number;
}

interface VecItem {
  key: string;
  label: string;
  mag: number;
  arg: number;
  color: string;
  unit: string;
  dashed?: boolean;
  normScale: number;
}

function deg(rad: number): string {
  const d = (rad * 180) / Math.PI;
  return `${d >= 0 ? '+' : ''}${d.toFixed(1)}°`;
}

export function PhasorDiagram({ params, outputNode, amp, freq, angle }: Props) {
  const { palette } = useTheme();
  const w = 2 * Math.PI * Math.max(1e-3, freq);
  const ph = phasors(params, w);
  const Hout = transfer(params, outputNode, w);

  const scaleC = (z: Complex) => ({ mag: cabs(z) * amp, arg: carg(z) });
  const vS = { mag: amp, arg: 0 };
  const vR = scaleC(ph.VR);
  const vL = scaleC(ph.VL);
  const vC = scaleC(ph.VC);
  const iPh = scaleC(ph.I);
  const vOut = scaleC(Hout);

  // 归一化半径，确保任意 Q 值谐振峰下矢量都不会超出圆盘
  const maxV = Math.max(vS.mag, vR.mag, hasL(params.topology) ? vL.mag : 0, hasC(params.topology) ? vC.mag : 0, 1e-9);
  const maxI = Math.max(iPh.mag, 1e-12);

  const cx = 112;
  const cy = 118;
  const R = 82;

  const items: VecItem[] = [
    { key: 'Vs', label: 'Vs', mag: vS.mag, arg: vS.arg, color: palette.series[0], unit: 'V', normScale: R / maxV },
    { key: 'VR', label: 'VR', mag: vR.mag, arg: vR.arg, color: palette.series[3], unit: 'V', normScale: R / maxV },
  ];
  if (hasL(params.topology)) {
    items.push({ key: 'VL', label: 'VL', mag: vL.mag, arg: vL.arg, color: palette.series[2], unit: 'V', normScale: R / maxV });
  }
  if (hasC(params.topology)) {
    items.push({ key: 'VC', label: 'VC', mag: vC.mag, arg: vC.arg, color: palette.series[1], unit: 'V', normScale: R / maxV });
  }
  items.push({
    key: 'I',
    label: 'I',
    mag: iPh.mag,
    arg: iPh.arg,
    color: palette.accent2,
    unit: 'A',
    dashed: true,
    normScale: (R * 0.72) / maxI,
  });

  // 右侧正弦投影波形（横轴为相位，纵轴为瞬时值 Im[V·e^{jωt}]）
  const waveX0 = 216;
  const waveW = 112;
  const makeWave = (mag: number, arg: number) => {
    const pts: string[] = [];
    const steps = 48;
    for (let k = 0; k <= steps; k++) {
      const phi = (k / steps) * 2 * Math.PI;
      const x = waveX0 + (k / steps) * waveW;
      const y = cy - (mag / maxV) * R * Math.sin(angle + arg - phi);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const tipOf = (mag: number, arg: number, scale: number) => {
    const len = Math.min(R, mag * scale);
    const a = angle + arg;
    return { x: cx + len * Math.cos(a), y: cy - len * Math.sin(a), len };
  };

  const vsTip = tipOf(vS.mag, vS.arg, R / maxV);
  const outTip = tipOf(vOut.mag, vOut.arg, R / maxV);

  return (
    <div className="ckt-screen ckt-screen-grid" data-testid="phasor-diagram">
      <svg className="ckt-svg" viewBox="0 0 340 236" role="img" aria-label="正弦稳态旋转相量图">
        <defs>
          {items.map((it) => (
            <marker
              key={it.key}
              id={`ckt-arr-${it.key}`}
              viewBox="0 0 10 10"
              refX={8}
              refY={5}
              markerWidth={6}
              markerHeight={6}
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={it.color} />
            </marker>
          ))}
        </defs>

        {/* 极坐标参考圆与坐标轴 */}
        <g stroke={palette.gridStrong} strokeWidth={1} fill="none">
          <circle cx={cx} cy={cy} r={R} strokeDasharray="3 3" />
          <circle cx={cx} cy={cy} r={R * 0.5} strokeOpacity={0.55} />
          <line x1={cx - R - 10} y1={cy} x2={cx + R + 10} y2={cy} />
          <line x1={cx} y1={cy - R - 10} x2={cx} y2={cy + R + 10} />
        </g>
        <text x={cx + R + 6} y={cy - 5} fill={palette.textMute} fontSize={10} fontFamily="var(--mono)">
          Re
        </text>
        <text x={cx + 5} y={cy - R - 4} fill={palette.textMute} fontSize={10} fontFamily="var(--mono)">
          Im
        </text>

        {/* 右侧波形投影框 */}
        <g>
          <line x1={waveX0} y1={cy - R - 6} x2={waveX0} y2={cy + R + 6} stroke={palette.gridStrong} strokeWidth={1} />
          <line x1={waveX0} y1={cy} x2={waveX0 + waveW} y2={cy} stroke={palette.gridStrong} strokeWidth={1} strokeDasharray="3 3" />
          <polyline fill="none" stroke={palette.series[0]} strokeWidth={1.6} strokeOpacity={0.75} points={makeWave(vS.mag, vS.arg)} />
          <polyline fill="none" stroke={palette.accent} strokeWidth={2} points={makeWave(vOut.mag, vOut.arg)} />

          {/* 水平投影虚线 */}
          <line
            x1={vsTip.x}
            y1={vsTip.y}
            x2={waveX0}
            y2={vsTip.y}
            stroke={palette.series[0]}
            strokeWidth={1}
            strokeDasharray="3 3"
            strokeOpacity={0.65}
          />
          <circle cx={waveX0} cy={vsTip.y} r={3} fill={palette.series[0]} />

          <line
            x1={outTip.x}
            y1={outTip.y}
            x2={waveX0}
            y2={outTip.y}
            stroke={palette.accent}
            strokeWidth={1.1}
            strokeDasharray="3 3"
            strokeOpacity={0.85}
          />
          <circle cx={waveX0} cy={outTip.y} r={3.5} fill={palette.accent} />

          <text x={waveX0 + waveW} y={cy - R - 4} textAnchor="end" fill={palette.textMute} fontSize={9.5} fontFamily="var(--mono)">
            瞬时投影 sin(ωt+φ)
          </text>
        </g>

        {/* 绘制各相量矢量 */}
        {items.map((it) => {
          const tip = tipOf(it.mag, it.arg, it.normScale);
          if (tip.len < 2) return null;
          const a = angle + it.arg;
          const lx = cx + (tip.len + 12) * Math.cos(a);
          const ly = cy - (tip.len + 12) * Math.sin(a);
          return (
            <g key={it.key}>
              <line
                x1={cx}
                y1={cy}
                x2={tip.x}
                y2={tip.y}
                stroke={it.color}
                strokeWidth={it.dashed ? 1.8 : 2.3}
                strokeDasharray={it.dashed ? '4 3' : undefined}
                markerEnd={`url(#ckt-arr-${it.key})`}
              />
              <text
                x={Math.max(12, Math.min(204, lx))}
                y={Math.max(14, Math.min(226, ly + 3))}
                textAnchor="middle"
                fill={it.color}
                fontSize={10.5}
                fontWeight={700}
                fontFamily="var(--mono)"
              >
                {it.label}
              </text>
            </g>
          );
        })}

        {/* 中心原点 */}
        <circle cx={cx} cy={cy} r={3} fill={palette.text} />

        {/* 频率标注 */}
        <text x={10} y={18} fill={palette.textDim} fontSize={10.5} fontFamily="var(--mono)">
          f = {fmtSI(freq, 'Hz', 3)}
        </text>
        <text x={10} y={226} fill={palette.textMute} fontSize={10} fontFamily="var(--mono)">
          满量程 {fmtSI(maxV, 'V', 3)}
        </text>
      </svg>

      {/* 相量幅值与相角明细 */}
      <div className="ckt-phasor-legend">
        {items.map((it) => (
          <div key={it.key} className="ckt-phasor-row">
            <span className="ckt-phasor-name">
              <span className="ckt-swatch" style={{ background: it.color }} />
              {it.label}
            </span>
            <span className="ckt-phasor-val">
              {fmtSI(it.mag, it.unit, 3)} ∠{deg(it.arg)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
