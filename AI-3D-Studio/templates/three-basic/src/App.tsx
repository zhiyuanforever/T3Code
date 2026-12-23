import React, { useEffect, useRef, useState } from 'react';
import type { RendererCapabilityReport } from '@ai3d/shared';
import {
  CameraController,
  LightingSystem,
  ParticleSystem,
  PerformanceMonitor,
  SceneManager,
  type PerformanceSample,
} from '@ai3d/three-components';
import { downloadCanvasScreenshot } from '@ai3d/utilities';

function HeroSculpture({ time }: { time: number }) {
  return (
    <group rotation={[0.25, time * 0.65, 0]}>
      <mesh castShadow receiveShadow>
        <torusKnotGeometry args={[1.35, 0.38, 160, 28]} />
        <meshStandardMaterial color="#38bdf8" metalness={0.86} roughness={0.2} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, -time * 0.9]}>
        <torusGeometry args={[2.4, 0.06, 16, 72]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.18} />
      </mesh>
    </group>
  );
}

export function App() {
  const [time, setTime] = useState(0);
  const [gpu, setGpu] = useState<RendererCapabilityReport | null>(null);
  const [perf, setPerf] = useState<PerformanceSample | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      setTime((t) => t + Math.min(0.1, (now - last) / 1000));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <SceneManager
        background="#060b16"
        cameraPosition={[0, 1.8, 6.8]}
        onRendererDetected={setGpu}
        onCanvasReady={(c) => {
          canvasRef.current = c;
        }}
      >
        <LightingSystem preset="dramatic" intensity={1.2} />
        <ParticleSystem count={1500} minRadius={16} maxRadius={60} seed={42} pointSize={0.45} />
        <HeroSculpture time={time} />
        <CameraController cinematic={false} autoRotate autoRotateSpeed={0.5} />
        <PerformanceMonitor onSample={setPerf} />
      </SceneManager>
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          background: 'rgba(8,14,28,0.8)',
          border: '1px solid rgba(110,178,255,0.28)',
          borderRadius: 12,
          padding: '10px 14px',
          fontSize: 12,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 15 }}>{{DISPLAY_NAME}}</div>
        <div style={{ color: '#9ec4f5', marginTop: 4 }}>
          {gpu?.categoryLabel || 'WebGL 2'} · {perf ? `${perf.fps} FPS` : '-- FPS'}
        </div>
        <button
          type="button"
          onClick={() => canvasRef.current && downloadCanvasScreenshot(canvasRef.current, '{{PROJECT_ID}}.png')}
          style={{
            marginTop: 8,
            padding: '5px 10px',
            borderRadius: 6,
            border: '1px solid #38bdf8',
            background: 'rgba(14,116,184,0.45)',
            color: '#fff',
            cursor: 'pointer',
          }}
        >
          高清截图
        </button>
      </div>
    </div>
  );
}
