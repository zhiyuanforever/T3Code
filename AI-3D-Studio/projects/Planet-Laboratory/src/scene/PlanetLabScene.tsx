import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  CameraController,
  LightingSystem,
  ModelLoader,
  ParticleSystem,
  PostProcessing,
  atmosphereFragmentShader,
  atmosphereVertexShader,
  cloudFragmentShader,
  cloudVertexShader,
  earthFragmentShader,
  earthVertexShader,
  nebulaSkyFragmentShader,
  nebulaSkyVertexShader,
} from '@ai3d/three-components';
import {
  evaluateScalarTrack,
  lerpVec3,
  type Vec3Tuple,
} from '@ai3d/animation-engine';

export const EARTH_RADIUS = 4.2;
export const EARTH_CENTER: Vec3Tuple = [0, -0.3, 0];
export const ORBIT_RADIUS = 6.25;
export const ORBIT_INCLINATION = (22 * Math.PI) / 180;
export const PLANET_LAB_DURATION_SEC = 10;

export interface StationOrbitPose {
  position: Vec3Tuple;
  rotation: Vec3Tuple;
  orbitAngle: number;
}

/**
 * 确定性开普勒轨道求解器（同一 timeSeconds 在 Three.js 与 Remotion 中位置完全一致）
 */
export function computeStationOrbitPose(timeSeconds: number): StationOrbitPose {
  // 从地球昼侧东半球优雅滑过晨昏线进入近地高光区
  const orbitAngle = 0.42 + timeSeconds * 0.135;
  const rawX = Math.cos(orbitAngle) * ORBIT_RADIUS;
  const rawZ = Math.sin(orbitAngle) * ORBIT_RADIUS;
  const x = rawX;
  const y = EARTH_CENTER[1] + Math.sin(orbitAngle) * Math.sin(ORBIT_INCLINATION) * ORBIT_RADIUS;
  const z = rawZ * Math.cos(ORBIT_INCLINATION);

  // 切线速度方向作为空间站前进姿态
  const nextAngle = orbitAngle + 0.01;
  const nx = Math.cos(nextAngle) * ORBIT_RADIUS;
  const nz = Math.sin(nextAngle) * ORBIT_RADIUS * Math.cos(ORBIT_INCLINATION);

  const yaw = Math.atan2(nx - x, nz - z);
  const pitch = -0.14 + Math.sin(timeSeconds * 0.4) * 0.05;
  const roll = 0.28 + Math.cos(timeSeconds * 0.35) * 0.08;

  return {
    position: [x, y, z],
    rotation: [pitch, yaw, roll],
    orbitAngle,
  };
}

/**
 * 确定性 10 秒电影级运镜轨迹（始终保持空间站与地球构图平衡）
 */
export function computeCinematicCamera(timeSeconds: number): {
  position: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
} {
  const station = computeStationOrbitPose(timeSeconds);
  const sPos = new THREE.Vector3(...station.position);
  const ePos = new THREE.Vector3(...EARTH_CENTER);

  // 局部轨道坐标系：radial 指向太空外侧，tangent 沿飞行方向，up 指向轨道北极
  const radial = sPos.clone().sub(ePos).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(worldUp, radial).normalize();
  const orbitUp = new THREE.Vector3().crossVectors(radial, tangent).normalize();

  // 0s: 广角建立镜头 -> 3.5s: 空间站贴身飞掠特写 -> 6.8s: 晨昏线与城市灯光纵深 -> 10s: 宏大拉远收尾
  const radialDist = evaluateScalarTrack(
    [
      { time: 0, value: 4.9 },
      { time: 2.6, value: 2.85, easing: 'easeInOutCubic' },
      { time: 5.2, value: 2.45, easing: 'easeInOutSine' },
      { time: 7.8, value: 3.55, easing: 'easeInOutCubic' },
      { time: 10.0, value: 6.2, easing: 'easeInOutCubic' },
    ],
    timeSeconds,
  );
  const tangentOffset = evaluateScalarTrack(
    [
      { time: 0, value: 3.6 },
      { time: 3.0, value: 1.55, easing: 'easeInOutCubic' },
      { time: 5.8, value: -1.65, easing: 'easeInOutCubic' },
      { time: 8.2, value: -3.2, easing: 'easeInOutSine' },
      { time: 10.0, value: -4.2, easing: 'easeInOutCubic' },
    ],
    timeSeconds,
  );
  const upOffset = evaluateScalarTrack(
    [
      { time: 0, value: 1.8 },
      { time: 3.2, value: 0.72, easing: 'easeInOutCubic' },
      { time: 6.0, value: 0.95, easing: 'easeInOutSine' },
      { time: 10.0, value: 2.35, easing: 'easeInOutCubic' },
    ],
    timeSeconds,
  );
  // 目标焦点在空间站与地球弧线之间平滑过渡
  const earthWeight = evaluateScalarTrack(
    [
      { time: 0, value: 0.42 },
      { time: 2.8, value: 0.14, easing: 'easeInOutCubic' },
      { time: 5.6, value: 0.22, easing: 'easeInOutSine' },
      { time: 10.0, value: 0.48, easing: 'easeInOutCubic' },
    ],
    timeSeconds,
  );
  const fov = evaluateScalarTrack(
    [
      { time: 0, value: 44 },
      { time: 3.5, value: 36, easing: 'easeInOutCubic' },
      { time: 7.0, value: 40, easing: 'easeInOutSine' },
      { time: 10.0, value: 46, easing: 'easeInOutCubic' },
    ],
    timeSeconds,
  );

  const camPos = sPos
    .clone()
    .addScaledVector(radial, radialDist)
    .addScaledVector(tangent, tangentOffset)
    .addScaledVector(orbitUp, upOffset);

  const target = lerpVec3(station.position, EARTH_CENTER, earthWeight);

  return {
    position: [camPos.x, camPos.y, camPos.z],
    target,
    fov,
  };
}

