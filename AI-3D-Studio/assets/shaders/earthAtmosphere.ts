// AI-3D-Studio GLSL 着色器：程序化高清三维地球（海洋高光 / 大陆地貌 / 极地冰盖 / 昼夜交界线 / 夜间城市灯光 / 大气边缘散射）
export const earthVertexShader = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocalPos = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const earthFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;
  varying vec2 vUv;

  // 3D 确定性 Simplex / Value 噪声
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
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
    float val = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 6; i++) {
      val += amp * noise3(p);
      p = p * 2.06 + vec3(13.7, 7.3, 5.1);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 P = normalize(vLocalPos);

    // 大陆与地形高度（多频域翘曲生成逼真海岸线与山脉）
    vec3 warp = vec3(
      fbm(P * 2.1 + vec3(1.2, 0.4, 3.1)),
      fbm(P * 2.1 + vec3(4.5, 2.8, 1.7)),
      fbm(P * 2.1 + vec3(2.9, 5.3, 0.9))
    );
    float elevation = fbm(P * 2.55 + warp * 0.72);
    float detail = fbm(P * 11.5);
    float landMask = smoothstep(0.505, 0.535, elevation);
    float lat = abs(P.y);

    // 海洋色彩（深海到浅海大陆架过渡）
    float shelf = smoothstep(0.43, 0.515, elevation);
    vec3 deepOcean = vec3(0.015, 0.065, 0.175);
    vec3 shallowOcean = vec3(0.035, 0.185, 0.345);
    vec3 oceanColor = mix(deepOcean, shallowOcean, shelf);

    // 陆地生态带（热带雨林 / 温带森林 / 副热带荒漠 / 高原山脉）
    float moisture = fbm(P * 3.8 + vec3(9.1, 2.4, 6.2));
    float desertMask = smoothstep(0.10, 0.36, 1.0 - abs(lat - 0.34) * 2.6) * smoothstep(0.42, 0.65, 1.0 - moisture);
    vec3 forestColor = mix(vec3(0.07, 0.21, 0.09), vec3(0.15, 0.28, 0.11), detail);
    vec3 desertColor = mix(vec3(0.48, 0.40, 0.27), vec3(0.62, 0.52, 0.35), detail);
    vec3 mountainColor = vec3(0.32, 0.30, 0.28);
    float mountainMask = smoothstep(0.63, 0.76, elevation + detail * 0.12);

    vec3 landColor = mix(forestColor, desertColor, desertMask);
    landColor = mix(landColor, mountainColor, mountainMask * 0.85);

    // 极地冰盖
    float polarIce = smoothstep(0.76, 0.88, lat + (detail - 0.5) * 0.08);
    vec3 albedo = mix(oceanColor, landColor, landMask);
    albedo = mix(albedo, vec3(0.86, 0.91, 0.96), polarIce);

    // 昼夜交界线光照（Terminator）
    float NdotL = dot(N, L);
    float dayFactor = smoothstep(-0.12, 0.18, NdotL);
    float diffuse = max(NdotL, 0.0);

    // 海洋镜面高光（仅海洋与低冰盖区域）
    vec3 H = normalize(L + V);
    float specPower = mix(64.0, 12.0, landMask);
    float oceanSpec = pow(max(dot(N, H), 0.0), specPower) * (1.0 - landMask) * (1.0 - polarIce) * dayFactor * 0.75;

    // 晨昏线暖橙大气瑞利散射带
    float twilight = exp(-pow((NdotL + 0.01) * 7.5, 2.0));
    vec3 twilightTint = vec3(0.95, 0.38, 0.14) * twilight * 0.38;

    // 夜间城市灯光（聚集于低海拔海岸与中低纬度陆地）
    float nightMask = smoothstep(0.08, -0.22, NdotL);
    float urbanCluster = fbm(P * 14.0 + vec3(3.3, 8.1, 1.9));
    float fineLights = noise3(P * 58.0) * noise3(P * 32.0 + vec3(2.1));
    float coastalWeight = smoothstep(0.50, 0.58, elevation) * (1.0 - smoothstep(0.62, 0.74, elevation));
    float latitudeBelt = 1.0 - smoothstep(0.55, 0.76, lat);
    float cityDensity = smoothstep(0.46, 0.70, urbanCluster) * smoothstep(0.18, 0.42, fineLights) * landMask * (0.45 + 0.55 * coastalWeight) * latitudeBelt;
    vec3 cityLights = vec3(1.0, 0.76, 0.42) * cityDensity * nightMask * 2.2;

    // 微弱地球夜间环境蓝辉（来自宇宙星光，避免死黑）
    vec3 nightAmbient = albedo * vec3(0.035, 0.055, 0.11);

    // 菲涅耳蓝光边缘大气散射
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    vec3 rimGlow = vec3(0.24, 0.58, 1.0) * fresnel * (0.15 + 0.85 * dayFactor) * 0.92;

    vec3 sunLightColor = vec3(1.04, 0.99, 0.94);
    vec3 finalColor =
      albedo * sunLightColor * (diffuse * 1.18) +
      vec3(0.95, 0.97, 1.0) * oceanSpec +
      twilightTint +
      nightAmbient +
      cityLights +
      rimGlow;

    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const cloudVertexShader = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = normalize(position);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const cloudFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;
  varying vec3 vLocalPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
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
    float val = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      val += amp * noise3(p);
      p = p * 2.12 + vec3(4.1, 1.9, 8.2);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDirection);
    vec3 P = normalize(vLocalPos);

    // 气旋拉伸云带
    vec3 swirlP = vec3(P.x * 1.15, P.y * 1.65, P.z * 1.15);
    float w = fbm(swirlP * 2.4 + vec3(uTime * 0.012, 0.0, -uTime * 0.008));
    float cloudNoise = fbm(swirlP * 4.2 + vec3(w * 0.85));
    float alpha = smoothstep(0.49, 0.74, cloudNoise) * 0.78;
    if (alpha < 0.01) discard;

    float NdotL = dot(N, L);
    float dayLit = smoothstep(-0.16, 0.25, NdotL);
    float twilight = exp(-pow((NdotL + 0.02) * 8.0, 2.0));

    vec3 litColor = vec3(0.95, 0.97, 1.0) * (0.06 + 0.94 * dayLit);
    litColor += vec3(0.85, 0.42, 0.22) * twilight * 0.28;

    gl_FragColor = vec4(litColor, alpha);
  }
`;

export const atmosphereVertexShader = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPositionWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const atmosphereFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uGlowColor;

  varying vec3 vNormalWorld;
  varying vec3 vPositionWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vPositionWorld);
    vec3 L = normalize(uSunDirection);

    // BackSide 壳层菲涅耳散射光环：从地表边缘向深空柔和衰减，消除硬边界
    float viewDot = clamp(dot(-N, V), 0.0, 1.0);
    float innerHalo = pow(viewDot, 2.6);
    float outerFade = smoothstep(0.02, 0.42, viewDot);
    float intensity = innerHalo * outerFade * 2.2;
    float sunFactor = smoothstep(-0.32, 0.52, dot(N, L));

    vec3 twilightGlow = mix(uGlowColor, vec3(0.45, 0.78, 1.0), 0.42);
    float alpha = clamp(intensity * (0.12 + 0.88 * sunFactor) * 0.95, 0.0, 1.0);

    gl_FragColor = vec4(twilightGlow * (1.1 + 0.4 * sunFactor), alpha);
  }
`;
