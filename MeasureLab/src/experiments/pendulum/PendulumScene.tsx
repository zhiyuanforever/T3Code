/** 倒立摆三维实验台（Three.js）：导轨、同步带、小车、摆杆、刻度尺、力箭头 */
import { useEffect, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Palette } from '@/theme';

export interface SceneView {
  x: number;
  th: number;
  /** 作用于小车的总水平力 N */
  F: number;
  /** 风力 N */
  wind: number;
  /** 顶端冲击力 N */
  tip: number;
  xRef: number;
  showRef: boolean;
  /** 摆杆全长 m */
  L: number;
}

const TRACK_HALF = 1.0; // 与物理模型的限位一致（小车中心 ±1.0 m）
const CART_HALF = 0.09;
const RAIL_Y = 0.245;
const WHEEL_R = 0.018;
const PIVOT_Y = 0.375;
const POLE_Z = 0.05;

function themeColors(p: Palette) {
  const dark = p.mode === 'dark';
  return {
    bg: dark ? '#0a1119' : '#e6ecf2',
    ground: dark ? '#0d151f' : '#d9e1ea',
    gridMajor: dark ? '#2a3a4d' : '#a9b7c7',
    gridMinor: dark ? '#162231' : '#c5d0dc',
  };
}

function makeRulerTexture(): THREE.CanvasTexture {
  const W = 4096;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f4e7b2');
  grad.addColorStop(1, '#e2cf86');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const span = 2.2; // m，-1.1 ~ 1.1
  const px = (xm: number) => ((xm + span / 2) / span) * W;
  g.strokeStyle = '#1b1b1b';
  g.fillStyle = '#1b1b1b';
  g.textAlign = 'center';
  g.font = 'bold 30px Consolas, monospace';
  for (let i = -110; i <= 110; i++) {
    const xm = i / 100;
    const X = px(xm);
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    g.lineWidth = major ? 4 : 2;
    g.beginPath();
    g.moveTo(X, 0);
    g.lineTo(X, major ? 56 : mid ? 40 : 24);
    g.stroke();
    if (major) g.fillText(xm.toFixed(1), X, 100);
  }
  // 限位标记
  g.fillStyle = '#c62828';
  for (const s of [-1, 1]) g.fillRect(px(s * TRACK_HALF) - 4, 0, 8, H);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function PendulumScene({ viewRef, palette, height = 440 }: { viewRef: RefObject<SceneView>; palette: Palette; height?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const themeRef = useRef<((p: Palette) => void) | null>(null);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  useEffect(() => {
    const host = hostRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      host.innerHTML = '<div style="display:grid;place-items:center;height:100%;color:var(--text-dim);font-size:13px;padding:24px;text-align:center">当前环境未启用 WebGL，无法渲染三维场景；右侧实时数值仿真与图表仍可正常使用。</div>';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 50);
    camera.position.set(0.55, 0.95, 2.45);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.42, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.6;
    controls.maxDistance = 6;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    /* ------------------------------ 灯光 ------------------------------ */
    const hemi = new THREE.HemisphereLight(0xdfe9f5, 0x2a2f36, 0.55);
    scene.add(hemi);
    const amb = new THREE.AmbientLight(0xffffff, 0.15);
    scene.add(amb);
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(1.6, 3.2, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -1.8;
    sun.shadow.camera.right = 1.8;
    sun.shadow.camera.top = 1.8;
    sun.shadow.camera.bottom = -1.8;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 8;
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0004;
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9ad7ff, 0.35);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    /* ------------------------------ 材质 ------------------------------ */
    const mat = {
      ground: new THREE.MeshStandardMaterial({ color: '#0d151f', roughness: 0.95, metalness: 0 }),
      alu: new THREE.MeshStandardMaterial({ color: '#b9c3cd', roughness: 0.32, metalness: 0.85 }),
      aluDark: new THREE.MeshStandardMaterial({ color: '#6b7682', roughness: 0.45, metalness: 0.8 }),
      steel: new THREE.MeshStandardMaterial({ color: '#dfe5ea', roughness: 0.18, metalness: 1 }),
      rubber: new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.85, metalness: 0 }),
      bumper: new THREE.MeshStandardMaterial({ color: '#e0a526', roughness: 0.55, metalness: 0.1 }),
      bumperPad: new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.7, metalness: 0 }),
      cart: new THREE.MeshStandardMaterial({ color: '#2a5f8f', roughness: 0.35, metalness: 0.55 }),
      cartTop: new THREE.MeshStandardMaterial({ color: '#c8d1da', roughness: 0.3, metalness: 0.85 }),
      stripe: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4, metalness: 0.2, emissive: '#3a2200' }),
      motor: new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.5, metalness: 0.6 }),
      pole: new THREE.MeshStandardMaterial({ color: '#34d399', roughness: 0.28, metalness: 0.35 }),
      pointer: new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.4, metalness: 0.1 }),
      target: new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.85, emissive: '#0b3d1c' }),
    };
    const rulerTex = makeRulerTexture();
    rulerTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const rulerMat = new THREE.MeshStandardMaterial({ map: rulerTex, roughness: 0.4, metalness: 0.25 });

    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene, shadow = true) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    /* ------------------------------ 地面 ------------------------------ */
    const ground = add(new THREE.PlaneGeometry(14, 14), mat.ground, 0, 0, 0, scene, false);
    ground.rotation.x = -Math.PI / 2;
    let grid = new THREE.GridHelper(8, 40, '#2a3a4d', '#162231');
    grid.position.y = 0.001;
    scene.add(grid);

    /* ------------------------------ 机架 ------------------------------ */
    const beamLen = 2 * TRACK_HALF + 0.46;
    add(new THREE.BoxGeometry(beamLen, 0.06, 0.22), mat.alu, 0, 0.19, 0);
    // 型材槽线
    for (const z of [-0.06, 0.06]) add(new THREE.BoxGeometry(beamLen, 0.006, 0.012), mat.aluDark, 0, 0.221, z, scene, false);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.07, 0.16, 0.2), mat.aluDark, s * (beamLen / 2 - 0.08), 0.08, 0);
      add(new THREE.BoxGeometry(0.16, 0.012, 0.32), mat.alu, s * (beamLen / 2 - 0.08), 0.006, 0);
    }
    // 导轨（两根镀铬光轴）+ 支座
    const railGeo = new THREE.CylinderGeometry(0.011, 0.011, beamLen - 0.04, 24);
    for (const z of [-0.06, 0.06]) {
      const r = add(railGeo, mat.steel, 0, RAIL_Y, z);
      r.rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.03, 0.03), mat.aluDark, s * (beamLen / 2 - 0.035), RAIL_Y - 0.008, z);
    }
    // 同步带 + 带轮 + 电机
    const pulleyX = TRACK_HALF + 0.17;
    add(new THREE.BoxGeometry(2 * pulleyX, 0.004, 0.018), mat.rubber, 0, 0.262, 0, scene, false);
    add(new THREE.BoxGeometry(2 * pulleyX, 0.004, 0.018), mat.rubber, 0, 0.232, 0, scene, false);
    for (const s of [-1, 1]) {
      const pul = add(new THREE.CylinderGeometry(0.016, 0.016, 0.026, 28), mat.steel, s * pulleyX, 0.247, 0);
      pul.rotation.x = Math.PI / 2;
    }
    const motor = add(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 32), mat.motor, pulleyX, 0.247, -0.075);
    motor.rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.075, 0.075, 0.012), mat.aluDark, pulleyX, 0.247, -0.026);
    // 限位缓冲块
    for (const s of [-1, 1]) {
      const bx = s * (TRACK_HALF + CART_HALF + 0.018);
      add(new THREE.BoxGeometry(0.036, 0.07, 0.18), mat.bumper, bx, 0.255, 0);
      add(new THREE.BoxGeometry(0.01, 0.05, 0.15), mat.bumperPad, bx - s * 0.023, 0.255, 0);
    }
    // 刻度尺（贴于型材前侧）
    const ruler = add(new THREE.PlaneGeometry(2.2, 0.05), rulerMat, 0, 0.19, 0.1105, scene, false);
    ruler.receiveShadow = true;

    /* ------------------------------ 小车 ------------------------------ */
    const cart = new THREE.Group();
    scene.add(cart);
    add(new THREE.BoxGeometry(2 * CART_HALF, 0.048, 0.17), mat.cart, 0, 0.31, 0, cart);
    add(new THREE.BoxGeometry(2 * CART_HALF + 0.004, 0.008, 0.174), mat.stripe, 0, 0.292, 0, cart, false);
    add(new THREE.BoxGeometry(2 * CART_HALF - 0.01, 0.008, 0.16), mat.cartTop, 0, 0.338, 0, cart);
    // 直线轴承座
    for (const z of [-0.06, 0.06]) add(new THREE.BoxGeometry(2 * CART_HALF - 0.02, 0.024, 0.04), mat.aluDark, 0, 0.276, z, cart);
    // 车轮（沿导轨滚动）
    const wheels: THREE.Mesh[] = [];
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.012, 24);
    for (const wx of [-0.06, 0.06])
      for (const wz of [-0.085, 0.085]) {
        const w = add(wheelGeo, mat.rubber, wx, RAIL_Y + 0.018, wz, cart);
        w.rotation.x = Math.PI / 2;
        // 轮毂辐条标记，便于观察转动
        const spoke = add(new THREE.BoxGeometry(0.028, 0.004, 0.013), mat.steel, 0, 0, 0, w, false);
        spoke.rotation.y = 0;
        wheels.push(w);
      }
    // 指针（读刻度尺）
    add(new THREE.BoxGeometry(0.004, 0.05, 0.004), mat.pointer, 0, 0.255, 0.116, cart, false);
    const tipCone = add(new THREE.ConeGeometry(0.008, 0.016, 12), mat.pointer, 0, 0.222, 0.116, cart, false);
    tipCone.rotation.x = Math.PI;
    // 轴承座 + 转轴 + 编码器
    add(new THREE.BoxGeometry(0.05, 0.05, 0.06), mat.aluDark, 0, PIVOT_Y - 0.012, -0.005, cart);
    const shaft = add(new THREE.CylinderGeometry(0.007, 0.007, 0.09, 16), mat.steel, 0, PIVOT_Y, 0.02, cart);
    shaft.rotation.x = Math.PI / 2;
    const encoder = add(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 28), mat.motor, 0, PIVOT_Y, -0.045, cart);
    encoder.rotation.x = Math.PI / 2;

    /* ------------------------------ 摆杆 ------------------------------ */
    const poleGroup = new THREE.Group();
    poleGroup.position.set(0, PIVOT_Y, POLE_Z);
    cart.add(poleGroup);
    const hub = add(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 24), mat.aluDark, 0, 0, 0, poleGroup);
    hub.rotation.x = Math.PI / 2;
    const poleMesh = add(new THREE.CylinderGeometry(0.0075, 0.0075, 1, 20), mat.pole, 0, 0.5, 0, poleGroup);
    const cap = add(new THREE.SphereGeometry(0.012, 20, 14), mat.aluDark, 0, 1, 0, poleGroup);

    /* --------------------------- 箭头与目标 --------------------------- */
    const forceArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.2, 0xf59e0b, 0.05, 0.035);
    scene.add(forceArrow);
    const tipArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.2, 0xef4444, 0.05, 0.035);
    scene.add(tipArrow);
    const windArrows: THREE.ArrowHelper[] = [];
    for (let i = 0; i < 3; i++) {
      const a = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.2, 0x38bdf8, 0.04, 0.025);
      scene.add(a);
      windArrows.push(a);
    }
    const target = new THREE.Group();
    scene.add(target);
    const tgtCone = add(new THREE.ConeGeometry(0.018, 0.04, 16), mat.target, 0, 0.245, 0.13, target, false);
    tgtCone.rotation.x = Math.PI;
    add(new THREE.BoxGeometry(0.003, 0.003, 0.24), mat.target, 0, 0.2235, 0, target, false);

    /* ------------------------------ 主题 ------------------------------ */
    const applyTheme = (p: Palette) => {
      const c = themeColors(p);
      scene.background = new THREE.Color(c.bg);
      scene.fog = new THREE.Fog(c.bg, 4.5, 11);
      mat.ground.color.set(c.ground);
      scene.remove(grid);
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      grid = new THREE.GridHelper(8, 40, c.gridMajor, c.gridMinor);
      grid.position.y = 0.001;
      scene.add(grid);
      hemi.intensity = p.mode === 'dark' ? 0.5 : 0.75;
    };
    applyTheme(paletteRef.current);
    themeRef.current = applyTheme;

    /* ------------------------------ 尺寸 ------------------------------ */
    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    /* ------------------------------ 渲染 ------------------------------ */
    const cOk = new THREE.Color();
    const cWarn = new THREE.Color();
    const cDanger = new THREE.Color();
    const tmp = new THREE.Vector3();
    let raf = 0;
    const loop = () => {
      const v = viewRef.current;
      if (v) {
        const pal = paletteRef.current;
        cart.position.x = v.x;
        for (const w of wheels) w.rotation.y = -v.x / WHEEL_R;
        poleGroup.rotation.z = -v.th;
        poleMesh.scale.y = v.L;
        poleMesh.position.y = v.L / 2;
        cap.position.y = v.L;
        // 摆杆颜色：偏离竖直越大越危险
        const dev = Math.abs(Math.atan2(Math.sin(v.th), Math.cos(v.th))) * (180 / Math.PI);
        cOk.set(pal.ok);
        cWarn.set(pal.warn);
        cDanger.set(pal.danger);
        if (dev < 12) mat.pole.color.lerpColors(cOk, cWarn, dev / 12);
        else mat.pole.color.lerpColors(cWarn, cDanger, Math.min(1, (dev - 12) / 23));
        mat.pole.emissive.copy(mat.pole.color).multiplyScalar(0.12);
        // 小车推力箭头
        const fa = Math.abs(v.F);
        if (fa > 0.05) {
          const len = Math.min(0.6, 0.05 + fa * 0.018);
          const dir = Math.sign(v.F);
          forceArrow.visible = true;
          forceArrow.setDirection(tmp.set(dir, 0, 0));
          forceArrow.position.set(v.x - dir * (CART_HALF + 0.01 + len), 0.31, 0);
          forceArrow.setLength(len, Math.min(0.06, len * 0.4), 0.035);
        } else forceArrow.visible = false;
        // 顶端冲击箭头
        const tipX = v.x + v.L * Math.sin(v.th);
        const tipY = PIVOT_Y + v.L * Math.cos(v.th);
        if (Math.abs(v.tip) > 0.01) {
          const dir = Math.sign(v.tip);
          const len = Math.min(0.5, 0.08 + Math.abs(v.tip) * 0.012);
          tipArrow.visible = true;
          tipArrow.setDirection(tmp.set(dir, 0, 0));
          tipArrow.position.set(tipX - dir * (len + 0.02), tipY, POLE_Z);
          tipArrow.setLength(len, Math.min(0.06, len * 0.4), 0.035);
        } else tipArrow.visible = false;
        // 风力箭头（沿摆杆分布）
        const wa = Math.abs(v.wind);
        windArrows.forEach((a, i) => {
          if (wa < 0.01) {
            a.visible = false;
            return;
          }
          const dir = Math.sign(v.wind);
          const len = Math.min(0.4, 0.08 + wa * 0.06);
          const fr = 0.3 + 0.3 * i;
          const px = v.x + fr * v.L * Math.sin(v.th);
          const py = PIVOT_Y + fr * v.L * Math.cos(v.th);
          a.visible = true;
          a.setDirection(tmp.set(dir, 0, 0));
          a.position.set(px - dir * (len + 0.03), py, POLE_Z + 0.02);
          a.setLength(len, 0.035, 0.022);
        });
        target.visible = v.showRef;
        target.position.x = v.xRef;
      }
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      themeRef.current = null;
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mt = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mt)) mt.forEach((x) => x.dispose());
        else mt?.dispose();
      });
      Object.values(mat).forEach((m) => m.dispose());
      rulerMat.dispose();
      rulerTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      room.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mt = m.material as THREE.Material | undefined;
        mt?.dispose?.();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [viewRef]);

  useEffect(() => {
    themeRef.current?.(palette);
  }, [palette]);

  return <div ref={hostRef} className="three-host pdl-scene" style={{ height }} data-testid="pendulum-scene" />;
}
