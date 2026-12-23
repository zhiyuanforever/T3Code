import React from 'react';
import { AbsoluteFill } from 'remotion';
import {
  AnimatedChart,
  AnimatedTitle,
  STUDIO_FONT_FAMILY,
  SubtitleOverlay,
  TransitionWrapper,
  WatermarkHUD,
} from '@ai3d/video-components';

export const MainVideo: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(circle at 50% 30%, #162e58 0%, #070d1c 70%, #03060d 100%)',
        fontFamily: STUDIO_FONT_FAMILY,
      }}
    >
      <TransitionWrapper fadeInFrames={10} fadeOutFrames={10}>
        <AnimatedTitle
          badge="AI-3D-STUDIO · REMOTION"
          title="{{DISPLAY_NAME}}"
          subtitle="确定性动画时间轴与数据可视化模板"
          startSec={0}
          endSec={5}
        />
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: '180px 140px 120px' }}>
          <AnimatedChart
            title="关键指标演示"
            items={[
              { label: '渲染效率', value: 94 },
              { label: '画面精度', value: 98 },
              { label: '模板复用度', value: 91 },
            ]}
          />
        </AbsoluteFill>
        <SubtitleOverlay
          cues={[{ startSec: 0.3, endSec: 4.7, text: '{{DISPLAY_NAME}} · 确定性 1080P 视频输出' }]}
        />
        <WatermarkHUD label="{{DISPLAY_NAME}}" />
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