function CinematicCameraRig({
  timeSeconds,
  enabled,
}: {
  timeSeconds: number;
  enabled: boolean;
}) {
  const { camera } = useThree();

  const applyCamera = () => {
    if (!enabled) return;
    const pose = computeCinematicCamera(timeSeconds);
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - pose.fov) > 0.01) {
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
    }
  };

  // 立即在渲染周期同步（确保 Remotion 单帧截图第一帧即到位，无延迟）
  useEffect(() => {
    applyCamera();
  });

  useFrame(() => {
    applyCamera();
  });

  return null;
}

function ProceduralEarth({
  timeSeconds,
  sunDirection,
  showClouds,
}: {
  timeSeconds: number;
  sunDirection: Vec3Tuple;
  showClouds: boolean;
}) {
  const sunVec = useMemo(() => new THREE.Vector3(...sunDirection).normalize(), [sunDirection]);

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertexShader,
        fragmentShader: earthFragmentShader,
        uniforms: {
          uSunDirection: { value: sunVec.clone() },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: cloudVertexShader,
        fragmentShader: cloudFragmentShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uSunDirection: { value: sunVec.clone() },
          uTime: { value: 0 },
        },
      }),
    [],
  );

  const atmosphereMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertexShader,
        fragmentShader: atmosphereFragmentShader,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uSunDirection: { value: sunVec.clone() },
          uGlowColor: { value: new THREE.Color('#388bff') },
        },
      }),
    [],
  );

  useEffect(() => {
    earthMat.uniforms.uSunDirection.value.copy(sunVec);
    earthMat.uniforms.uTime.value = timeSeconds;
    cloudMat.uniforms.uSunDirection.value.copy(sunVec);
    cloudMat.uniforms.uTime.value = timeSeconds;
    atmosphereMat.uniforms.uSunDirection.value.copy(sunVec);
  }, [sunVec, timeSeconds, earthMat, cloudMat, atmosphereMat]);

  useEffect(() => {
    return () => {
      earthMat.dispose();
      cloudMat.dispose();
      atmosphereMat.dispose();
    };
  }, [earthMat, cloudMat, atmosphereMat]);

  const earthSpin = 0.85 + timeSeconds * 0.085;
  const cloudSpin = 0.85 + timeSeconds * 0.115;

  return (
    <group position={EARTH_CENTER} rotation={[0.12, 0, (23.4 * Math.PI) / 180]}>
      {/* 地球主体 */}
      <mesh rotation={[0, earthSpin, 0]} receiveShadow>
        <sphereGeometry args={[EARTH_RADIUS, 96, 96]} />
        <primitive object={earthMat} attach="material" />
      </mesh>

      {/* 动态独立云层 */}
      {showClouds ? (
        <mesh rotation={[0, cloudSpin, 0]}>
          <sphereGeometry args={[EARTH_RADIUS * 1.015, 72, 72]} />
          <primitive object={cloudMat} attach="material" />
        </mesh>
      ) : null}

      {/* 大气瑞利散射外光晕 */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS * 1.068, 72, 72]} />
        <primitive object={atmosphereMat} attach="material" />
      </mesh>
    </group>
  );
}

function DeepSpaceNebulaSky({
  timeSeconds,
  sunDirection,
}: {
  timeSeconds: number;
  sunDirection: Vec3Tuple;
}) {
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: nebulaSkyVertexShader,
        fragmentShader: nebulaSkyFragmentShader,
        uniforms: {
          uTime: { value: 0 },
          uSunDirection: { value: new THREE.Vector3(...sunDirection).normalize() },
        },
      }),
    [],
  );

  useEffect(() => {
    skyMat.uniforms.uTime.value = timeSeconds;
    skyMat.uniforms.uSunDirection.value.set(...sunDirection).normalize();
  }, [timeSeconds, sunDirection, skyMat]);

  useEffect(() => {
    return () => skyMat.dispose();
  }, [skyMat]);

  return (
    <mesh>
      <sphereGeometry args={[280, 48, 32]} />
      <primitive object={skyMat} attach="material" />
    </mesh>
  );
}

