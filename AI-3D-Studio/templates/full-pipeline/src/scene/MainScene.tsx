import React, { Suspense } from 'react';
import { LightingSystem, ModelLoader, ParticleSystem } from '@ai3d/three-components';

export function MainScene({
  timeSeconds,
  modelUrl = '/models/asset.glb',
}: {
  timeSeconds: number;
  modelUrl?: string;
}) {
  return (
    <>
      <LightingSystem preset="space" intensity={1.2} />
      <ParticleSystem count={1800} minRadius={16} maxRadius={65} seed={42} pointSize={0.5} />
      <group rotation={[0.18, timeSeconds * 0.6, 0]}>
        <Suspense fallback={null}>
          <ModelLoader url={modelUrl} normalizeSize={3.6} />
        </Suspense>
      </group>
    </>
  );
}
