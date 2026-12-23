import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { EffectComposer, Bloom, DepthOfField, Vignette } from '@react-three/postprocessing';
import type { RendererCapabilityReport } from '@ai3d/shared';
import type { DeterministicCameraPath, Vec3Tuple } from '@ai3d/animation-engine';
import { generateDeterministicStarfield } from '@ai3d/utilities';
import { detectRendererCapability } from './gpuDetector';
import {
  AnimationController,
  ResourceManager,
  createProceduralSpaceEnvironment,
} from './core';

export interface SceneManagerProps {
  children: React.ReactNode;
  background?: string;
  shadows?: boolean;
  dpr?: [number, number];
  cameraPosition?: Vec3Tuple;
  cameraFov?: number;
  useProceduralEnv?: boolean;
  preserveDrawingBuffer?: boolean;
  onRendererDetected?: (report: RendererCapabilityReport) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  className?: string;
  style?: React.CSSProperties;
}

function ProceduralEnvironmentBridge({
  enabled,
  onRendererDetected,
  onCanvasReady,
}: {
  enabled: boolean;
  onRendererDetected?: (report: RendererCapabilityReport) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
}) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (onCanvasReady) onCanvasReady(gl.domElement);
    if (onRendererDetected) {
      const ctx = gl.getContext();
      onRendererDetected(detectRendererCapability(ctx));
    }
  }, [gl, onCanvasReady, onRendererDetected]);

  useEffect(() => {
    if (!enabled) return;
    const envTex = createProceduralSpaceEnvironment(gl);
    const prevEnv = scene.environment;
    scene.environment = envTex;
    return () => {
      scene.environment = prevEnv;
      envTex.dispose();
    };
  }, [enabled, gl, scene]);

  return null;
}

/**
 * 统一 Three.js 场景管理器（默认优先兼容性最佳的 WebGL 2 + ACESFilmic 色调映射 + 离线 PMREM 环境反射）
 */
export function SceneManager({
  children,
  background = '#050814',
  shadows = true,
  dpr = [1, 2],
  cameraPosition = [6, 3.5, 8],
  cameraFov = 42,
  useProceduralEnv = true,
  preserveDrawingBuffer = true,
  onRendererDetected,
  onCanvasReady,
  className,
  style,
}: SceneManagerProps) {
  return (
    <Canvas
      shadows={shadows}
      dpr={dpr}
      camera={{ position: cameraPosition, fov: cameraFov, near: 0.05, far: 1200 }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      className={className}
      style={{ width: '100%', height: '100%', display: 'block', ...style }}
    >
      <color attach="background" args={[background]} />
      <ProceduralEnvironmentBridge
        enabled={useProceduralEnv}
        onRendererDetected={onRendererDetected}
        onCanvasReady={onCanvasReady}
      />
      {children}
    </Canvas>
  );
}

export interface LightingSystemProps {
  preset?: 'space' | 'studio' | 'dramatic' | 'daylight';
  intensity?: number;
  sunDirection?: Vec3Tuple;
  castShadow?: boolean;
}

export function LightingSystem({
  preset = 'space',
  intensity = 1.0,
  sunDirection = [24, 10, 16],
  castShadow = true,
}: LightingSystemProps) {
  const configs = {
    space: {
      ambient: 0.22,
      hemiSky: '#6da8ff',
      hemiGround: '#070b14',
      hemiInt: 0.35,
      keyColor: '#fff6e8',
      keyInt: 3.1,
      rimColor: '#4c94ff',
      rimInt: 1.15,
    },
    studio: {
      ambient: 0.4,
      hemiSky: '#d8e6ff',
      hemiGround: '#242936',
      hemiInt: 0.65,
      keyColor: '#ffffff',
      keyInt: 2.4,
      rimColor: '#9cc4ff',
      rimInt: 1.2,
    },
    dramatic: {
      ambient: 0.12,
      hemiSky: '#3b64a8',
      hemiGround: '#050608',
      hemiInt: 0.25,
      keyColor: '#ffd9a8',
      keyInt: 3.6,
      rimColor: '#3ea4ff',
      rimInt: 1.6,
    },
    daylight: {
      ambient: 0.5,
      hemiSky: '#c7e2ff',
      hemiGround: '#3d3a35',
      hemiInt: 0.8,
      keyColor: '#fff8ec',
      keyInt: 2.8,
      rimColor: '#b8dcff',
      rimInt: 0.7,
    },
  };

  const c = configs[preset];

  return (
    <group name="LightingSystem">
      <ambientLight intensity={c.ambient * intensity} />
      <hemisphereLight args={[c.hemiSky, c.hemiGround, c.hemiInt * intensity]} />
      <directionalLight
        position={sunDirection}
        intensity={c.keyInt * intensity}
        color={c.keyColor}
        castShadow={castShadow}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={[-sunDirection[0] * 0.6, -sunDirection[1] * 0.4, -sunDirection[2] * 0.6]}
        intensity={c.rimInt * intensity}
        color={c.rimColor}
      />
    </group>
  );
}

export interface CameraControllerProps {
  cinematic?: boolean;
  cameraPath?: DeterministicCameraPath;
  timeSeconds?: number;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  target?: Vec3Tuple;
  minDistance?: number;
  maxDistance?: number;
  enableDamping?: boolean;
}

export function CameraController({
  cinematic = false,
  cameraPath,
  timeSeconds = 0,
  autoRotate = false,
  autoRotateSpeed = 0.6,
  target = [0, 0, 0],
  minDistance = 1.5,
  maxDistance = 120,
  enableDamping = true,
}: CameraControllerProps) {
  const { camera } = useThree();

  useFrame(() => {
    if (cinematic && cameraPath) {
      const pose = cameraPath.sampleAtTime(timeSeconds);
      camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
      camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - pose.fov) > 0.01) {
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
      }
    }
  });

  if (cinematic) return null;

  return (
    <OrbitControls
      makeDefault
      target={target}
      autoRotate={autoRotate}
      autoRotateSpeed={autoRotateSpeed}
      minDistance={minDistance}
      maxDistance={maxDistance}
      enableDamping={enableDamping}
      dampingFactor={0.07}
    />
  );
}

