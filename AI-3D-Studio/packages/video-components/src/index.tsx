import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Easing } from '@ai3d/animation-engine';

export const STUDIO_FONT_FAMILY =
  '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif';

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
  subtext?: string;
}

/**
 * 确定性中文字幕叠加层（完全基于 frame / fps 计算显隐与位移动画）
 */
export function SubtitleOverlay({
  cues,
  bottomOffset = 58,
}: {
  cues: SubtitleCue[];
  bottomOffset?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;

  const active = cues.find((c) => time >= c.startSec && time <= c.endSec);
  if (!active) return null;

  const fadeDur = 0.35;
  const fadeIn = Math.min(1, Math.max(0, (time - active.startSec) / fadeDur));
  const fadeOut = Math.min(1, Math.max(0, (active.endSec - time) / fadeDur));
  const alpha = Easing.easeInOutCubic(Math.min(fadeIn, fadeOut));
  const translateY = (1 - alpha) * 14;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: bottomOffset,
        fontFamily: STUDIO_FONT_FAMILY,
      }}
    >
      <div
        style={{
          opacity: alpha,
          transform: `translateY(${translateY}px)`,
          background: 'rgba(6, 12, 24, 0.72)',
          border: '1px solid rgba(110, 178, 255, 0.28)',
          borderRadius: 10,
          padding: '12px 28px',
          backdropFilter: 'blur(8px)',
          textAlign: 'center',
          maxWidth: '78%',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div
          style={{
            color: '#f2f7ff',
            fontSize: 30,
            fontWeight: 600,
            letterSpacing: '0.06em',
            lineHeight: 1.35,
          }}
        >
          {active.text}
        </div>
        {active.subtext ? (
          <div
            style={{
              color: '#9ec4f5',
              fontSize: 16,
              marginTop: 4,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            {active.subtext}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
}

/**
 * 动态片头 / 章节标题卡
 */
export function AnimatedTitle({
  title,
  subtitle,
  badge,
  startSec = 0,
  endSec = 3.2,
  align = 'left',
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  startSec?: number;
  endSec?: number;
  align?: 'left' | 'center';
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;

  if (time < startSec || time > endSec) return null;

  const fadeIn = Easing.easeOutQuart(Math.min(1, (time - startSec) / 0.6));
  const fadeOut = Easing.easeInOutCubic(Math.min(1, (endSec - time) / 0.5));
  const opacity = Math.min(fadeIn, fadeOut);
  const slideX = align === 'left' ? (1 - fadeIn) * -28 : 0;
  const slideY = align === 'center' ? (1 - fadeIn) * 20 : 0;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        padding: '64px 80px',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        alignItems: align === 'center' ? 'center' : 'flex-start',
        fontFamily: STUDIO_FONT_FAMILY,
      }}
    >
      <div
        style={{
          opacity,
          transform: `translate(${slideX}px, ${slideY}px)`,
          textAlign: align,
        }}
      >
        {badge ? (
          <div
            style={{
              display: 'inline-block',
              fontSize: 15,
              letterSpacing: '0.24em',
              color: '#6ec1ff',
              border: '1px solid rgba(110, 193, 255, 0.45)',
              background: 'rgba(10, 26, 52, 0.55)',
              padding: '4px 14px',
              borderRadius: 999,
              marginBottom: 14,
            }}
          >
            {badge}
          </div>
        ) : null}
        <div
          style={{
            fontSize: 54,
            fontWeight: 700,
            color: '#f7fbff',
            letterSpacing: '0.08em',
            textShadow: '0 6px 28px rgba(0, 0, 0, 0.65)',
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div
            style={{
              marginTop: 10,
              fontSize: 22,
              color: '#b8d4f4',
              letterSpacing: '0.16em',
            }}
          >
            {subtitle}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
}

/**
 * 确定性视频转场包装器
 */
export function TransitionWrapper({
  children,
  fadeInFrames = 12,
  fadeOutFrames = 12,
}: {
  children: React.ReactNode;
  fadeInFrames?: number;
  fadeOutFrames?: number;
}) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const inOpacity =
    fadeInFrames > 0
      ? interpolate(frame, [0, fadeInFrames], [0, 1], { extrapolateRight: 'clamp' })
      : 1;
  const outOpacity =
    fadeOutFrames > 0
      ? interpolate(
          frame,
          [Math.max(0, durationInFrames - fadeOutFrames), durationInFrames - 1],
          [1, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
        )
      : 1;

  return <AbsoluteFill style={{ opacity: Math.min(inOpacity, outOpacity) }}>{children}</AbsoluteFill>;
}

/**
 * 确定性动态柱状图表组件（适用于科普/数据可视化视频）
 */
export function AnimatedChart({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: number; color?: string }[];
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div
      style={{
        fontFamily: STUDIO_FONT_FAMILY,
        background: 'rgba(10, 18, 34, 0.85)',
        border: '1px solid rgba(110, 178, 255, 0.25)',
        borderRadius: 16,
        padding: 32,
        width: '100%',
      }}
    >
      <div style={{ color: '#e8f1ff', fontSize: 28, fontWeight: 700, marginBottom: 24 }}>
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.map((item, idx) => {
          const delaySec = idx * 0.14;
          const t = Easing.easeOutCubic(Math.min(1, Math.max(0, frame / fps - delaySec) / 0.85));
          const pct = (item.value / maxVal) * 100 * t;
          return (
            <div key={item.label}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  color: '#c7dbf5',
                  fontSize: 20,
                  marginBottom: 6,
                }}
              >
                <span>{item.label}</span>
                <span>{Math.round(item.value * t)}</span>
              </div>
              <div
                style={{
                  height: 16,
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.08)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    borderRadius: 8,
                    background: item.color || 'linear-gradient(90deg, #3b82f6, #38bdf8)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * 极简电影感时间码与帧率状态水印（可选）
 */
export function WatermarkHUD({ label = 'AI-3D-STUDIO' }: { label?: string }) {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const secs = (frame / fps).toFixed(2).padStart(5, '0');

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        padding: '24px 36px',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        flexDirection: 'row',
        fontFamily: '"Consolas", "Microsoft YaHei", monospace',
        fontSize: 14,
        color: 'rgba(186, 214, 248, 0.65)',
        letterSpacing: '0.1em',
      }}
    >
      <div>{label}</div>
      <div>
        {width}×{height} · {fps}FPS · F{String(frame + 1).padStart(3, '0')}/{durationInFrames} · T
        {secs}s
      </div>
    </AbsoluteFill>
  );
}
