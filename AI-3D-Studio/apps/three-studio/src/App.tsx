import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Globe,
  Grid,
  Pause,
  Play,
  RotateCw,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { RendererCapabilityReport } from '@ai3d/shared';
import {
  CameraController,
  LightingSystem,
  ModelLoader,
  ParticleSystem,
  PerformanceMonitor,
  SceneManager,
  type PerformanceSample,
} from '@ai3d/three-components';
import { downloadCanvasScreenshot } from '@ai3d/utilities';
import {
  PLANET_LAB_DURATION_SEC,
  PlanetLabScene,
} from '../../../projects/Planet-Laboratory/src/scene/PlanetLabScene';

type StudioView = 'model-viewer' | 'planet-lab';
type BgPreset = 'deep-space' | 'studio-dark' | 'studio-slate' | 'studio-light';
type LightPreset = 'space' | 'studio' | 'dramatic' | 'daylight';

const BG_MAP: Record<BgPreset, { label: string; color: string }> = {
  'deep-space': { label: '深空暗蓝', color: '#050914' },
  'studio-dark': { label: '影棚纯黑', color: '#0f131b' },
  'studio-slate': { label: '中性灰蓝', color: '#1e293b' },
  'studio-light': { label: '明亮展厅', color: '#dbe4f0' },
};

