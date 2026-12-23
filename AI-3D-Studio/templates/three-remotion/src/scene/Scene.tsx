import React from 'react';
import { LightingSystem, ParticleSystem } from '@ai3d/three-components';

export function SharedThreeScene({ timeSeconds }: { timeSeconds: number }) {
  const rotY = timeSeconds * 0.9;
  const bobY = Math.sin(timeSeconds * 1.6) * 0.25;
  return (
    <>
      <LightingSystem preset="dramatic" intensity={1.25} />
      <ParticleSystem count={1200} minRadius={12} maxRadius={45} seed={99} pointSize={0.45} />
      <group position={[0, bobY, 0]} rotation={[0.25, rotY, 0]}>
        <mesh castShadow>
          <octahedronGeometry args={[1.4, 2]} />
          <meshStandardMaterial color="#38bdf8" metalness={0.85} roughness={0.22} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, -rotY * 1.3]}>
          <torusGeometry args={[2.3, 0.07, 16, 72]} />
          <meshStandardMaterial color="#fbbf24" metalness={0.92} roughness={0.18} />
        </mesh>
      </group>
    </>
  );
}
