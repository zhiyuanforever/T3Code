import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Cloud,
  Compass,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  Video,
} from 'lucide-react';
import type { RendererCapabilityReport } from '@ai3d/shared';
import {
  PerformanceMonitor,
  SceneManager,
  type PerformanceSample,
} from '@ai3d/three-components';
import { downloadCanvasScreenshot } from '@ai3d/utilities';
import { PLANET_LAB_DURATION_SEC, PlanetLabScene } from './scene/PlanetLabScene';

function parseQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const t = params.get('t');
  const hud = params.get('hud');
  const mode = params.get('mode');
  return {
    initialTime: t !== null && !Number.isNaN(Number(t)) ? Number(t) : 1.8,
    autoPlay: params.get('autoplay') !== '0' && t === null,
    hideHud: hud === '0',
    cinematic: mode !== 'free',
  };
}

export function App() {
  const query = parseQueryParams();
  const [timeSeconds, setTimeSeconds] = useState<number>(query.initialTime);
  const [playing, setPlaying] = useState<boolean>(query.autoPlay);
  const [speed, setSpeed] = useState<number>(1.0);
  const [cinematicCamera, setCinematicCamera] = useState<boolean>(query.cinematic);
  const [sunAngleDeg, setSunAngleDeg] = useState<number>(28);
  const [showClouds, setShowClouds] = useState<boolean>(true);
  const [showOrbitRing, setShowOrbitRing] = useState<boolean>(true);
  const [enableBloom, setEnableBloom] = useState<boolean>(false);
  const [showHud, setShowHud] = useState<boolean>(!query.hideHud);
  const [gpuReport, setGpuReport] = useState<RendererCapabilityReport | null>(null);
  const [perf, setPerf] = useState<PerformanceSample | null>(null);
  const [stationStats, setStationStats] = useState<{ meshes: number; animations: string[] } | null>(
    null,
  );
  const [toast, setToast] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      setTimeSeconds((prev) => (prev + dt * speed) % PLANET_LAB_DURATION_SEC);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed]);

  const handleScreenshot = useCallback(() => {
    if (!canvasRef.current) return;
    const filename = `planet-laboratory-t${timeSeconds.toFixed(2)}s.png`;
    downloadCanvasScreenshot(canvasRef.current, filename);
    setToast(`已导出高清截图：${filename}`);
    setTimeout(() => setToast(''), 2600);
  }, [timeSeconds]);

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement) => {
    canvasRef.current = canvas;
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', background: '#040711' }}>
      <SceneManager
        background="#040711"
        cameraPosition={[8, 3.2, 8.5]}
        cameraFov={44}
        preserveDrawingBuffer
        onRendererDetected={setGpuReport}
        onCanvasReady={handleCanvasReady}
      >
        <PlanetLabScene
          timeSeconds={timeSeconds}
          cinematicCamera={cinematicCamera}
          sunAngleDeg={sunAngleDeg}
          showClouds={showClouds}
          showOrbitRing={showOrbitRing}
          enablePostProcessing={enableBloom}
          onStationLoaded={setStationStats}
        />
        <PerformanceMonitor onSample={setPerf} intervalMs={600} />
      </SceneManager>

      {/* 顶部标题与 GPU 硬件状态栏 */}
      {showHud ? (
        <div
          style={{
            position: 'absolute',
            top: 18,
            left: 20,
            right: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            pointerEvents: 'none',
            gap: 16,
          }}
        >
          <div
            style={{
              background: 'rgba(7, 14, 28, 0.78)',
              border: '1px solid rgba(102, 178, 255, 0.28)',
              borderRadius: 14,
              padding: '14px 18px',
              backdropFilter: 'blur(10px)',
              pointerEvents: 'auto',
              maxWidth: 440,
            }}
          >
            <div
              style={{
                fontSize: 11,
                letterSpacing: '0.2em',
                color: '#67b8ff',
                textTransform: 'uppercase',
              }}
            >
              AI-3D-STUDIO · 端到端基准作品
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: '#f5f9ff' }}>
              星球实验室 · 轨道空间站
            </h1>
            <p style={{ fontSize: 12, color: '#9eb8da', marginTop: 4, lineHeight: 1.5 }}>
              Blender 程序化建模 GLB 资产 + GLSL 地球大气/昼夜城市灯光 + 确定性时间轨道（与 Remotion 1080P 视频逐帧同源）
            </p>
          </div>

          {/* 右上角实时渲染器与性能监控卡 */}
          <div
            data-testid="gpu-hud"
            style={{
              background: 'rgba(7, 14, 28, 0.78)',
              border: '1px solid rgba(102, 178, 255, 0.28)',
              borderRadius: 14,
              padding: '12px 16px',
              backdropFilter: 'blur(10px)',
              pointerEvents: 'auto',
              minWidth: 270,
              fontSize: 12,
              lineHeight: 1.65,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#7cc4ff', fontWeight: 600 }}>
              <span>实时三维渲染监测</span>
              <span>{perf ? `${perf.fps} FPS` : '-- FPS'}</span>
            </div>
            <div style={{ color: '#dbe8fa', marginTop: 4 }}>
              渲染通道：{gpuReport?.webgl2Supported ? 'WebGL 2.0' : 'WebGL'}
              {gpuReport?.webgpuSupported ? ' · WebGPU 就绪' : ''}
            </div>
            <div style={{ color: '#9eb8da' }}>
              加速类型：
              <span style={{ color: gpuReport?.category === 'software' ? '#fbbf24' : '#4ade80' }}>
                {gpuReport?.categoryLabel || '检测中...'}
              </span>
            </div>
            <div
              style={{
                color: '#88a4c7',
                fontSize: 11,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 280,
              }}
              title={gpuReport?.renderer}
            >
              GPU：{gpuReport?.renderer || '探测中...'}
            </div>
            <div style={{ color: '#88a4c7', fontSize: 11, marginTop: 2 }}>
              网格：{stationStats ? `${stationStats.meshes} 部件 (GLB)` : '加载中...'} · DrawCalls：
              {perf?.drawCalls ?? '-'} · 三角面：{perf ? perf.triangles.toLocaleString() : '-'}
            </div>
          </div>
        </div>
      ) : null}

      {/* 底部交互控制条 */}
      {showHud ? (
        <div
          style={{
            position: 'absolute',
            left: 20,
            right: 20,
            bottom: 18,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: 'rgba(7, 14, 28, 0.82)',
            border: '1px solid rgba(102, 178, 255, 0.28)',
            borderRadius: 14,
            padding: '12px 16px',
            backdropFilter: 'blur(12px)',
          }}
        >
          {/* 播放与时间轴 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 320px' }}>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              style={btnStyle(playing)}
              title="播放/暂停确定性轨道"
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
              <span>{playing ? '暂停' : '播放'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTimeSeconds(0)}
              style={btnStyle(false)}
              title="重置时间到 0.00s"
            >
              <RotateCcw size={15} />
            </button>
            <input
              type="range"
              min={0}
              max={PLANET_LAB_DURATION_SEC}
              step={0.02}
              value={timeSeconds}
              onChange={(e) => {
                setPlaying(false);
                setTimeSeconds(Number(e.target.value));
              }}
              style={{ flex: 1, accentColor: '#38bdf8' }}
            />
            <span
              style={{
                fontFamily: 'Consolas, monospace',
                fontSize: 12,
                color: '#bfe0ff',
                minWidth: 96,
                textAlign: 'right',
              }}
            >
              {timeSeconds.toFixed(2)}s / {PLANET_LAB_DURATION_SEC}.00s
            </span>
          </div>

          {/* 视角、光照与功能按钮 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setCinematicCamera((v) => !v)}
              style={btnStyle(cinematicCamera)}
            >
              {cinematicCamera ? <Video size={14} /> : <Compass size={14} />}
              <span>{cinematicCamera ? '电影运镜' : '自由视角'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowClouds((v) => !v)}
              style={btnStyle(showClouds)}
            >
              <Cloud size={14} />
              <span>云层</span>
            </button>

            <button
              type="button"
              onClick={() => setShowOrbitRing((v) => !v)}
              style={btnStyle(showOrbitRing)}
            >
              <Compass size={14} />
              <span>轨道线</span>
            </button>

            <button
              type="button"
              onClick={() => setEnableBloom((v) => !v)}
              style={btnStyle(enableBloom)}
            >
              <Sparkles size={14} />
              <span>辉光后处理</span>
            </button>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: '#bfd6f2',
                padding: '6px 10px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.06)',
              }}
            >
              <Sun size={14} color="#fbbf24" />
              <span>太阳角</span>
              <input
                type="range"
                min={-120}
                max={120}
                value={sunAngleDeg}
                onChange={(e) => setSunAngleDeg(Number(e.target.value))}
                style={{ width: 72, accentColor: '#fbbf24' }}
              />
            </label>

            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              style={{
                background: 'rgba(255,255,255,0.08)',
                color: '#eaf4ff',
                border: '1px solid rgba(110, 178, 255, 0.25)',
                borderRadius: 8,
                padding: '6px 8px',
                fontSize: 12,
              }}
            >
              <option value={0.5} style={{ color: '#0f172a' }}>0.5x 倍速</option>
              <option value={1} style={{ color: '#0f172a' }}>1.0x 正常</option>
              <option value={2} style={{ color: '#0f172a' }}>2.0x 快进</option>
            </select>

            <button type="button" onClick={handleScreenshot} style={btnStyle(true)}>
              <Camera size={14} />
              <span>高清截图</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* 纯净模式切换按钮 */}
      <button
        type="button"
        onClick={() => setShowHud((v) => !v)}
        style={{
          position: 'absolute',
          bottom: showHud ? 84 : 16,
          right: 20,
          ...btnStyle(false),
          opacity: 0.78,
        }}
        title="显示/隐藏界面控制层"
      >
        <Eye size={14} />
        <span>{showHud ? '隐藏界面' : '显示控制栏'}</span>
      </button>

      {toast ? (
        <div
          style={{
            position: 'absolute',
            top: 88,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(14, 116, 144, 0.92)',
            color: '#fff',
            padding: '8px 18px',
            borderRadius: 999,
            fontSize: 13,
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
          }}
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}

function btnStyle(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 12px',
    borderRadius: 8,
    border: active ? '1px solid rgba(56, 189, 248, 0.7)' : '1px solid rgba(148, 184, 232, 0.25)',
    background: active ? 'rgba(14, 116, 184, 0.45)' : 'rgba(255, 255, 255, 0.06)',
    color: '#eef6ff',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
  };
}
