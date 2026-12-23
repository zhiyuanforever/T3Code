import React, { Suspense } from 'react';
import { CameraController, LightingSystem, ModelLoader, SceneManager } from '@ai3d/three-components';

export function App() {
  return (
    <SceneManager background="#060b16" cameraPosition={[4.5, 2.8, 5.2]}>
      <LightingSystem preset="studio" intensity={1.2} />
      <Suspense fallback={null}>
        <ModelLoader url="/models/asset.glb" normalizeSize={3.6} />
      </Suspense>
      <CameraController cinematic={false} autoRotate autoRotateSpeed={0.8} />
    </SceneManager>
  );
}
