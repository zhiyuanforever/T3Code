import React from 'react';
import * as THREE from 'three';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { LightingSystem, ParticleSystem } from '@ai3d/three-components';
import { AnimatedTitle, SubtitleOverlay, TransitionWrapper, WatermarkHUD } from '@ai3d/video-components';
import { frameToTime } from '@ai3d/animation-engine';

const KineticSculpture: React.FC<{ timeSeconds: number }> = ({ timeSeconds }) => {
  const angle = timeSeconds * 0.85;
  return (
    <group rotation={[0.25, angle, 0]}>
      <mesh castShadow receiveShadow>
        <torusKnotGeometry args={[1.45, 0.42, 160, 28]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.82} roughness={0.22} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, -angle * 1.4]}>
        <torusGeometry args={[2.55, 0.08, 20, 80]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.18} />
      </mesh>
    </group>
  );
};

export const ThreeRemotionDemo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeSeconds = frameToTime(frame, fps);

  return (
    <AbsoluteFill style={{ backgroundColor: '#050814' }}>
      <TransitionWrapper fadeInFrames={10} fadeOutFrames={10}>
        <ThreeCanvas
          width={width}
          height={height}
          camera={{ position: [0, 1.4, 7.2], fov: 40 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <color attach="background" args={['#050814']} />
          <LightingSystem preset="dramatic" intensity={1.25} />
          <ParticleSystem count={1200} minRadius={12} maxRadius={45} seed={777} pointSize={0.45} />
          <KineticSculpture timeSeconds={timeSeconds} />
        </ThreeCanvas>
        <AnimatedTitle
          badge="THREE.JS + REMOTION"
          title="确定性三维视频模板"
          subtitle="FRAME-BY-FRAME PROCEDURAL 3D RENDERING"
          startSec={0.2}
          endSec={4.5}
        />
        <SubtitleOverlay
          cues={[
            {
              startSec: 0.4,
              endSec: 4.8,
              text: 'Three.js 实时场景与 Remotion 离线视频共享同一套动画数学函数',
            },
          ]}
        />
        <WatermarkHUD label="AI-3D-STUDIO · THREE+REMOTION" />
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
