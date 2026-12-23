import React, { useEffect, useState } from 'react';
import { CameraController, SceneManager } from '@ai3d/three-components';
import { SharedThreeScene } from './scene/Scene';

export function App() {
  const [time, setTime] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setTime((t) => (t + Math.min(0.1, (now - last) / 1000)) % 8);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <SceneManager background="#050814" cameraPosition={[0, 1.5, 6.8]}>
      <SharedThreeScene timeSeconds={time} />
      <CameraController cinematic={false} />
    </SceneManager>
  );
}
