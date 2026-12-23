import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import { createProceduralSpaceEnvironment } from '@ai3d/three-components';
import {
  AnimatedTitle,
  SubtitleOverlay,
  TransitionWrapper,
  WatermarkHUD,
  type SubtitleCue,
} from '@ai3d/video-components';
import { frameToTime } from '@ai3d/animation-engine';
import { PlanetLabScene } from '../scene/PlanetLabScene';

const PLANET_LAB_SUBTITLES: SubtitleCue[] = [
  {
    startSec: 0.4,
    endSec: 3.1,
    text: '低地球轨道 · 420 公里高空',
    subtext: 'LOW EARTH ORBIT · BLENDER PROCEDURAL GLB ASSET',
  },
  {
    startSec: 3.3,
    endSec: 6.3,
    text: '离心居住环与硅晶太阳能阵列稳定展开',
    subtext: 'CENTRIFUGE HABITAT RING & DUAL-WING SOLAR ARRAYS',
  },
  {
    startSec: 6.5,
    endSec: 9.6,
    text: '掠过地球晨昏线，点亮行星实验室之夜',
    subtext: 'DETERMINISTIC THREE.JS + REMOTION FULL PIPELINE',
  },
];

function RemotionSpaceEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const envTex = createProceduralSpaceEnvironment(gl);
    const prev = scene.environment;
    scene.environment = envTex;
    return () => {
      scene.environment = prev;
      envTex.dispose();
    };
  }, [gl, scene]);
  return null;
}

export interface PlanetLabVideoProps {
  showWatermark?: boolean;
  sunAngleDeg?: number;
  modelPublicPath?: string;
}

/**
 * 「星球实验室」10 秒电影级三维视频合成（完全确定性：time = frame / fps）
 */
export const PlanetLabVideo: React.FC<PlanetLabVideoProps> = ({
  showWatermark = true,
  sunAngleDeg = 28,
  modelPublicPath = 'models/orbital_station.glb',
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeSeconds = frameToTime(frame, fps);
  const modelUrl = staticFile(modelPublicPath);

  const [renderHandle] = useState(() => delayRender('等待轨道空间站 GLB 模型加载'));
  const releasedRef = useRef(false);

  const releaseOnce = useCallback(() => {
    if (!releasedRef.current) {
      releasedRef.current = true;
      // 额外等待一帧让 Three.js 完成材质与环境贴图首次上传
      requestAnimationFrame(() => {
        continueRender(renderHandle);
      });
    }
  }, [renderHandle]);

  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      releaseOnce();
    }, 12000);
    return () => {
      clearTimeout(fallbackTimer);
      if (!releasedRef.current) {
        releasedRef.current = true;
        continueRender(renderHandle);
      }
    };
  }, [renderHandle, releaseOnce]);

  return (
    <AbsoluteFill style={{ backgroundColor: '#040711' }}>
      <TransitionWrapper fadeInFrames={10} fadeOutFrames={12}>
        <ThreeCanvas
          width={width}
          height={height}
          shadows
          camera={{ position: [8, 3.2, 8.5], fov: 44, near: 0.05, far: 1200 }}
          gl={{
            antialias: true,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <color attach="background" args={['#040711']} />
          <RemotionSpaceEnvironment />
          <PlanetLabScene
            timeSeconds={timeSeconds}
            cinematicCamera
            sunAngleDeg={sunAngleDeg}
            showClouds
            showOrbitRing
            enablePostProcessing={false}
            modelUrl={modelUrl}
            onStationLoaded={releaseOnce}
          />
        </ThreeCanvas>

        <AnimatedTitle
          badge="AI-3D-STUDIO · FULL PIPELINE"
          title="星球实验室"
          subtitle="BLENDER · THREE.JS · REMOTION · FFMPEG"
          startSec={0.2}
          endSec={3.4}
          align="left"
        />

        <SubtitleOverlay cues={PLANET_LAB_SUBTITLES} bottomOffset={56} />

        {showWatermark ? <WatermarkHUD label="AI-3D-STUDIO · PLANET LABORATORY" /> : null}
      </TransitionWrapper>
    </AbsoluteFill>
  );
};