function OrbitTrajectoryLine() {
  const lineObj = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 160;
    for (let i = 0; i <= segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * ORBIT_RADIUS;
      const y = EARTH_CENTER[1] + Math.sin(a) * Math.sin(ORBIT_INCLINATION) * ORBIT_RADIUS;
      const z = Math.sin(a) * ORBIT_RADIUS * Math.cos(ORBIT_INCLINATION);
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: '#4ea8ff',
      transparent: true,
      opacity: 0.34,
    });
    return new THREE.Line(geo, mat);
  }, []);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineObj]);

  return <primitive object={lineObj} />;
}

function DistantMoon({ timeSeconds }: { timeSeconds: number }) {
  const moonAngle = 2.45 + timeSeconds * 0.015;
  const pos: Vec3Tuple = [Math.cos(moonAngle) * 26, 5.2, Math.sin(moonAngle) * 26];
  return (
    <mesh position={pos}>
      <sphereGeometry args={[0.92, 36, 36]} />
      <meshStandardMaterial color="#b4bcc8" roughness={0.92} metalness={0.04} />
    </mesh>
  );
}

function FallbackStationPlaceholder() {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.16, 0.16, 1.2, 16]} />
        <meshStandardMaterial color="#b8c6d8" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.42, 0.06, 12, 32]} />
        <meshStandardMaterial color="#d2dbe6" metalness={0.85} roughness={0.25} />
      </mesh>
    </group>
  );
}

export interface PlanetLabSceneProps {
  timeSeconds: number;
  cinematicCamera?: boolean;
  sunAngleDeg?: number;
  showClouds?: boolean;
  showOrbitRing?: boolean;
  enablePostProcessing?: boolean;
  modelUrl?: string;
  stationScale?: number;
  onStationLoaded?: (info: { animations: string[]; meshes: number }) => void;
}

/**
 * 「星球实验室」核心三维场景（Three.js 实时交互网页 & Remotion 离线视频共享同一确定性场景）
 */
export function PlanetLabScene({
  timeSeconds,
  cinematicCamera = true,
  sunAngleDeg = 28,
  showClouds = true,
  showOrbitRing = true,
  enablePostProcessing = false,
  modelUrl = '/models/orbital_station.glb',
  stationScale = 0.165,
  onStationLoaded,
}: PlanetLabSceneProps) {
  const sunRad = (sunAngleDeg * Math.PI) / 180;
  const sunDirection: Vec3Tuple = [
    Math.cos(sunRad) * 28,
    7.5,
    Math.sin(sunRad) * 28,
  ];

  const stationPose = computeStationOrbitPose(timeSeconds);
  const beaconPulse = 0.65 + 0.35 * Math.sin(timeSeconds * Math.PI * 2.0);
  const stationGroupRef = useRef<THREE.Group>(null);

  return (
    <>
      <LightingSystem preset="space" intensity={1.15} sunDirection={sunDirection} castShadow />

      {/* 太阳方向模拟地球反照率补充点光（照亮空间站暗部） */}
      <pointLight
        position={[EARTH_CENTER[0], EARTH_CENTER[1], EARTH_CENTER[2]]}
        intensity={18}
        distance={20}
        decay={1.8}
        color="#4590ff"
      />

      <DeepSpaceNebulaSky timeSeconds={timeSeconds} sunDirection={sunDirection} />
      <ParticleSystem
        count={3600}
        minRadius={70}
        maxRadius={230}
        seed={2026}
        pointSize={1.35}
        opacity={0.94}
        rotationY={timeSeconds * 0.008}
      />

      <ProceduralEarth
        timeSeconds={timeSeconds}
        sunDirection={sunDirection}
        showClouds={showClouds}
      />

      <DistantMoon timeSeconds={timeSeconds} />

      {showOrbitRing ? <OrbitTrajectoryLine /> : null}

      {/* Blender 程序化构建并导出的 GLB 轨道空间站 */}
      <group
        ref={stationGroupRef}
        position={stationPose.position}
        rotation={stationPose.rotation}
      >
        <Suspense fallback={<FallbackStationPlaceholder />}>
          <ModelLoader
            url={modelUrl}
            scale={stationScale}
            playAnimation={false}
            onLoaded={onStationLoaded}
          />
        </Suspense>
        {/* 对接港动态青蓝信标补光 */}
        <pointLight
          position={[0, 0, 0.85]}
          color="#38d4ff"
          intensity={1.6 * beaconPulse}
          distance={3.2}
        />
      </group>

      {cinematicCamera ? (
        <CinematicCameraRig timeSeconds={timeSeconds} enabled />
      ) : (
        <CameraController
          cinematic={false}
          target={stationPose.position}
          minDistance={1.2}
          maxDistance={32}
        />
      )}

      {enablePostProcessing ? (
        <PostProcessing bloomIntensity={0.45} bloomThreshold={0.82} vignetteDarkness={0.32} />
      ) : null}
    </>
  );
}
