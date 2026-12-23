import React from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { frameToTime } from '@ai3d/animation-engine';
import { AnimatedTitle, SubtitleOverlay, TransitionWrapper } from '@ai3d/video-components';
import { SharedThreeScene } from '../scene/Scene';

export const ProjectVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeSeconds = frameToTime(frame, fps);

  return (
    <AbsoluteFill style={{ backgroundColor: '#050814' }}>
      <TransitionWrapper>
        <ThreeCanvas
          width={width}
          height={height}
          camera={{ position: [0, 1.5, 6.8], fov: 42 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <color attach="background" args={['#050814']} />
          <SharedThreeScene timeSeconds={timeSeconds} />
        </ThreeCanvas>
        <AnimatedTitle title="{{DISPLAY_NAME}}" subtitle="THREE.JS + REMOTION 联合视频" startSec={0.2} endSec={4} />
        <SubtitleOverlay cues={[{ startSec: 0.4, endSec: 7.5, text: '确定性逐帧三维渲染演示' }]} />
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
