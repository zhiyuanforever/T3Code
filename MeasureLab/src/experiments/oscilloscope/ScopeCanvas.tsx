import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/theme';
import { useElementSize } from '@/hooks';
import {
  DIV_X,
  DIV_Y,
  mathCombine,
  screenX,
  screenY,
  type DsoConfig,
  type MathOp,
  type WaveRecord,
} from '@/lib/instruments/dso';
import type { LissajousPhase } from '@/lib/instruments/lissajous';

export type ViewMode = 'yt' | 'xy';
export type CursorMode = 'off' | 'time' | 'volt' | 'both';

export interface CursorState {
  /** 时间光标（div，范围 -5..+5） */
  x1: number;
  x2: number;
  /** 电压光标（div，范围 -4..+4） */
  y1: number;
  y2: number;
}

export interface MathConfig {
  on: boolean;
  op: MathOp;
  vdiv: number;
  pos: number;
}

interface ScopeCanvasProps {
  record: WaveRecord | null;
  trails: WaveRecord[];
  cfg: DsoConfig;
  mathCfg: MathConfig;
  viewMode: ViewMode;
  xySource: [number, number];
  xyPhase: LissajousPhase | null;
  cursorMode: CursorMode;
  cursors: CursorState;
  onCursorsChange: (next: CursorState) => void;
  onTrigLevelChange: (level: number) => void;
  persistence: boolean;
  frameTick: number;
}

const PAD_L = 34;
const PAD_R = 26;
const PAD_T = 18;
const PAD_B = 18;

type DragTarget = null | 'x1' | 'x2' | 'y1' | 'y2' | 'trig';

