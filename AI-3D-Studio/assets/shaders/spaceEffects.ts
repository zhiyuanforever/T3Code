// AI-3D-Studio GLSL 着色器：宇宙星云天空盒 & 黑洞引力透镜参考着色器
export const nebulaSkyVertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const nebulaSkyFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDirection;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.11, 0.23, 0.37));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.05 + vec3(3.1, 1.7, 5.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);

    // 银河系盘面带状分布
    float galacticPlane = exp(-abs(d.y * 0.85 + d.x * 0.32 - d.z * 0.25) * 4.2);
    float n1 = fbm(d * 3.2 + vec3(0.0, uTime * 0.002, 0.0));
    float n2 = fbm(d * 7.5 + vec3(n1 * 1.4));

    vec3 deepVoid = vec3(0.008, 0.012, 0.024);
    vec3 blueNebula = vec3(0.035, 0.075, 0.165) * galacticPlane * n1;
    vec3 warmDust = vec3(0.11, 0.06, 0.09) * galacticPlane * smoothstep(0.45, 0.82, n2) * 0.55;

    // 太阳方向日冕柔光
    float sunAlign = max(dot(d, normalize(uSunDirection)), 0.0);
    vec3 sunHalo = vec3(1.0, 0.90, 0.72) * pow(sunAlign, 48.0) * 0.75 +
                   vec3(0.45, 0.65, 1.0) * pow(sunAlign, 8.0) * 0.14;

    gl_FragColor = vec4(deepVoid + blueNebula + warmDust + sunHalo, 1.0);
  }
`;

export const blackHoleAccretionFragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 uv = (vUv - 0.5) * 2.0;
    float r = length(uv);
    float angle = atan(uv.y, uv.x);

    // 事件视界与光子环
    float horizon = smoothstep(0.24, 0.27, r);
    float photonRing = exp(-pow((r - 0.285) * 38.0, 2.0)) * 2.2;
    float spiral = sin(angle * 4.0 - r * 14.0 + uTime * 2.2) * 0.5 + 0.5;
    float disk = smoothstep(0.95, 0.30, r) * smoothstep(0.25, 0.34, r) * (0.55 + 0.45 * spiral);

    vec3 color = vec3(1.0, 0.62, 0.22) * disk + vec3(1.0, 0.92, 0.78) * photonRing;
    color *= horizon;
    gl_FragColor = vec4(color, clamp(disk + photonRing, 0.0, 1.0));
  }
`;
