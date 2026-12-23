import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import {
  AnimatedChart,
  AnimatedTitle,
  STUDIO_FONT_FAMILY,
  SubtitleOverlay,
  TransitionWrapper,
  WatermarkHUD,
} from '@ai3d/video-components';
import { Easing } from '@ai3d/animation-engine';

export const RemotionBasicDemo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const glowShift = Easing.seamlessWave((t % 6) / 6) * 18;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${50 + glowShift}% 35%, #12284d 0%, #060b18 65%, #03060d 100%)`,
        fontFamily: STUDIO_FONT_FAMILY,
      }}
    >
      <TransitionWrapper fadeInFrames={10} fadeOutFrames={10}>
        <AnimatedTitle
          badge="REMOTION VIDEO ENGINE"
          title="AI-3D-Studio 视频动画管线"
          subtitle="确定性时间轴 · 8 套视频预设 · 中文字幕与数据动效"
          startSec={0}
          endSec={5}
          align="left"
        />

        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: '180px 140px 120px',
          }}
        >
          <AnimatedChart
            title="本地三维创作工作流加速能力对比（相对基准分值）"
            items={[
              { label: 'RTX 4060 Cycles OptiX 渲染', value: 96, color: 'linear-gradient(90deg,#38bdf8,#818cf8)' },
              { label: 'Three.js WebGL 2 实时预览', value: 92, color: 'linear-gradient(90deg,#22d3ee,#3b82f6)' },
              { label: 'Remotion + FFmpeg 1080P 输出', value: 88, color: 'linear-gradient(90deg,#34d399,#0ea5e9)' },
              { label: 'Blender bpy 程序化建模复用率', value: 95, color: 'linear-gradient(90deg,#fbbf24,#f97316)' },
            ]}
          />
        </AbsoluteFill>

        <SubtitleOverlay
          cues={[
            {
              startSec: 0.3,
              endSec: 4.8,
              text: '所有动画均遵循 time = frame / fps，任意帧跳转完全一致',
              subtext: 'DETERMINISTIC FRAME-ACCURATE VIDEO PIPELINE',
            },
          ]}
        />
        <WatermarkHUD label="AI-3D-STUDIO · REMOTION DEMO" />
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