export function ScopeCanvas({
  record,
  trails,
  cfg,
  mathCfg,
  viewMode,
  xySource,
  xyPhase,
  cursorMode,
  cursors,
  onCursorsChange,
  onTrigLevelChange,
  persistence,
  frameTick,
}: ScopeCanvasProps) {
  const { palette, mode } = useTheme();
  const [hostRef, size] = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<DragTarget>(null);
  const [hoverTarget, setHoverTarget] = useState<DragTarget>(null);

  const plotRect = (w: number, h: number) => ({
    x: PAD_L,
    y: PAD_T,
    w: Math.max(40, w - PAD_L - PAD_R),
    h: Math.max(40, h - PAD_T - PAD_B),
  });

  // 绘制示波器屏幕
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 10 || size.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.floor(size.width);
    const H = Math.floor(size.height);
    if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. 背景
    ctx.fillStyle = palette.screen;
    ctx.fillRect(0, 0, W, H);

    const r = plotRect(W, H);
    const divW = r.w / DIV_X;
    const divH = r.h / DIV_Y;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;

    const toPxX = (divX: number) => cx + divX * divW;
    const toPxY = (divY: number) => cy - divY * divH;

    // 2. 网格与细分刻度
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= DIV_X; i++) {
      const gx = Math.round(r.x + i * divW) + 0.5;
      ctx.moveTo(gx, r.y);
      ctx.lineTo(gx, r.y + r.h);
    }
    for (let j = 0; j <= DIV_Y; j++) {
      const gy = Math.round(r.y + j * divH) + 0.5;
      ctx.moveTo(r.x, gy);
      ctx.lineTo(r.x + r.w, gy);
    }
    ctx.stroke();

    // 中心十字主轴 + 0.2 div 细分刻度
    ctx.strokeStyle = palette.gridStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(cx) + 0.5, r.y);
    ctx.lineTo(Math.round(cx) + 0.5, r.y + r.h);
    ctx.moveTo(r.x, Math.round(cy) + 0.5);
    ctx.lineTo(r.x + r.w, Math.round(cy) + 0.5);
    // 水平中心轴小刻度
    for (let i = 0; i <= DIV_X * 5; i++) {
      const tx = r.x + (i * divW) / 5;
      const len = i % 5 === 0 ? 5 : 3;
      ctx.moveTo(tx, cy - len);
      ctx.lineTo(tx, cy + len);
    }
    // 垂直中心轴小刻度
    for (let j = 0; j <= DIV_Y * 5; j++) {
      const ty = r.y + (j * divH) / 5;
      const len = j % 5 === 0 ? 5 : 3;
      ctx.moveTo(cx - len, ty);
      ctx.lineTo(cx + len, ty);
    }
    ctx.stroke();

    // 外边框
    ctx.strokeStyle = palette.gridStrong;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);

    // 3. 波形裁剪区
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.clip();

    const drawYTTrace = (rec: WaveRecord, chIdx: number, color: string, alpha: number, width: number, glow: boolean) => {
      const ch = cfg.ch[chIdx];
      const yArr = rec.data[chIdx];
      if (!yArr || yArr.length < 2) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      if (glow && mode === 'dark') {
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
      }
      ctx.beginPath();
      for (let i = 0; i < rec.n; i++) {
        const t = rec.t0 + i * rec.dt;
        const px = toPxX(screenX(t, cfg.tdiv, cfg.hpos));
        const py = toPxY(screenY(yArr[i], ch.vdiv, ch.pos));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawXYTrace = (rec: WaveRecord, color: string, alpha: number, width: number, glow: boolean) => {
      const [sx, sy] = xySource;
      const xArr = rec.data[sx];
      const yArr = rec.data[sy];
      if (!xArr || !yArr || rec.n < 2) return;
      const chX = cfg.ch[sx];
      const chY = cfg.ch[sy];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      if (glow && mode === 'dark') {
        ctx.shadowColor = color;
        ctx.shadowBlur = 9;
      }
      ctx.beginPath();
      for (let i = 0; i < rec.n; i++) {
        // XY 模式映射：横轴 ±5 div 对应 X 通道，纵轴 ±4 div 对应 Y 通道
        const px = toPxX(screenY(xArr[i], chX.vdiv, chX.pos));
        const py = toPxY(screenY(yArr[i], chY.vdiv, chY.pos));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    if (viewMode === 'yt') {
      // 余辉历史轨迹
      if (persistence && trails.length > 0) {
        trails.forEach((tr, idx) => {
          const frac = (idx + 1) / (trails.length + 1);
          const alpha = mode === 'dark' ? 0.12 + 0.25 * frac : 0.08 + 0.16 * frac;
          for (let c = 0; c < cfg.ch.length; c++) {
            if (!cfg.ch[c].on) continue;
            drawYTTrace(tr, c, palette.series[c], alpha, 1.3, false);
          }
        });
      }
      // 当前波形
      if (record) {
        for (let c = 0; c < cfg.ch.length; c++) {
          if (!cfg.ch[c].on) continue;
          drawYTTrace(record, c, palette.series[c], 1, mode === 'dark' ? 1.85 : 2.0, true);
        }
        // MATH 通道
        if (mathCfg.on && record.data.length >= 2) {
          const mArr = mathCombine(mathCfg.op, record.data[0], record.data[1]);
          const color = palette.series[4];
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.75;
          if (mode === 'dark') {
            ctx.shadowColor = color;
            ctx.shadowBlur = 6;
          }
          ctx.beginPath();
          for (let i = 0; i < mArr.length; i++) {
            const t = record.t0 + i * record.dt;
            const px = toPxX(screenX(t, cfg.tdiv, cfg.hpos));
            const py = toPxY(screenY(mArr[i], mathCfg.vdiv, mathCfg.pos));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 触发电平参考虚线（悬停或拖动时高亮，平时淡显示）
      const tCh = cfg.ch[cfg.trig.source];
      if (tCh) {
        const ty = toPxY(screenY(cfg.trig.level, tCh.vdiv, tCh.pos));
        if (ty >= r.y && ty <= r.y + r.h) {
          ctx.save();
          ctx.strokeStyle = palette.series[cfg.trig.source];
          ctx.globalAlpha = drag === 'trig' || hoverTarget === 'trig' ? 0.9 : 0.35;
          ctx.lineWidth = drag === 'trig' ? 1.5 : 1;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(r.x, ty);
          ctx.lineTo(r.x + r.w, ty);
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      // XY 李萨如模式
      const xyColor = mode === 'dark' ? '#22d3ee' : '#0891b2';
      if (persistence && trails.length > 0) {
        trails.forEach((tr, idx) => {
          const frac = (idx + 1) / (trails.length + 1);
          drawXYTrace(tr, xyColor, 0.1 + 0.22 * frac, 1.3, false);
        });
      }
      if (record) {
        drawXYTrace(record, xyColor, 1, 2.0, true);
        // 标注 y0 与 ymax
        if (xyPhase && xyPhase.valid) {
          const chY = cfg.ch[xySource[1]];
          const chX = cfg.ch[xySource[0]];
          const yArr = record.data[xySource[1]];
          const xArr = record.data[xySource[0]];
          let ymin = Infinity;
          let ymaxv = -Infinity;
          let xmin = Infinity;
          let xmaxv = -Infinity;
          for (let i = 0; i < record.n; i++) {
            if (yArr[i] < ymin) ymin = yArr[i];
            if (yArr[i] > ymaxv) ymaxv = yArr[i];
            if (xArr[i] < xmin) xmin = xArr[i];
            if (xArr[i] > xmaxv) xmaxv = xArr[i];
          }
          const xc = (xmin + xmaxv) / 2;
          const yc = (ymin + ymaxv) / 2;
          const x0Px = toPxX(screenY(xc, chX.vdiv, chX.pos));
          const y0HiPx = toPxY(screenY(yc + xyPhase.y0, chY.vdiv, chY.pos));
          const y0LoPx = toPxY(screenY(yc - xyPhase.y0, chY.vdiv, chY.pos));
          const ymaxHiPx = toPxY(screenY(yc + xyPhase.ymax, chY.vdiv, chY.pos));

          ctx.save();
          // ymax 水平虚线
          ctx.strokeStyle = palette.warn;
          ctx.globalAlpha = 0.65;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(r.x, ymaxHiPx);
          ctx.lineTo(r.x + r.w, ymaxHiPx);
          ctx.stroke();
          ctx.setLineDash([]);
          // y0 截距点
          ctx.fillStyle = palette.accent2;
          ctx.globalAlpha = 1;
          for (const yp of [y0HiPx, y0LoPx]) {
            ctx.beginPath();
            ctx.arc(x0Px, yp, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.font = '11px "JetBrains Mono", Consolas, monospace';
          ctx.fillStyle = palette.warn;
          ctx.fillText('y_max', r.x + 8, Math.max(r.y + 14, ymaxHiPx - 4));
          ctx.fillStyle = palette.accent2;
          ctx.fillText('±y0', x0Px + 7, y0HiPx + 4);
          ctx.restore();
        }
      }
    }

    // 4. 光标线（裁剪区内）
    const showTimeCur = viewMode === 'yt' && (cursorMode === 'time' || cursorMode === 'both');
    const showVoltCur = cursorMode === 'volt' || cursorMode === 'both';

    if (showTimeCur) {
      for (const [key, val, col] of [
        ['x1', cursors.x1, palette.accent],
        ['x2', cursors.x2, palette.accent2],
      ] as const) {
        const px = toPxX(val);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = drag === key || hoverTarget === key ? 2 : 1.25;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(px, r.y);
        ctx.lineTo(px, r.y + r.h);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (showVoltCur) {
      for (const [key, val, col] of [
        ['y1', cursors.y1, palette.accent],
        ['y2', cursors.y2, palette.accent2],
      ] as const) {
        const py = toPxY(val);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = drag === key || hoverTarget === key ? 2 : 1.25;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(r.x, py);
        ctx.lineTo(r.x + r.w, py);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore(); // 结束波形裁剪

    // 5. 边缘标记（裁剪区外）
    ctx.font = 'bold 10px "JetBrains Mono", Consolas, monospace';
    ctx.textBaseline = 'middle';

    // 左侧通道零电平标记
    if (viewMode === 'yt') {
      for (let c = 0; c < cfg.ch.length; c++) {
        if (!cfg.ch[c].on) continue;
        const py = Math.max(r.y + 7, Math.min(r.y + r.h - 7, toPxY(cfg.ch[c].pos)));
        drawLeftTag(ctx, r.x, py, `${c + 1}`, palette.series[c], mode === 'dark' ? '#04080d' : '#ffffff');
      }
      if (mathCfg.on) {
        const py = Math.max(r.y + 7, Math.min(r.y + r.h - 7, toPxY(mathCfg.pos)));
        drawLeftTag(ctx, r.x, py, 'M', palette.series[4], '#ffffff');
      }

      // 顶部触发时间零点标记 T
      const tx = toPxX(-cfg.hpos);
      if (tx >= r.x && tx <= r.x + r.w) {
        ctx.fillStyle = palette.accent;
        ctx.beginPath();
        ctx.moveTo(tx, r.y);
        ctx.lineTo(tx - 6, r.y - 10);
        ctx.lineTo(tx + 6, r.y - 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = mode === 'dark' ? '#04080d' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText('T', tx, r.y - 6);
      }

      // 右侧触发电平箭头
      const tCh = cfg.ch[cfg.trig.source];
      if (tCh) {
        const ty = Math.max(r.y + 7, Math.min(r.y + r.h - 7, toPxY(screenY(cfg.trig.level, tCh.vdiv, tCh.pos))));
        drawRightTag(ctx, r.x + r.w, ty, 'T', palette.series[cfg.trig.source], mode === 'dark' ? '#04080d' : '#ffffff');
      }
    } else {
      // XY 轴标签
      ctx.fillStyle = palette.textDim;
      ctx.textAlign = 'center';
      ctx.fillText(`X: CH${xySource[0] + 1}`, cx, r.y + r.h + 10);
      ctx.save();
      ctx.translate(12, cy);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`Y: CH${xySource[1] + 1}`, 0, 0);
      ctx.restore();
    }

    // 光标拖动手柄标签
    if (showTimeCur) {
      for (const [label, val, col] of [
        ['X1', cursors.x1, palette.accent],
        ['X2', cursors.x2, palette.accent2],
      ] as const) {
        const px = toPxX(val);
        ctx.fillStyle = col;
        ctx.fillRect(px - 11, r.y + r.h + 2, 22, 14);
        ctx.fillStyle = mode === 'dark' ? '#04080d' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(label, px, r.y + r.h + 9);
      }
    }
    if (showVoltCur) {
      for (const [label, val, col] of [
        ['Y1', cursors.y1, palette.accent],
        ['Y2', cursors.y2, palette.accent2],
      ] as const) {
        const py = toPxY(val);
        ctx.fillStyle = col;
        ctx.fillRect(r.x + r.w + 2, py - 7, 22, 14);
        ctx.fillStyle = mode === 'dark' ? '#04080d' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(label, r.x + r.w + 13, py);
      }
    }

    ctx.restore();
  }, [record, trails, cfg, mathCfg, viewMode, xySource, xyPhase, cursorMode, cursors, persistence, palette, mode, size, drag, hoverTarget, frameTick]);

  // 指针命中检测
  const hitTest = (clientX: number, clientY: number): DragTarget => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const r = plotRect(rect.width, rect.height);
    const divW = r.w / DIV_X;
    const divH = r.h / DIV_Y;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;

    const showTimeCur = viewMode === 'yt' && (cursorMode === 'time' || cursorMode === 'both');
    const showVoltCur = cursorMode === 'volt' || cursorMode === 'both';

    if (showTimeCur) {
      if (Math.abs(x - (cx + cursors.x1 * divW)) <= 8) return 'x1';
      if (Math.abs(x - (cx + cursors.x2 * divW)) <= 8) return 'x2';
    }
    if (showVoltCur) {
      if (Math.abs(y - (cy - cursors.y1 * divH)) <= 8) return 'y1';
      if (Math.abs(y - (cy - cursors.y2 * divH)) <= 8) return 'y2';
    }
    if (viewMode === 'yt') {
      const tCh = cfg.ch[cfg.trig.source];
      if (tCh) {
        const ty = cy - screenY(cfg.trig.level, tCh.vdiv, tCh.pos) * divH;
        if (x >= r.x + r.w - 14 && Math.abs(y - ty) <= 12) return 'trig';
      }
    }
    return null;
  };

  const applyDrag = (target: DragTarget, clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !target) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const r = plotRect(rect.width, rect.height);
    const divW = r.w / DIV_X;
    const divH = r.h / DIV_Y;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;

    if (target === 'x1' || target === 'x2') {
      const d = Math.max(-DIV_X / 2, Math.min(DIV_X / 2, (x - cx) / divW));
      onCursorsChange({ ...cursors, [target]: Math.round(d * 50) / 50 });
    } else if (target === 'y1' || target === 'y2') {
      const d = Math.max(-DIV_Y / 2, Math.min(DIV_Y / 2, (cy - y) / divH));
      onCursorsChange({ ...cursors, [target]: Math.round(d * 50) / 50 });
    } else if (target === 'trig') {
      const tCh = cfg.ch[cfg.trig.source];
      if (!tCh) return;
      const divY = Math.max(-DIV_Y / 2, Math.min(DIV_Y / 2, (cy - y) / divH));
      const v = (divY - tCh.pos) * tCh.vdiv;
      onTrigLevelChange(Number(v.toPrecision(3)));
    }
  };

  const cursorStyle =
    drag === 'x1' || drag === 'x2' || hoverTarget === 'x1' || hoverTarget === 'x2'
      ? 'ew-resize'
      : drag === 'y1' || drag === 'y2' || drag === 'trig' || hoverTarget === 'y1' || hoverTarget === 'y2' || hoverTarget === 'trig'
        ? 'ns-resize'
        : 'crosshair';

  return (
    <div ref={hostRef} className="osc-canvas-host" data-testid="scope-screen">
      <canvas
        ref={canvasRef}
        style={{ cursor: cursorStyle }}
        onPointerDown={(e) => {
          const hit = hitTest(e.clientX, e.clientY);
          if (hit) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag(hit);
            applyDrag(hit, e.clientX, e.clientY);
          }
        }}
        onPointerMove={(e) => {
          if (drag) applyDrag(drag, e.clientX, e.clientY);
          else setHoverTarget(hitTest(e.clientX, e.clientY));
        }}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => {
          if (!drag) setHoverTarget(null);
        }}
      />
    </div>
  );
}

function drawLeftTag(ctx: CanvasRenderingContext2D, rightX: number, y: number, label: string, bg: string, fg: string) {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(rightX - 1, y);
  ctx.lineTo(rightX - 7, y - 7);
  ctx.lineTo(rightX - 24, y - 7);
  ctx.lineTo(rightX - 24, y + 7);
  ctx.lineTo(rightX - 7, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(label, rightX - 15, y + 0.5);
}

function drawRightTag(ctx: CanvasRenderingContext2D, leftX: number, y: number, label: string, bg: string, fg: string) {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(leftX + 1, y);
  ctx.lineTo(leftX + 7, y - 7);
  ctx.lineTo(leftX + 23, y - 7);
  ctx.lineTo(leftX + 23, y + 7);
  ctx.lineTo(leftX + 7, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(label, leftX + 15, y + 0.5);
}
