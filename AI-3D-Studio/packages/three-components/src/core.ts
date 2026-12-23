import * as THREE from 'three';

/**
 * 统一资源释放管理器，避免长时间创作和场景切换造成显存泄漏
 */
export class ResourceManager {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();

  trackGeometry<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  trackMaterial<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  trackTexture<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  trackObject(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) this.geometries.add(mesh.geometry);
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          this.materials.add(m);
          for (const val of Object.values(m)) {
            if (val instanceof THREE.Texture) this.textures.add(val);
          }
        }
      }
    });
  }

  disposeAll(): void {
    for (const geo of this.geometries) geo.dispose();
    for (const tex of this.textures) tex.dispose();
    for (const mat of this.materials) mat.dispose();
    this.geometries.clear();
    this.textures.clear();
    this.materials.clear();
  }

  getStats() {
    return {
      geometries: this.geometries.size,
      materials: this.materials.size,
      textures: this.textures.size,
    };
  }
}

/**
 * 离线可用的程序化 PMREM 环境光照贴图生成器（完全不依赖外部 HDRI CDN）
 */
export function createProceduralSpaceEnvironment(
  renderer: THREE.WebGLRenderer,
  options: {
    zenithColor?: string;
    horizonColor?: string;
    groundColor?: string;
    sunColor?: string;
    intensity?: number;
  } = {},
): THREE.Texture {
  const {
    zenithColor = '#0b1830',
    horizonColor = '#1d3966',
    groundColor = '#050a14',
    sunColor = '#fff2d8',
    intensity = 1.6,
  } = options;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // 渐变穹顶
  const domeGeo = new THREE.SphereGeometry(20, 32, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(zenithColor) },
      uMid: { value: new THREE.Color(horizonColor) },
      uBot: { value: new THREE.Color(groundColor) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 col = h >= 0.0 ? mix(uMid, uTop, pow(h, 0.7)) : mix(uMid, uBot, pow(-h, 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // 主反射高光软箱（模拟太阳与地球蓝色反照率）
  const sunPanelGeo = new THREE.SphereGeometry(2.4, 16, 16);
  const sunPanelMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(sunColor).multiplyScalar(intensity * 3.0),
  });
  const sunPanel = new THREE.Mesh(sunPanelGeo, sunPanelMat);
  sunPanel.position.set(12, 6, 8);
  envScene.add(sunPanel);

  const earthBounceGeo = new THREE.SphereGeometry(4.2, 16, 16);
  const earthBounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#2d72d9').multiplyScalar(intensity * 1.15),
  });
  const earthBounce = new THREE.Mesh(earthBounceGeo, earthBounceMat);
  earthBounce.position.set(-10, -5, -6);
  envScene.add(earthBounce);

  const rt = pmrem.fromScene(envScene, 0.03);
  domeGeo.dispose();
  domeMat.dispose();
  sunPanelGeo.dispose();
  sunPanelMat.dispose();
  earthBounceGeo.dispose();
  earthBounceMat.dispose();
  pmrem.dispose();

  return rt.texture;
}

/**
 * 常用 PBR 物理材质工厂（MaterialManager）
 */
export const MaterialManager = {
  createBrushedMetal(color = '#b8c2cc', roughness = 0.28, metalness = 0.88) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
    });
  },
  createSolarPanel() {
    return new THREE.MeshPhysicalMaterial({
      color: '#0c2056',
      metalness: 0.65,
      roughness: 0.16,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    });
  },
  createEmissive(color = '#ffd28a', intensity = 2.6) {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.2,
      metalness: 0.1,
      toneMapped: false,
    });
  },
};

/**
 * 统一动画控制器（管理 Three.js AnimationMixer 并兼容确定性时间推进）
 */
export class AnimationController {
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Map<string, THREE.AnimationAction> = new Map();

  bind(root: THREE.Object3D, clips: THREE.AnimationClip[]): string[] {
    this.dispose();
    if (!clips || clips.length === 0) return [];
    this.mixer = new THREE.AnimationMixer(root);
    const names: string[] = [];
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip);
      this.actions.set(clip.name, action);
      names.push(clip.name);
    }
    return names;
  }

  play(name?: string): void {
    if (this.actions.size === 0) return;
    if (name && this.actions.has(name)) {
      this.actions.get(name)?.reset().play();
      return;
    }
    const first = this.actions.values().next().value;
    first?.reset().play();
  }

  setTime(seconds: number): void {
    this.mixer?.setTime(seconds);
  }

  update(deltaSeconds: number): void {
    this.mixer?.update(deltaSeconds);
  }

  dispose(): void {
    this.mixer?.stopAllAction();
    this.actions.clear();
    this.mixer = null;
  }
}