export function App() {
  const params = new URLSearchParams(window.location.search);
  const initialView: StudioView =
    params.get('view') === 'planet-lab' ? 'planet-lab' : 'model-viewer';

  const [view, setView] = useState<StudioView>(initialView);
  const [bgPreset, setBgPreset] = useState<BgPreset>('deep-space');
  const [lightPreset, setLightPreset] = useState<LightPreset>('studio');
  const [lightIntensity, setLightIntensity] = useState<number>(1.2);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [useCustomPbr, setUseCustomPbr] = useState<boolean>(false);
  const [metalness, setMetalness] = useState<number>(0.85);
  const [roughness, setRoughness] = useState<number>(0.26);
  const [playingAnim, setPlayingAnim] = useState<boolean>(true);
  const [modelUrl, setModelUrl] = useState<string>('/models/orbital_station.glb');
  const [modelInfo, setModelInfo] = useState<{ meshes: number; animations: string[] } | null>(null);
  const [gpuReport, setGpuReport] = useState<RendererCapabilityReport | null>(null);
  const [perf, setPerf] = useState<PerformanceSample | null>(null);
  const [planetTime, setPlanetTime] = useState<number>(2.4);
  const [toast, setToast] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (view !== 'planet-lab' || !playingAnim) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setPlanetTime((prev) => (prev + dt) % PLANET_LAB_DURATION_SEC);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [view, playingAnim]);

  const handleLocalGlbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setModelUrl(blobUrl);
    setToast(`已载入本地模型：${file.name}`);
    setTimeout(() => setToast(''), 2500);
  };

  const handleScreenshot = useCallback(() => {
    if (!canvasRef.current) return;
    const filename = `ai3d-studio-${view}-${Date.now()}.png`;
    downloadCanvasScreenshot(canvasRef.current, filename);
    setToast(`已保存高清 PNG：${filename}`);
    setTimeout(() => setToast(''), 2500);
  }, [view]);

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh', background: '#060a14' }}>
      {/* 左侧中文控制侧栏 */}
      <aside
        style={{
          width: 310,
          background: 'rgba(10, 17, 32, 0.96)',
          borderRight: '1px solid rgba(110, 178, 255, 0.2)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          overflowY: 'auto',
          zIndex: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: '#60a5fa', letterSpacing: '0.18em' }}>
            AI-3D-STUDIO · THREE STUDIO
          </div>
          <h1 style={{ fontSize: 19, fontWeight: 700, marginTop: 4 }}>实时三维预览工作台</h1>
        </div>

        {/* 场景切换 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            onClick={() => setView('model-viewer')}
            style={tabBtnStyle(view === 'model-viewer')}
          >
            <Box size={14} /> 模型展示器
          </button>
          <button
            type="button"
            onClick={() => setView('planet-lab')}
            style={tabBtnStyle(view === 'planet-lab')}
          >
            <Globe size={14} /> 星球实验室
          </button>
        </div>

        {view === 'model-viewer' ? (
          <>
            <section style={cardStyle}>
              <div style={cardTitleStyle}>
                <Box size={14} /> 模型来源 (GLB / GLTF)
              </div>
              <div style={{ fontSize: 12, color: '#9cb6d8', marginBottom: 8 }}>
                当前已自动载入 Blender 生成的轨道空间站资产，也可拖选任意本地 `.glb` 模型即时检查。
              </div>
              <label
                style={{
                  display: 'block',
                  textAlign: 'center',
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px dashed rgba(96, 165, 250, 0.5)',
                  background: 'rgba(30, 58, 138, 0.25)',
                  color: '#bae6fd',
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                选择本地 GLB / GLTF 模型文件
                <input
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleLocalGlbUpload}
                  style={{ display: 'none' }}
                />
              </label>
              {modelInfo ? (
                <div style={{ marginTop: 8, fontSize: 11, color: '#84a2c7' }}>
                  网格数：{modelInfo.meshes} · 动画轨道：{modelInfo.animations.length}
                </div>
              ) : null}
            </section>

            <section style={cardStyle}>
              <div style={cardTitleStyle}>
                <Sun size={14} /> 背景与布光预设
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
                {(Object.keys(BG_MAP) as BgPreset[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setBgPreset(k)}
                    style={chipBtnStyle(bgPreset === k)}
                  >
                    {BG_MAP[k].label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
                {(['studio', 'space', 'dramatic', 'daylight'] as LightPreset[]).map((lp) => (
                  <button
                    key={lp}
                    type="button"
                    onClick={() => setLightPreset(lp)}
                    style={chipBtnStyle(lightPreset === lp)}
                  >
                    {lp === 'studio'
                      ? '影棚柔光'
                      : lp === 'space'
                        ? '太空硬光'
                        : lp === 'dramatic'
                          ? '戏剧轮廓'
                          : '自然日光'}
                  </button>
                ))}
              </div>
              <label style={sliderLabelStyle}>
                <span>光照强度：{lightIntensity.toFixed(2)}</span>
                <input
                  type="range"
                  min={0.3}
                  max={2.4}
                  step={0.05}
                  value={lightIntensity}
                  onChange={(e) => setLightIntensity(Number(e.target.value))}
                />
              </label>
            </section>

            <section style={cardStyle}>
              <div style={cardTitleStyle}>
                <Sliders size={14} /> PBR 材质与视图调试
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={() => setAutoRotate((v) => !v)}
                  style={chipBtnStyle(autoRotate)}
                >
                  <RotateCw size={12} /> 自动旋转
                </button>
                <button
                  type="button"
                  onClick={() => setWireframe((v) => !v)}
                  style={chipBtnStyle(wireframe)}
                >
                  <Grid size={12} /> 线框检查
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomPbr((v) => !v)}
                  style={chipBtnStyle(useCustomPbr)}
                >
                  <Sparkles size={12} /> 覆写材质参数
                </button>
              </div>
              {useCustomPbr ? (
                <>
                  <label style={sliderLabelStyle}>
                    <span>金属度 (Metalness)：{metalness.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={metalness}
                      onChange={(e) => setMetalness(Number(e.target.value))}
                    />
                  </label>
                  <label style={sliderLabelStyle}>
                    <span>粗糙度 (Roughness)：{roughness.toFixed(2)}</span>
                    <input
                      type="range"
                      min={0.04}
                      max={1}
                      step={0.02}
                      value={roughness}
                      onChange={(e) => setRoughness(Number(e.target.value))}
                    />
                  </label>
                </>
              ) : (
                <div style={{ fontSize: 11, color: '#84a2c7' }}>
                  当前保留 Blender 导出的原始多材质 PBR 参数。
                </div>
              )}
            </section>
          </>
        ) : (
          <section style={cardStyle}>
            <div style={cardTitleStyle}>
              <Globe size={14} /> 星球实验室轨道回放
            </div>
            <button
              type="button"
              onClick={() => setPlayingAnim((v) => !v)}
              style={{ ...tabBtnStyle(playingAnim), width: '100%', marginBottom: 10 }}
            >
              {playingAnim ? <Pause size={14} /> : <Play size={14} />}
              {playingAnim ? '暂停确定性动画' : '播放确定性动画'}
            </button>
            <label style={sliderLabelStyle}>
              <span>时间轴：{planetTime.toFixed(2)}s / 10.00s</span>
              <input
                type="range"
                min={0}
                max={PLANET_LAB_DURATION_SEC}
                step={0.05}
                value={planetTime}
                onChange={(e) => {
                  setPlayingAnim(false);
                  setPlanetTime(Number(e.target.value));
                }}
              />
            </label>
          </section>
        )}

        {/* GPU 检测与一键截图 */}
        <section style={{ ...cardStyle, marginTop: 'auto' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#7cc4ff', marginBottom: 6 }}>
            图形硬件状态 · {perf ? `${perf.fps} FPS` : '-- FPS'}
          </div>
          <div style={{ fontSize: 11, color: '#b4cbe8', lineHeight: 1.6 }}>
            <div>渲染接口：{gpuReport?.webgl2Supported ? 'WebGL 2.0' : 'WebGL'}</div>
            <div>
              类型：
              <span style={{ color: gpuReport?.category === 'software' ? '#fbbf24' : '#4ade80' }}>
                {gpuReport?.categoryLabel || '检测中'}
              </span>
            </div>
            <div style={{ wordBreak: 'break-all', color: '#7e9abd' }}>
              {gpuReport?.renderer || '等待渲染器就绪...'}
            </div>
            <div>
              DrawCalls：{perf?.drawCalls ?? '-'} · 三角面：{perf ? perf.triangles.toLocaleString() : '-'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleScreenshot}
            style={{
              ...tabBtnStyle(true),
              width: '100%',
              marginTop: 10,
              justifyContent: 'center',
            }}
          >
            <Camera size={14} /> 导出高清 PNG 截图
          </button>
        </section>
      </aside>

      {/* 右侧主三维视口 */}
      <main style={{ flex: 1, position: 'relative' }}>
        <SceneManager
          background={view === 'planet-lab' ? '#040711' : BG_MAP[bgPreset].color}
          cameraPosition={view === 'planet-lab' ? [8, 3.2, 8.5] : [6.5, 4.0, 7.2]}
          cameraFov={42}
          preserveDrawingBuffer
          onRendererDetected={setGpuReport}
          onCanvasReady={(c) => {
            canvasRef.current = c;
          }}
        >
          {view === 'model-viewer' ? (
            <>
              <LightingSystem preset={lightPreset} intensity={lightIntensity} />
              {bgPreset === 'deep-space' ? (
                <ParticleSystem count={1800} minRadius={35} maxRadius={120} seed={303} pointSize={0.55} />
              ) : null}
              <Suspense fallback={null}>
                <ModelLoader
                  url={modelUrl}
                  normalizeSize={5.4}
                  metalnessOverride={useCustomPbr ? metalness : null}
                  roughnessOverride={useCustomPbr ? roughness : null}
                  wireframe={wireframe}
                  playAnimation={playingAnim}
                  onLoaded={setModelInfo}
                />
              </Suspense>
              <gridHelper args={[14, 14, '#25406b', '#13223b']} position={[0, -2.6, 0]} />
              <CameraController
                cinematic={false}
                autoRotate={autoRotate}
                autoRotateSpeed={1.2}
                minDistance={2.0}
                maxDistance={30}
              />
            </>
          ) : (
            <PlanetLabScene
              timeSeconds={planetTime}
              cinematicCamera
              modelUrl="/models/orbital_station.glb"
            />
          )}
          <PerformanceMonitor onSample={setPerf} intervalMs={600} />
        </SceneManager>

        {toast ? (
          <div
            style={{
              position: 'absolute',
              top: 18,
              right: 22,
              background: 'rgba(14, 116, 144, 0.92)',
              color: '#fff',
              padding: '8px 16px',
              borderRadius: 999,
              fontSize: 12,
            }}
          >
            {toast}
          </div>
        ) : null}
      </main>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid rgba(125, 178, 255, 0.16)',
  borderRadius: 12,
  padding: 12,
};

const cardTitleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13,
  fontWeight: 600,
  color: '#dbeafe',
  marginBottom: 8,
};

const sliderLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  color: '#b8d0ee',
  marginBottom: 8,
};

function tabBtnStyle(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: '8px 10px',
    borderRadius: 9,
    border: active ? '1px solid #38bdf8' : '1px solid rgba(148, 184, 232, 0.22)',
    background: active ? 'rgba(14, 116, 184, 0.45)' : 'rgba(255, 255, 255, 0.05)',
    color: '#f1f7ff',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  };
}

function chipBtnStyle(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: '5px 8px',
    borderRadius: 7,
    border: active ? '1px solid rgba(56, 189, 248, 0.7)' : '1px solid rgba(148, 184, 232, 0.2)',
    background: active ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.04)',
    color: active ? '#e0f2fe' : '#a8c2e0',
    fontSize: 11,
    cursor: 'pointer',
  };
}
