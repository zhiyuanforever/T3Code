import React from 'react';
import * as THREE from 'three';
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { frameToTime } from '@ai3d/animation-engine';
import { AnimatedTitle, SubtitleOverlay, TransitionWrapper } from '@ai3d/video-components';
import { MainScene } from '../scene/MainScene';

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
          camera={{ position: [5, 2.8, 6], fov: 42 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <color attach="background" args={['#050814']} />
          <MainScene timeSeconds={timeSeconds} modelUrl={staticFile('models/asset.glb')} />
        </ThreeCanvas>
        <AnimatedTitle title="{{DISPLAY_NAME}}" subtitle="BLENDER + THREE.JS + REMOTION" startSec={0.2} endSec={4} />
        <SubtitleOverlay cues={[{ startSec: 0.4, endSec: 9.5, text: '完整三维创作工作流模板输出' }]} />
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
