#!/usr/bin/env python3
"""
Builds the self-contained interactive 3D Minecraft Skin Showcase (index.html)
embedding starry_catgirl_slim.png and starry_catgirl_classic.png as data URLs
so local file:// opening works with zero CORS issues and zero CDN dependencies.
"""

from __future__ import annotations

import base64
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent


def to_data_uri(path: Path) -> str:
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def build_viewer() -> None:
    slim_uri = to_data_uri(OUT_DIR / "starry_catgirl_slim.png")
    classic_uri = to_data_uri(OUT_DIR / "starry_catgirl_classic.png")

    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>星夜猫耳少女 · Minecraft 3D 皮肤预览</title>
<style>
:root {{
  --bg-deep: #131129;
  --bg-panel: rgba(27, 24, 56, 0.82);
  --border: rgba(176, 166, 255, 0.24);
  --text: #f1efff;
  --muted: #b5b0de;
  --accent: #b8a8ff;
  --cyan: #9ee6ff;
  --pink: #f4b6fc;
  --gold: #f5de9e;
}}
* {{ box-sizing: border-box; }}
body {{
  margin: 0;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, -apple-system, sans-serif;
  color: var(--text);
  background:
    radial-gradient(circle at 18% 18%, rgba(138, 152, 246, 0.22), transparent 42%),
    radial-gradient(circle at 82% 22%, rgba(242, 168, 252, 0.18), transparent 44%),
    radial-gradient(circle at 50% 90%, rgba(112, 206, 255, 0.14), transparent 48%),
    linear-gradient(160deg, #121026 0%, #1c183c 55%, #151430 100%);
  padding: 24px 18px 36px;
}}
.wrap {{
  max-width: 1080px;
  margin: 0 auto;
}}
header {{
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}}
.title-block h1 {{
  margin: 0;
  font-size: clamp(22px, 3vw, 30px);
  letter-spacing: 0.02em;
  background: linear-gradient(95deg, #ffffff 0%, #c8c0ff 48%, #f8c6ff 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}}
.title-block p {{
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13.5px;
}}
.badges {{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}}
.badge {{
  font-size: 12px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: rgba(42, 38, 86, 0.7);
  color: #e4e0ff;
}}
.grid {{
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(290px, 0.85fr);
  gap: 18px;
  align-items: start;
}}
@media (max-width: 840px) {{
  .grid {{ grid-template-columns: 1fr; }}
}}
.card {{
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 18px;
  backdrop-filter: blur(12px);
  box-shadow: 0 20px 50px rgba(8, 6, 22, 0.45);
}}
.stage-card {{
  padding: 14px;
}}
.stage-box {{
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid rgba(188, 180, 255, 0.2);
  background:
    radial-gradient(circle at 50% 30%, rgba(164, 152, 255, 0.25), rgba(32, 29, 68, 0.92) 72%),
    linear-gradient(180deg, #24214c 0%, #191738 100%);
  aspect-ratio: 4 / 4.25;
  touch-action: none;
  cursor: grab;
}}
.stage-box:active {{ cursor: grabbing; }}
#glCanvas {{
  width: 100%;
  height: 100%;
  display: block;
}}
.hud-tip {{
  position: absolute;
  left: 12px;
  bottom: 12px;
  font-size: 12px;
  color: rgba(235, 232, 255, 0.82);
  background: rgba(18, 16, 39, 0.65);
  border: 1px solid rgba(188, 180, 255, 0.2);
  padding: 5px 10px;
  border-radius: 999px;
  pointer-events: none;
}}
.cam-bar {{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}}
button {{
  font: inherit;
  border: 1px solid var(--border);
  background: rgba(48, 43, 98, 0.72);
  color: var(--text);
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 13px;
  cursor: pointer;
  transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
}}
button:hover {{
  background: rgba(74, 67, 144, 0.88);
  border-color: rgba(202, 194, 255, 0.55);
}}
button:active {{ transform: translateY(1px); }}
button.active {{
  background: linear-gradient(135deg, #7f72e8 0%, #b184f2 100%);
  border-color: #ece6ff;
  color: #ffffff;
  font-weight: 600;
}}
.side-col {{
  display: flex;
  flex-direction: column;
  gap: 16px;
}}
.panel {{
  padding: 16px 18px;
}}
.panel h2 {{
  margin: 0 0 12px;
  font-size: 15px;
  color: #e6e2ff;
  display: flex;
  align-items: center;
  gap: 8px;
}}
.ctrl-group {{
  margin-bottom: 13px;
}}
.ctrl-group:last-child {{ margin-bottom: 0; }}
.ctrl-label {{
  display: block;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 7px;
}}
.btn-row {{
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}}
.atlas-wrap {{
  display: flex;
  align-items: center;
  gap: 14px;
}}
.atlas-img {{
  width: 128px;
  height: 128px;
  image-rendering: pixelated;
  border-radius: 10px;
  border: 1px solid var(--border);
  background:
    repeating-conic-gradient(#242048 0% 25%, #2f2b5a 0% 50%) 50% / 16px 16px;
  flex-shrink: 0;
}}
.dl-stack {{
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}}
.dl-btn {{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-decoration: none;
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  color: #ffffff;
  background: linear-gradient(135deg, #6f73eb 0%, #bd7cf2 100%);
  border: 1px solid rgba(255, 255, 255, 0.28);
  transition: filter 0.15s ease, transform 0.12s ease;
}}
.dl-btn:hover {{ filter: brightness(1.08); }}
.dl-btn.secondary {{
  background: rgba(54, 49, 108, 0.8);
  font-weight: 500;
  color: #e5e1ff;
}}
.highlights {{
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.72;
  color: #d6d2f5;
}}
.highlights strong {{ color: #ffffff; }}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="title-block">
      <h1>星夜猫耳少女 · Minecraft 3D 皮肤</h1>
      <p>64×64 标准 Java / 基岩版通用皮肤 · 双层立体剪裁（3D 尖猫耳、侧星发饰、露腰星夜礼服、喇叭袖与丝滑渐变长发）</p>
    </div>
    <div class="badges">
      <span class="badge">推荐：Slim 纤细手臂 (3px)</span>
      <span class="badge">含 Classic (4px) 兼容版</span>
      <span class="badge">全立体 2nd Layer</span>
    </div>
  </header>

  <div class="grid">
    <section class="card stage-card">
      <div class="stage-box" id="stageBox">
        <canvas id="glCanvas" width="760" height="808"></canvas>
        <div class="hud-tip">拖动旋转 360° · 滚轮缩放 · 双击重置视角</div>
      </div>
      <div class="cam-bar">
        <button data-cam="hero" class="active">正面 3/4</button>
        <button data-cam="front">正视图</button>
        <button data-cam="left">左侧（星饰&amp;丸子头）</button>
        <button data-cam="right">右侧（腿环）</button>
        <button data-cam="back">背面（长发&amp;燕尾蝶结）</button>
        <button data-cam="face">面部特写</button>
      </div>
    </section>

    <aside class="side-col">
      <section class="card panel">
        <h2>3D 预览控制</h2>
        <div class="ctrl-group">
          <span class="ctrl-label">模型体型</span>
          <div class="btn-row">
            <button id="btnSlim" class="active">Slim / Alex (3px 推荐)</button>
            <button id="btnClassic">Classic / Steve (4px)</button>
          </div>
        </div>
        <div class="ctrl-group">
          <span class="ctrl-label">立体外层对比（感受 3D 层次）</span>
          <div class="btn-row">
            <button id="btnOuterOn" class="active">开启 3D 外层</button>
            <button id="btnOuterOff">仅基础层</button>
          </div>
        </div>
        <div class="ctrl-group">
          <span class="ctrl-label">展示动作</span>
          <div class="btn-row">
            <button data-anim="hero" class="active">优雅展示</button>
            <button data-anim="walk">行走动画</button>
            <button data-anim="idle">标准站立</button>
            <button id="btnSpin" class="active">缓慢自转</button>
          </div>
        </div>
      </section>

      <section class="card panel">
        <h2>下载皮肤 PNG（64×64）</h2>
        <div class="atlas-wrap">
          <img id="atlasImg" class="atlas-img" src="{slim_uri}" alt="64x64 Minecraft 皮肤贴图">
          <div class="dl-stack">
            <a class="dl-btn" id="dlSlim" href="{slim_uri}" download="starry_catgirl_slim.png">下载 Slim 纤细版 (推荐)</a>
            <a class="dl-btn secondary" id="dlClassic" href="{classic_uri}" download="starry_catgirl_classic.png">下载 Classic 标准版</a>
          </div>
        </div>
      </section>

      <section class="card panel">
        <h2>3D 立体与细节亮点</h2>
        <ul class="highlights">
          <li><strong>立体尖猫耳 &amp; 异色瞳</strong>：顶层留空雕出真实凸起猫耳与粉色耳廓，左粉右金宝石异色瞳，搭配悬浮刘海与投影。</li>
          <li><strong>侧星发饰 &amp; 双丸子头</strong>：左侧四角星发夹与双侧蓬松发髻立体浮雕，蓝紫→淡紫→樱粉无缝渐变长发。</li>
          <li><strong>露腰分体星夜礼服</strong>：挂脖星饰与褶皱胸衣外扩，中腰内凹呈现真实 3D 露腹层次，不对称星空裙摆配白蕾丝衬裙。</li>
          <li><strong>分体喇叭袖 &amp; 燕尾星蝶结</strong>：露肩→立体白荷叶袖口→暗蓝蝴蝶结喇叭袖→纤细手腕；背后双星蝴蝶结配对称燕尾下摆与白蕾丝衬裙（无尾清爽设计）。</li>
          <li><strong>腿环与泡泡袜厚底鞋</strong>：右腿不对称星空腿环，外凸堆堆白袜配藏蓝袜边、脚踝蝴蝶结与幻彩厚底玛丽珍鞋。</li>
        </ul>
      </section>
    </aside>
  </div>
</div>

<script>
(() => {{
  const SKIN_URLS = {{
    slim: "{slim_uri}",
    classic: "{classic_uri}",
  }};

  const canvas = document.getElementById("glCanvas");
  const stageBox = document.getElementById("stageBox");
  const atlasImg = document.getElementById("atlasImg");
  const gl = canvas.getContext("webgl", {{ antialias: true, alpha: true, preserveDrawingBuffer: true }});

  const state = {{
    slim: true,
    showOuter: true,
    anim: "hero",
    autoSpin: true,
    yaw: -0.46,
    pitch: -0.16,
    dist: 64,
    targetY: 16,
    goalYaw: -0.46,
    goalPitch: -0.16,
    goalDist: 64,
    goalTargetY: 16,
    dragging: false,
    lastX: 0,
    lastY: 0,
    t: 0,
  }};

  // Minimal math helpers
  const m4 = {{
    ident: () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]),
    mul: (a, b) => {{
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {{
        for (let r = 0; r < 4; r++) {{
          o[c*4+r] = a[0*4+r]*b[c*4+0] + a[1*4+r]*b[c*4+1] + a[2*4+r]*b[c*4+2] + a[3*4+r]*b[c*4+3];
        }}
      }}
      return o;
    }},
    persp: (fovRad, aspect, near, far) => {{
      const f = 1 / Math.tan(fovRad / 2), nf = 1 / (near - far);
      return new Float32Array([
        f/aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far+near)*nf, -1,
        0, 0, 2*far*near*nf, 0
      ]);
    }},
    trans: (x, y, z) => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1]),
    rotX: (a) => {{
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
    }},
    rotY: (a) => {{
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
    }},
    rotZ: (a) => {{
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]);
    }},
  }};

  function createBoxGeometry(cx, cy, cz, sx, sy, sz, u, v, W, H, D, inflate) {{
    const hx = (sx + 2 * inflate) / 2;
    const hy = (sy + 2 * inflate) / 2;
    const hz = (sz + 2 * inflate) / 2;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const eps = 0.0005;
    const uv = (px, py) => [px / 64, py / 64];

    const faces = [
      // Front (+Z)
      {{ n: [0,0,1], pts: [[x0,y1,z1],[x1,y1,z1],[x1,y0,z1],[x0,y0,z1]], rect: [u+D, v+D, u+D+W, v+D+H] }},
      // Back (-Z)
      {{ n: [0,0,-1], pts: [[x1,y1,z0],[x0,y1,z0],[x0,y0,z0],[x1,y0,z0]], rect: [u+D+W+D, v+D, u+D+W+D+W, v+D+H] }},
      // Char Right (-X)
      {{ n: [-1,0,0], pts: [[x0,y1,z0],[x0,y1,z1],[x0,y0,z1],[x0,y0,z0]], rect: [u, v+D, u+D, v+D+H] }},
      // Char Left (+X)
      {{ n: [1,0,0], pts: [[x1,y1,z1],[x1,y1,z0],[x1,y0,z0],[x1,y0,z1]], rect: [u+D+W, v+D, u+D+W+D, v+D+H] }},
      // Top (+Y)
      {{ n: [0,1,0], pts: [[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]], rect: [u+D, v, u+D+W, v+D] }},
      // Bottom (-Y)
      {{ n: [0,-1,0], pts: [[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0]], rect: [u+D+W, v, u+D+W+W, v+D] }},
    ];

    const pos = [], nor = [], tex = [];
    for (const f of faces) {{
      const [u0, v0, u1, v1] = f.rect;
      const t0 = uv(u0 + eps, v0 + eps);
      const t1 = uv(u1 - eps, v0 + eps);
      const t2 = uv(u1 - eps, v1 - eps);
      const t3 = uv(u0 + eps, v1 - eps);
      const tPts = [t0, t1, t2, t3];
      for (const idx of [0, 3, 2, 0, 2, 1]) {{
        pos.push(...f.pts[idx]);
        nor.push(...f.n);
        tex.push(...tPts[idx]);
      }}
    }}
    return {{ pos: new Float32Array(pos), nor: new Float32Array(nor), tex: new Float32Array(tex), count: pos.length / 3 }};
  }}

  if (!gl) {{
    stageBox.innerHTML = '<div style="padding:24px;color:#fff">浏览器未启用 WebGL，请直接下载下方 PNG 或查看 preview_turnaround.png。</div>';
    return;
  }}

  const vsSrc = `
    attribute vec3 aPos;
    attribute vec3 aNor;
    attribute vec2 aTex;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    varying vec3 vNor;
    varying vec2 vTex;
    void main() {{
      vTex = aTex;
      vNor = normalize((uView * uModel * vec4(aNor, 0.0)).xyz);
      gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
    }}
  `;
  const fsSrc = `
    precision mediump float;
    uniform sampler2D uTex;
    varying vec3 vNor;
    varying vec2 vTex;
    void main() {{
      vec4 c = texture2D(uTex, vTex);
      if (c.a < 0.5) discard;
      vec3 n = normalize(gl_FrontFacing ? vNor : -vNor);
      vec3 l1 = normalize(vec3(0.36, 0.55, 0.75));
      float diff = max(dot(n, l1), 0.0);
      float hemi = max(n.y, 0.0) * 0.05;
      float shade = min(1.06, 0.78 + diff * 0.26 + hemi);
      gl_FragColor = vec4(c.rgb * shade, 1.0);
    }}
  `;

  function compile(type, src) {{
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }}
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const loc = {{
    aPos: gl.getAttribLocation(prog, "aPos"),
    aNor: gl.getAttribLocation(prog, "aNor"),
    aTex: gl.getAttribLocation(prog, "aTex"),
    uProj: gl.getUniformLocation(prog, "uProj"),
    uView: gl.getUniformLocation(prog, "uView"),
    uModel: gl.getUniformLocation(prog, "uModel"),
    uTex: gl.getUniformLocation(prog, "uTex"),
  }};

  function uploadMesh(g) {{
    const mk = (data) => {{
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    }};
    return {{ pos: mk(g.pos), nor: mk(g.nor), tex: mk(g.tex), count: g.count }};
  }}

  function buildRig(slim) {{
    const aw = slim ? 3 : 4;
    const ax = 4 + aw / 2;
    const makePart = (pivot, centerOffset, size, baseUV, outerUV, dims, inflate) => ({{
      pivot,
      base: uploadMesh(createBoxGeometry(centerOffset[0], centerOffset[1], centerOffset[2], size[0], size[1], size[2], baseUV[0], baseUV[1], dims[0], dims[1], dims[2], 0)),
      outer: uploadMesh(createBoxGeometry(centerOffset[0], centerOffset[1], centerOffset[2], size[0], size[1], size[2], outerUV[0], outerUV[1], dims[0], dims[1], dims[2], inflate)),
    }});
    return {{
      head: makePart([0, 24, 0], [0, 4, 0], [8, 8, 8], [0, 0], [32, 0], [8, 8, 8], 0.5),
      body: makePart([0, 24, 0], [0, -6, 0], [8, 12, 4], [16, 16], [16, 32], [8, 12, 4], 0.28),
      rArm: makePart([-ax, 22, 0], [0, -4, 0], [aw, 12, 4], [40, 16], [40, 32], [aw, 12, 4], 0.28),
      lArm: makePart([ax, 22, 0], [0, -4, 0], [aw, 12, 4], [32, 48], [48, 48], [aw, 12, 4], 0.28),
      rLeg: makePart([-2, 12, 0], [0, -6, 0], [4, 12, 4], [0, 16], [0, 32], [4, 12, 4], 0.28),
      lLeg: makePart([2, 12, 0], [0, -6, 0], [4, 12, 4], [16, 48], [0, 48], [4, 12, 4], 0.28),
    }};
  }}

  const rigs = {{ slim: buildRig(true), classic: buildRig(false) }};
  const textures = {{}};

  function loadTex(key, url) {{
    const tex = gl.createTexture();
    const img = new Image();
    img.onload = () => {{
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      textures[key] = tex;
    }};
    img.src = url;
  }}
  loadTex("slim", SKIN_URLS.slim);
  loadTex("classic", SKIN_URLS.classic);

  function drawMesh(mesh, modelMat, doubleSided) {{
    if (doubleSided) gl.disable(gl.CULL_FACE);
    else {{ gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }}
    gl.uniformMatrix4fv(loc.uModel, false, modelMat);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nor);
    gl.enableVertexAttribArray(loc.aNor);
    gl.vertexAttribPointer(loc.aNor, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.tex);
    gl.enableVertexAttribArray(loc.aTex);
    gl.vertexAttribPointer(loc.aTex, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }}

  function resize() {{
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(200, Math.round(stageBox.clientWidth * dpr));
    const h = Math.max(200, Math.round(stageBox.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {{
      canvas.width = w;
      canvas.height = h;
    }}
    gl.viewport(0, 0, canvas.width, canvas.height);
  }}

  function partMat(pivot, rx, ry, rz) {{
    let m = m4.trans(pivot[0], pivot[1], pivot[2]);
    if (ry) m = m4.mul(m, m4.rotY(ry));
    if (rx) m = m4.mul(m, m4.rotX(rx));
    if (rz) m = m4.mul(m, m4.rotZ(rz));
    return m;
  }}

  let lastTs = performance.now();
  function frame(ts) {{
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    state.t += dt;
    resize();

    if (state.autoSpin && !state.dragging) {{
      state.goalYaw += dt * 0.42;
    }}
    const lerp = Math.min(1, dt * 10);
    state.yaw += (state.goalYaw - state.yaw) * lerp;
    state.pitch += (state.goalPitch - state.pitch) * lerp;
    state.dist += (state.goalDist - state.dist) * lerp;
    state.targetY += (state.goalTargetY - state.targetY) * lerp;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const key = state.slim ? "slim" : "classic";
    const tex = textures[key];
    if (tex) {{
      const proj = m4.persp(32 * Math.PI / 180, canvas.width / canvas.height, 1, 300);
      let view = m4.trans(0, 0, -state.dist);
      view = m4.mul(view, m4.rotX(-state.pitch));
      view = m4.mul(view, m4.rotY(state.yaw));
      view = m4.mul(view, m4.trans(0, -state.targetY, 0));

      gl.uniformMatrix4fv(loc.uProj, false, proj);
      gl.uniformMatrix4fv(loc.uView, false, view);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(loc.uTex, 0);

      const rig = rigs[key];
      let headR = [0,0,0], rArmR = [0,0,0], lArmR = [0,0,0], rLegR = [0,0,0], lLegR = [0,0,0];
      const breathe = Math.sin(state.t * 2.1);

      if (state.anim === "hero") {{
        headR = [-0.06 + breathe * 0.02, 0.11, -0.03];
        rArmR = [0.14 + breathe * 0.03, 0, -0.14 - breathe * 0.02];
        lArmR = [-0.17 - breathe * 0.03, 0, 0.14 + breathe * 0.02];
        rLegR = [-0.1, 0, -0.025];
        lLegR = [0.1, 0, 0.025];
      }} else if (state.anim === "walk") {{
        const w = Math.sin(state.t * 5.2);
        headR = [Math.sin(state.t * 2.6) * 0.04, Math.sin(state.t * 1.4) * 0.12, 0];
        rArmR = [w * 0.58, 0, -0.07];
        lArmR = [-w * 0.58, 0, 0.07];
        rLegR = [-w * 0.62, 0, 0];
        lLegR = [w * 0.62, 0, 0];
      }} else {{
        rArmR = [0, 0, -0.04 - breathe * 0.015];
        lArmR = [0, 0, 0.04 + breathe * 0.015];
      }}

      const drawList = [
        [rig.head, partMat(rig.head.pivot, ...headR)],
        [rig.body, partMat(rig.body.pivot, 0, 0, 0)],
        [rig.rArm, partMat(rig.rArm.pivot, ...rArmR)],
        [rig.lArm, partMat(rig.lArm.pivot, ...lArmR)],
        [rig.rLeg, partMat(rig.rLeg.pivot, ...rLegR)],
        [rig.lLeg, partMat(rig.lLeg.pivot, ...lLegR)],
      ];

      for (const [part, mat] of drawList) drawMesh(part.base, mat, false);
      if (state.showOuter) {{
        for (const [part, mat] of drawList) drawMesh(part.outer, mat, true);
      }}
    }}
    requestAnimationFrame(frame);
  }}
  requestAnimationFrame(frame);

  // Pointer orbit & zoom
  stageBox.addEventListener("pointerdown", (e) => {{
    state.dragging = true;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    stageBox.setPointerCapture(e.pointerId);
  }});
  stageBox.addEventListener("pointermove", (e) => {{
    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    const dy = e.clientY - state.lastY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    state.goalYaw += dx * 0.01;
    state.goalPitch = Math.max(-1.15, Math.min(1.05, state.goalPitch - dy * 0.008));
  }});
  stageBox.addEventListener("pointerup", () => {{ state.dragging = false; }});
  stageBox.addEventListener("pointercancel", () => {{ state.dragging = false; }});
  stageBox.addEventListener("wheel", (e) => {{
    e.preventDefault();
    state.goalDist = Math.max(26, Math.min(105, state.goalDist + e.deltaY * 0.045));
  }}, {{ passive: false }});
  stageBox.addEventListener("dblclick", () => setCam("hero"));

  const CAMS = {{
    hero:  {{ yaw: -0.46, pitch: -0.16, dist: 64, targetY: 16, spin: true }},
    front: {{ yaw: 0.0,   pitch: -0.06, dist: 62, targetY: 16, spin: false }},
    left:  {{ yaw: -1.57, pitch: -0.06, dist: 62, targetY: 16, spin: false }},
    right: {{ yaw: 1.57,  pitch: -0.06, dist: 62, targetY: 16, spin: false }},
    back:  {{ yaw: 3.14,  pitch: -0.08, dist: 62, targetY: 16, spin: false }},
    face:  {{ yaw: -0.35, pitch: -0.14, dist: 28, targetY: 26.8, spin: false }},
  }};

  function setCam(name) {{
    const c = CAMS[name];
    state.goalYaw = c.yaw;
    state.goalPitch = c.pitch;
    state.goalDist = c.dist;
    state.goalTargetY = c.targetY;
    state.autoSpin = c.spin;
    document.getElementById("btnSpin").classList.toggle("active", state.autoSpin);
    document.querySelectorAll("[data-cam]").forEach((b) => b.classList.toggle("active", b.dataset.cam === name));
  }}

  document.querySelectorAll("[data-cam]").forEach((b) => b.addEventListener("click", () => setCam(b.dataset.cam)));
  document.getElementById("btnSlim").addEventListener("click", () => {{
    state.slim = true;
    atlasImg.src = SKIN_URLS.slim;
    document.getElementById("btnSlim").classList.add("active");
    document.getElementById("btnClassic").classList.remove("active");
  }});
  document.getElementById("btnClassic").addEventListener("click", () => {{
    state.slim = false;
    atlasImg.src = SKIN_URLS.classic;
    document.getElementById("btnClassic").classList.add("active");
    document.getElementById("btnSlim").classList.remove("active");
  }});
  document.getElementById("btnOuterOn").addEventListener("click", () => {{
    state.showOuter = true;
    document.getElementById("btnOuterOn").classList.add("active");
    document.getElementById("btnOuterOff").classList.remove("active");
  }});
  document.getElementById("btnOuterOff").addEventListener("click", () => {{
    state.showOuter = false;
    document.getElementById("btnOuterOff").classList.add("active");
    document.getElementById("btnOuterOn").classList.remove("active");
  }});
  document.querySelectorAll("[data-anim]").forEach((b) => b.addEventListener("click", () => {{
    state.anim = b.dataset.anim;
    document.querySelectorAll("[data-anim]").forEach((x) => x.classList.toggle("active", x === b));
  }}));
  document.getElementById("btnSpin").addEventListener("click", (e) => {{
    state.autoSpin = !state.autoSpin;
    e.currentTarget.classList.toggle("active", state.autoSpin);
  }});
}})();
</script>
</body>
</html>
"""

    out_html = OUT_DIR / "index.html"
    out_html.write_text(html, encoding="utf-8")
    print("Saved:", out_html)


if __name__ == "__main__":
    build_viewer()
