import React, { Suspense, useRef, useState } from 'react';
import { CameraController, LightingSystem, ModelLoader, SceneManager } from '@ai3d/three-components';
import { downloadCanvasScreenshot } from '@ai3d/utilities';

export function App() {
  const [url, setUrl] = useState('/models/orbital_station.glb');
  const [bg, setBg] = useState('#080d1a');
  const [autoRotate, setAutoRotate] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <SceneManager
        background={bg}
        cameraPosition={[6, 3.6, 6.8]}
        onCanvasReady={(c) => {
          canvasRef.current = c;
        }}
      >
        <LightingSystem preset="studio" intensity={1.25} />
        <Suspense fallback={null}>
          <ModelLoader url={url} normalizeSize={5.0} wireframe={wireframe} />
        </Suspense>
        <gridHelper args={[12, 12, '#28456e', '#142238']} position={[0, -2.5, 0]} />
        <CameraController cinematic={false} autoRotate={autoRotate} />
      </SceneManager>
      <div style={{ position: 'absolute', top: 16, left: 16, display: 'flex', gap: 8, flexWrap: 'wrap', background: 'rgba(8,14,26,0.82)', padding: 12, borderRadius: 12, border: '1px solid rgba(110,178,255,0.28)' }}>
        <strong style={{ marginRight: 8 }}>{{DISPLAY_NAME}}</strong>
        <button type="button" onClick={() => setAutoRotate((v) => !v)}>自动旋转: {autoRotate ? '开' : '关'}</button>
        <button type="button" onClick={() => setWireframe((v) => !v)}>线框: {wireframe ? '开' : '关'}</button>
        <button type="button" onClick={() => setBg(bg === '#080d1a' ? '#dce4f0' : '#080d1a')}>切换背景</button>
        <label style={{ cursor: 'pointer' }}>
          载入GLB
          <input
            type="file"
            accept=".glb,.gltf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setUrl(URL.createObjectURL(f));
            }}
          />
        </label>
        <button type="button" onClick={() => canvasRef.current && downloadCanvasScreenshot(canvasRef.current, '{{PROJECT_ID}}-model.png')}>
          导出截图
        </button>
      </div>
    </div>
  );
}
