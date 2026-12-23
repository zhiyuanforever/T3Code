import React, { useEffect, useState } from 'react';
import { CameraController, SceneManager } from '@ai3d/three-components';
import { MainScene } from './scene/MainScene';

export function App() {
  const [time, setTime] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setTime((t) => (t + Math.min(0.1, (now - last) / 1000)) % 10);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <SceneManager background="#050814" cameraPosition={[5, 2.8, 6]}>
      <MainScene timeSeconds={time} />
      <CameraController cinematic={false} />
    </SceneManager>
  );
}