export interface ParticleSystemProps {
  count?: number;
  minRadius?: number;
  maxRadius?: number;
  seed?: number;
  pointSize?: number;
  opacity?: number;
  rotationY?: number;
}

/**
 * 确定性粒子系统（固定随机种子，实时与离线渲染结果逐帧一致）
 */
export function ParticleSystem({
  count = 3200,
  minRadius = 60,
  maxRadius = 240,
  seed = 1024,
  pointSize = 1.4,
  opacity = 0.92,
  rotationY = 0,
}: ParticleSystemProps) {
  const geometry = useMemo(() => {
    const data = generateDeterministicStarfield(count, minRadius, maxRadius, seed);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    return geo;
  }, [count, minRadius, maxRadius, seed]);

  const starSprite = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.28, 'rgba(235, 245, 255, 0.85)');
      grad.addColorStop(0.65, 'rgba(180, 215, 255, 0.22)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      starSprite?.dispose();
    };
  }, [geometry, starSprite]);

  return (
    <points geometry={geometry} rotation={[0, rotationY, 0]} frustumCulled={false}>
      <pointsMaterial
        size={pointSize * 1.45}
        map={starSprite}
        alphaTest={0.01}
        vertexColors
        transparent
        opacity={opacity}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

export interface PostProcessingProps {
  bloomIntensity?: number;
  bloomThreshold?: number;
  enableDof?: boolean;
  vignetteDarkness?: number;
}

export function PostProcessing({
  bloomIntensity = 0.55,
  bloomThreshold = 0.85,
  enableDof = false,
  vignetteDarkness = 0.38,
}: PostProcessingProps) {
  return (
    <EffectComposer multisampling={4}>
      <Bloom
        intensity={bloomIntensity}
        luminanceThreshold={bloomThreshold}
        luminanceSmoothing={0.25}
        mipmapBlur
      />
      {enableDof ? (
        <DepthOfField focusDistance={0.02} focalLength={0.04} bokehScale={2.2} />
      ) : (
        <></>
      )}
      <Vignette eskil={false} offset={0.24} darkness={vignetteDarkness} />
    </EffectComposer>
  );
}

export interface ModelLoaderProps {
  url: string;
  scale?: number;
  position?: Vec3Tuple;
  rotation?: Vec3Tuple;
  normalizeSize?: number;
  metalnessOverride?: number | null;
  roughnessOverride?: number | null;
  wireframe?: boolean;
  playAnimation?: boolean;
  animationTime?: number | null;
  onLoaded?: (info: { animations: string[]; meshes: number }) => void;
}

/**
 * 通用 GLB/GLTF 模型加载器（支持材质参数调节、骨骼/关键帧动画与自动资源释放）
 */
export function ModelLoader({
  url,
  scale = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  normalizeSize,
  metalnessOverride = null,
  roughnessOverride = null,
  wireframe = false,
  playAnimation = true,
  animationTime = null,
  onLoaded,
}: ModelLoaderProps) {
  const gltf = useGLTF(url);
  const controllerRef = useRef<AnimationController | null>(null);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    if (normalizeSize && normalizeSize > 0) {
      const box = new THREE.Box3().setFromObject(clone);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const factor = normalizeSize / maxDim;
      clone.scale.setScalar(factor);
      clone.position.set(-center.x * factor, -center.y * factor, -center.z * factor);
    }
    return clone;
  }, [gltf.scene, normalizeSize]);

  useEffect(() => {
    const mgr = new ResourceManager();
    let meshCount = 0;
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const clonedMats = mats.map((m) => m.clone());
          mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
        }
      }
    });
    mgr.trackObject(clonedScene);

    const animCtrl = new AnimationController();
    const animNames = animCtrl.bind(clonedScene, gltf.animations || []);
    if (animNames.length > 0) animCtrl.play();
    controllerRef.current = animCtrl;
    onLoaded?.({ animations: animNames, meshes: meshCount });

    return () => {
      animCtrl.dispose();
      mgr.disposeAll();
    };
  }, [clonedScene, gltf.animations, onLoaded]);

  useEffect(() => {
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (metalnessOverride !== null) m.metalness = metalnessOverride;
            if (roughnessOverride !== null) m.roughness = roughnessOverride;
            m.wireframe = wireframe;
          }
        }
      }
    });
  }, [clonedScene, metalnessOverride, roughnessOverride, wireframe]);

  useFrame((_, delta) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    if (animationTime !== null) {
      ctrl.setTime(animationTime);
    } else if (playAnimation) {
      ctrl.update(delta);
    }
  });

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
}

export interface PerformanceSample {
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

/**
 * 实时性能统计采集器（FPS / DrawCalls / Triangles / 资源数）
 */
export function PerformanceMonitor({
  onSample,
  intervalMs = 500,
}: {
  onSample: (sample: PerformanceSample) => void;
  intervalMs?: number;
}) {
  const { gl } = useThree();
  const framesRef = useRef(0);
  const lastTimeRef = useRef(performance.now());

  useFrame(() => {
    framesRef.current += 1;
    const now = performance.now();
    const elapsed = now - lastTimeRef.current;
    if (elapsed >= intervalMs) {
      const fps = Math.round((framesRef.current * 1000) / elapsed);
      framesRef.current = 0;
      lastTimeRef.current = now;
      onSample({
        fps,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      });
    }
  });

  return null;
}
