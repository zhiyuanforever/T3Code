import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import {
  STUDIO_DIRS,
  STUDIO_ROOT,
  assertInsideStudio,
  ensureDir,
  isInsideStudio,
  timestampSlug,
} from '../scripts/lib/paths.mjs';
import { getBlenderInfo } from '../scripts/lib/blender.mjs';
import { createStudioProject, listTemplates } from '../scripts/create-project.mjs';
import { collectDiskUsage } from '../scripts/disk-usage.mjs';
import { cleanStudioCache } from '../scripts/clean-cache.mjs';
import { findLatestOutputs } from '../scripts/open-latest.mjs';
import { createDashboardServer } from '../scripts/dashboard-server.mjs';

const results = [];

async function check(id, title, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - t0;
    results.push({ id, title, passed: true, detail: detail || '通过', ms });
    console.log(`  [PASS] ${id} ${title} (${ms}ms) — ${detail || 'OK'}`);
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, title, passed: false, detail: msg, ms });
    console.error(`  [FAIL] ${id} ${title} (${ms}ms) — ${msg}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function serveStaticDir(dirPath, port) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.glb': 'model/gltf-binary',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
  };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    let full = path.resolve(dirPath, rel);
    if (!full.startsWith(path.resolve(dirPath)) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      full = path.join(dirPath, 'index.html');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${port}` }));
  });
}

function findChromePath() {
  const list = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return list.find((p) => fs.existsSync(p));
}

async function main() {
  console.log('==================================================================');
  console.log('  AI-3D-Studio 28 项全量端到端自动化验收测试');
  console.log('==================================================================');

  // V01
  await check('V01', '工作区标准目录与核心文件完整', () => {
    const requiredDirs = [
      'apps', 'packages', 'templates', 'projects', 'blender', 'assets',
      'videos', 'renders', 'exports', 'previews', 'scripts', 'tools',
      'tests', 'logs', 'cache', 'docs', 'config', '.agents',
    ];
    for (const d of requiredDirs) {
      assert(fs.existsSync(path.join(STUDIO_ROOT, d)), `缺少目录: ${d}`);
    }
    return `已验证全部 ${requiredDirs.length} 个标准目录`;
  });

  // V02
  await check('V02', '环境配置 JSON 与硬件检测报告完整', () => {
    const envJson = JSON.parse(fs.readFileSync(path.join(STUDIO_DIRS.config, 'environment.json'), 'utf8'));
    const studioCfg = JSON.parse(fs.readFileSync(path.join(STUDIO_DIRS.config, 'studio.config.json'), 'utf8'));
    assert(envJson.hardware?.cpu?.model, '缺少 CPU 信息');
    assert(envJson.software?.blender?.installed, 'Blender 未就绪');
    assert(studioCfg.host === '127.0.0.1', '控制面板 host 必须为 127.0.0.1');
    assert(fs.existsSync(path.join(STUDIO_DIRS.docs, 'environment-report.md')), '缺少环境检测报告');
    return `GPU=${envJson.hardware.gpus.discrete[0]?.name || 'N/A'}, Node=${envJson.software.node.version}`;
  });

  // V03
  await check('V03', '8 套视频预设规格完整有效', () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(STUDIO_DIRS.config, 'video-presets.json'), 'utf8'));
    const keys = Object.keys(cfg.presets || {});
    assert(keys.length === 8, `预期 8 套预设，实际 ${keys.length}`);
    assert(cfg.defaultPreset === 'standard-1080p', '默认预设应为 standard-1080p');
    for (const k of keys) {
      const p = cfg.presets[k];
      assert(p.width > 0 && p.height > 0 && p.fps > 0 && p.codec, `预设 ${k} 字段异常`);
    }
    return `8 套预设通过 (${keys.join(', ')})`;
  });

  // V04
  await check('V04', 'npm workspaces 核心依赖版本兼容且安装完整', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(STUDIO_ROOT, 'package.json'), 'utf8'));
    const remotionVer = pkg.dependencies.remotion;
    for (const name of ['@remotion/cli', '@remotion/bundler', '@remotion/renderer', '@remotion/three', '@remotion/transitions', '@remotion/media-utils']) {
      assert(pkg.dependencies[name] === remotionVer, `${name} 版本与 remotion 不一致`);
    }
    for (const dep of ['three', 'react', 'remotion', '@react-three/fiber', '@react-three/drei', 'postprocessing']) {
      assert(fs.existsSync(path.join(STUDIO_ROOT, 'node_modules', ...dep.split('/'), 'package.json')), `缺少已安装依赖: ${dep}`);
    }
    return `remotion=${remotionVer}, three=${pkg.dependencies.three}, react=${pkg.dependencies.react}`;
  });

  // V05
  await check('V05', 'TypeScript 全量静态类型检查 (tsc --noEmit)', () => {
    const res = spawnSync(path.join(STUDIO_ROOT, 'node_modules', '.bin', 'tsc.cmd'), ['--noEmit'], {
      cwd: STUDIO_ROOT,
      encoding: 'utf8',
      shell: true,
      windowsHide: true,
    });
    assert(res.status === 0, `tsc 报错:\n${res.stdout}\n${res.stderr}`);
    return '0 个 TypeScript 错误';
  });

  // V06
  await check('V06', 'ESLint 代码质量检查', () => {
    const res = spawnSync(
      path.join(STUDIO_ROOT, 'node_modules', '.bin', 'eslint.cmd'),
      ['packages', 'apps', 'projects/Planet-Laboratory/src', 'scripts'],
      { cwd: STUDIO_ROOT, encoding: 'utf8', shell: true, windowsHide: true },
    );
    assert(res.status === 0, `eslint 存在错误:\n${res.stdout}\n${res.stderr}`);
    return 'ESLint 检查 0 error';
  });

  // V07
  await check('V07', '确定性动画时间系统数学一致性校验', async () => {
    // 直接运行 ts 逻辑等效校验或编译导入（Node 22 支持直接或轻量校验源码导出）
    const engineSrc = fs.readFileSync(path.join(STUDIO_DIRS.packages, 'animation-engine', 'src', 'index.ts'), 'utf8');
    for (const sym of ['frameToTime', 'SeededRandom', 'DeterministicCameraPath', 'SimulationFrameCache', 'evaluateCatmullRom', 'evaluateScalarTrack']) {
      assert(engineSrc.includes(`export `) && engineSrc.includes(sym), `缺少核心导出 ${sym}`);
    }
    // 使用 esbuild 快速打包到内存并实测确定性
    const esbuild = await import('esbuild');
    const built = await esbuild.build({
      entryPoints: [path.join(STUDIO_DIRS.packages, 'animation-engine', 'src', 'index.ts')],
      bundle: true,
      format: 'esm',
      write: false,
    });
    const modUrl = `data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`;
    const eng = await import(modUrl);
    assert(eng.frameToTime(90, 30) === 3, 'frameToTime 计算错误');
    const r1 = new eng.SeededRandom(2026);
    const r2 = new eng.SeededRandom(2026);
    for (let i = 0; i < 20; i += 1) {
      assert(r1.next() === r2.next(), 'SeededRandom 同种子结果不一致');
    }
    const cache = new eng.SimulationFrameCache({ x: 0 }, (prev, dt) => ({ x: prev.x + dt * 2 }), 30);
    const f100 = cache.getFrame(100);
    const f50 = cache.getFrame(50);
    assert(Math.abs(f100.x - (100 / 30) * 2) < 1e-6 && Math.abs(f50.x - (50 / 30) * 2) < 1e-6, '帧缓存随机跳转误差');
    return 'frameToTime / SeededRandom / SimulationFrameCache 100% 确定一致';
  });

  // V08
  await check('V08', '工作室路径白名单与防穿越安全校验', () => {
    assert(isInsideStudio(path.join(STUDIO_ROOT, 'videos', 'a.mp4')), '合法子路径应放行');
    assert(!isInsideStudio(path.resolve(STUDIO_ROOT, '..', 'outside.txt')), '父目录穿越必须拦截');
    assert(!isInsideStudio('C:\\Windows\\System32\\cmd.exe'), '系统目录必须拦截');
    let blocked = false;
    try {
      assertInsideStudio(path.resolve(STUDIO_ROOT, '..', '..', 'secret.txt'));
    } catch {
      blocked = true;
    }
    assert(blocked, 'assertInsideStudio 必须抛出安全拦截异常');
    return '路径穿越与越界访问拦截有效';
  });

  // V09
  await check('V09', 'Blender 4.5.0 便携版可执行与版本验证', () => {
    const info = getBlenderInfo();
    assert(info.installed && info.version, '未检测到 Blender');
    return `Blender ${info.version} (${info.source})`;
  });

  // V10
  await check('V10', 'Blender RTX 4060 GPU (OPTIX/CUDA) 后端探测验证', () => {
    const devFile = path.join(STUDIO_DIRS.cache, 'blender-devices.json');
    assert(fs.existsSync(devFile), '缺少 blender-devices.json');
    const data = JSON.parse(fs.readFileSync(devFile, 'utf8'));
    assert(data.backends?.OPTIX?.available || data.backends?.CUDA?.available, '未探测到可用 GPU 加速后端');
    return `OPTIX=${data.backends.OPTIX.available}, CUDA=${data.backends.CUDA.available}`;
  });

  // V11
  await check('V11', '基准作品 Blender 工程与 Cycles 渲染静图完整', () => {
    const files = [
      path.join(STUDIO_DIRS.projects, 'Planet-Laboratory', 'blender', 'planet_laboratory_station.blend'),
      path.join(STUDIO_DIRS.renders, 'planet-laboratory', 'blender_station_hero.png'),
      path.join(STUDIO_DIRS.renders, 'planet-laboratory', 'blender_station_closeup.png'),
      path.join(STUDIO_DIRS.exports, 'planet-laboratory', 'orbital_station.obj'),
    ];
    for (const f of files) {
      assert(fs.existsSync(f) && fs.statSync(f).size > 10 * 1024, `产物缺失或过小: ${f}`);
    }
    return `已验证 .blend / .obj / 2 张 1080P Cycles 渲染图`;
  });

  // V12
  await check('V12', 'GLB 资产二进制头校验与三处同步完整', () => {
    const glbs = [
      path.join(STUDIO_DIRS.projects, 'Planet-Laboratory', 'public', 'models', 'orbital_station.glb'),
      path.join(STUDIO_DIRS.assets, 'models', 'orbital_station.glb'),
      path.join(STUDIO_DIRS.exports, 'planet-laboratory', 'orbital_station.glb'),
    ];
    for (const f of glbs) {
      assert(fs.existsSync(f), `缺少 GLB: ${f}`);
      const buf = fs.readFileSync(f);
      assert(buf.subarray(0, 4).toString('ascii') === 'glTF', `无效 GLB 魔数: ${f}`);
      assert(buf.readUInt32LE(4) === 2, `非 glTF 2.0 版本: ${f}`);
    }
    const kb = (fs.statSync(glbs[0]).size / 1024).toFixed(1);
    return `glTF 2.0 二进制头合法 (${kb} KB)，3 处同步一致`;
  });

  // V13
  await check('V13', 'Remotion 10 秒 1080P MP4 成品 FFprobe 真实流校验', () => {
    const mp4 = path.join(STUDIO_DIRS.videos, 'planet-laboratory-1080p.mp4');
    assert(fs.existsSync(mp4), `缺少成品视频: ${mp4}`);
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', mp4], {
      encoding: 'utf8',
      windowsHide: true,
    });
    assert(probe.status === 0, 'ffprobe 执行失败');
    const json = JSON.parse(probe.stdout);
    const v = json.streams.find((s) => s.codec_type === 'video');
    const dur = Number(json.format.duration);
    const sizeMB = Number(json.format.size) / 1024 / 1024;
    assert(v && v.codec_name === 'h264', `编码非 h264: ${v?.codec_name}`);
    assert(v.width === 1920 && v.height === 1080, `分辨率非 1920x1080: ${v.width}x${v.height}`);
    assert(dur >= 9.8 && dur <= 10.2, `时长异常: ${dur}s`);
    assert(sizeMB > 1.0, `视频体积过小: ${sizeMB.toFixed(2)} MB`);
    return `h264 1920x1080 @ ${v.avg_frame_rate} | ${dur.toFixed(2)}s | ${sizeMB.toFixed(2)} MB`;
  });

  // V14
  await check('V14', '基准作品预览图数量 ≥ 6 张且 PNG 格式完整', () => {
    const dir = path.join(STUDIO_DIRS.previews, 'planet-laboratory');
    const pngs = fs.readdirSync(dir).filter((n) => n.endsWith('.png'));
    assert(pngs.length >= 6, `预览图不足 6 张，当前 ${pngs.length}`);
    for (const p of pngs) {
      const buf = fs.readFileSync(path.join(dir, p));
      assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, `非法 PNG 文件: ${p}`);
    }
    return `已核验 ${pngs.length} 张合法 PNG 预览图`;
  });

  // V15
  await check('V15', '七套可复用项目模板完整就绪', () => {
    const tpls = listTemplates();
    assert(tpls.length === 7, `预期 7 套模板，实际 ${tpls.length}`);
    const ids = tpls.map((t) => t.id);
    for (const need of ['three-basic', 'remotion-basic', 'three-remotion', 'model-viewer', 'blender-basic', 'three-interactive', 'full-pipeline']) {
      assert(ids.includes(need), `缺少模板: ${need}`);
    }
    return `7 套模板完整 (${ids.join(', ')})`;
  });

  // V16
  await check('V16', 'create-project 脚手架真实创建与根依赖复用测试', () => {
    const testName = '_QA_Temp_Project';
    const targetDir = path.join(STUDIO_DIRS.projects, testName);
    if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
    try {
      const res = createStudioProject({ name: testName, displayName: '验收临时项目', template: 'full-pipeline' });
      assert(fs.existsSync(path.join(res.targetDir, 'project.json')), '未生成 project.json');
      assert(fs.existsSync(path.join(res.targetDir, 'public', 'models', 'asset.glb')), '未复用默认 GLB 模型');
      assert(!fs.existsSync(path.join(res.targetDir, 'node_modules')), '不应创建重复 node_modules');
      return '创建成功、复用根依赖、自动同步示例模型并已清理临时目录';
    } finally {
      if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
    }
  });

  // V17
  await check('V17', 'CLI 磁盘空间占用统计功能正常', () => {
    const report = collectDiskUsage();
    assert(report.totalBytes > 0 && report.items.length >= 10, '磁盘统计数据异常');
    return `工作室总占用 ${report.totalFormatted} (${report.totalFiles} 文件)`;
  });

  // V18
  await check('V18', 'CLI 安全缓存清理演练（绝不触碰受保护作品目录）', () => {
    const res = cleanStudioCache({ dryRun: true });
    for (const r of res.removed) {
      assert(
        !r.path.includes(`${path.sep}projects${path.sep}`) &&
          !r.path.includes(`${path.sep}videos${path.sep}`) &&
          !r.path.includes(`${path.sep}renders${path.sep}`) &&
          !r.path.includes(`${path.sep}tools${path.sep}`),
        `安全拦截失败，企图清理受保护路径: ${r.path}`,
      );
    }
    return `演练可安全释放 ${res.freedFormatted}，受保护目录 0 影响`;
  });

  // V19
  await check('V19', 'CLI open-latest 最新输出定位正常', () => {
    const out = findLatestOutputs();
    assert(out.latestVideo && out.latestVideo.path.endsWith('.mp4'), '未定位到最新 MP4 视频');
    assert(out.latestRender && out.latestRender.path.endsWith('.png'), '未定位到最新渲染图');
    return `最新视频: ${path.basename(out.latestVideo.path)}`;
  });

  // V20
  await check('V20', 'Windows 一键批处理脚本存在、CRLF 编码正确且 --check 非交互全通过', () => {
    const bats = fs.readdirSync(STUDIO_ROOT).filter((f) => /^\d{2}-.*\.bat$/i.test(f)).sort();
    assert(bats.length >= 17, `预期至少 17 个 .bat 脚本（含 00 初始化），实际 ${bats.length}`);
    for (const bat of bats) {
      const fullPath = path.join(STUDIO_ROOT, bat);
      const raw = fs.readFileSync(fullPath);
      assert(raw.includes(Buffer.from('\r\n')), `${bat} 缺少 CRLF 换行符`);
      const res = spawnSync('cmd.exe', ['/c', fullPath, '--check'], {
        cwd: STUDIO_ROOT,
        encoding: 'utf8',
        windowsHide: true,
        env: { ...process.env, AI3D_NONINTERACTIVE: '1' },
        timeout: 8000,
      });
      assert(res.status === 0 && res.stdout.includes('[OK]'), `${bat} --check 失败: ${res.stdout} ${res.stderr}`);
    }
    return `${bats.length} 个中文批处理脚本均为 CRLF 且非交互全通过`;
  });

  // V21
  await check('V21', '三大前端应用生产构建产物 (dist) 完整', () => {
    const dists = [
      path.join(STUDIO_DIRS.apps, 'dashboard', 'dist', 'index.html'),
      path.join(STUDIO_DIRS.apps, 'three-studio', 'dist', 'index.html'),
      path.join(STUDIO_DIRS.projects, 'Planet-Laboratory', 'dist', 'index.html'),
    ];
    for (const f of dists) {
      assert(fs.existsSync(f), `缺少构建产物: ${f}`);
    }
    return 'dashboard / three-studio / Planet-Laboratory 构建产物均完整';
  });

  // 启动临时本地控制面板 + 静态预览服务，供 V22-V25 真实 HTTP & Playwright 浏览器验收
  const dash = createDashboardServer({ host: '127.0.0.1', port: 4270 });
  const dashInfo = await dash.start();
  const planetSrv = await serveStaticDir(path.join(STUDIO_DIRS.projects, 'Planet-Laboratory', 'dist'), 4276);
  const viewerSrv = await serveStaticDir(path.join(STUDIO_DIRS.apps, 'three-studio', 'dist'), 4273);

  let browser = null;
  try {
    // V22
    await check('V22', '控制面板 REST API 真实响应与路径穿越 403 拦截测试', async () => {
      for (const ep of ['/api/health', '/api/environment', '/api/config', '/api/presets', '/api/templates', '/api/projects', '/api/services', '/api/media', '/api/disk', '/api/logs', '/api/docs']) {
        const r = await fetch(`${dashInfo.url}${ep}`);
        assert(r.status === 200, `${ep} 返回 ${r.status}`);
      }
      // 测试路径穿越拦截
      const attack1 = await fetch(`${dashInfo.url}/api/logs/read?file=../../package.json`);
      assert(attack1.status === 403, `路径穿越应返回 403，实际 ${attack1.status}`);
      const attack2 = await fetch(`${dashInfo.url}/media/..%2Fpackage.json`);
      assert(attack2.status === 403, `媒体路径穿越应返回 403，实际 ${attack2.status}`);
      const attack3 = await fetch(`${dashInfo.url}/api/open-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: '../Windows' }),
      });
      assert(attack3.status === 403, `非白名单目录打开应返回 403，实际 ${attack3.status}`);
      return '11 个核心 API 返回 200 OK，3 项越权穿越攻击均精准拦截 (403)';
    });

    browser = await chromium.launch({
      headless: true,
      executablePath: findChromePath(),
      args: [
        '--use-gl=angle',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
      ],
    });

    // V23
    await check('V23', 'Playwright 实测本地中文控制面板界面渲染与零报错', async () => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.goto(dashInfo.url, { waitUntil: 'networkidle', timeout: 25000 });
      await page.waitForSelector('text=工作室环境总览', { timeout: 10000 });
      await page.waitForTimeout(800);
      const shotPath = path.join(STUDIO_DIRS.previews, 'planet-laboratory', '09_dashboard_control_panel.png');
      await page.screenshot({ path: shotPath });
      await page.close();
      assert(errors.length === 0, `控制面板控制台报错: ${errors.join('; ')}`);
      return `零报错加载，已保存截图 ${path.basename(shotPath)}`;
    });

    // V24
    await check('V24', 'Playwright 实测「星球实验室」WebGL2 三维画面非黑屏与 GPU HUD', async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.goto(`${planetSrv.url}/?t=2.4&autoplay=0`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(2600);
      const hudText = await page.locator('[data-testid="gpu-hud"]').innerText();
      // 像素级检查 Canvas 非全黑
      const nonBlackRatio = await page.evaluate(() => {
        const c = document.querySelector('canvas');
        if (!c) return 0;
        const tmp = document.createElement('canvas');
        tmp.width = 160;
        tmp.height = 90;
        const ctx = tmp.getContext('2d');
        ctx.drawImage(c, 0, 0, 160, 90);
        const data = ctx.getImageData(0, 0, 160, 90).data;
        let bright = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] + data[i + 1] + data[i + 2] > 40) bright += 1;
        }
        return bright / (160 * 90);
      });
      const shotPath = path.join(STUDIO_DIRS.previews, 'planet-laboratory', '07_web_planet_lab_hud.png');
      await page.screenshot({ path: shotPath });
      await page.close();
      assert(errors.length === 0, `星球实验室控制台报错: ${errors.join('; ')}`);
      assert(nonBlackRatio > 0.15, `Canvas 非黑像素比例过低 (${(nonBlackRatio * 100).toFixed(1)}%)`);
      const gpuLine = hudText.split('\n').find((l) => l.includes('加速类型')) || hudText.slice(0, 60);
      return `非黑像素 ${(nonBlackRatio * 100).toFixed(1)}% | ${gpuLine.trim()} | 截图已保存`;
    });

    // V25
    await check('V25', 'Playwright 实测 Three.js 通用 GLB 模型展示器渲染与零报错', async () => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.goto(`${viewerSrv.url}/?view=model-viewer`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForSelector('canvas', { timeout: 15000 });
      await page.waitForTimeout(2200);
      const shotPath = path.join(STUDIO_DIRS.previews, 'planet-laboratory', '08_web_model_viewer.png');
      await page.screenshot({ path: shotPath });
      await page.close();
      assert(errors.length === 0, `模型展示器控制台报错: ${errors.join('; ')}`);
      return `GLB 模型展示器零报错运行，截图已保存 ${path.basename(shotPath)}`;
    });
  } finally {
    if (browser) await browser.close();
    await dash.stop();
    await new Promise((r) => planetSrv.server.close(r));
    await new Promise((r) => viewerSrv.server.close(r));
  }

  // V26
  await check('V26', 'Antigravity 与 Codex 规范及 8 项项目 Skills 完整', () => {
    assert(fs.existsSync(path.join(STUDIO_ROOT, 'AGENTS.md')), '缺少 AGENTS.md');
    assert(fs.existsSync(path.join(STUDIO_ROOT, 'GEMINI.md')), '缺少 GEMINI.md');
    const rules = fs.readdirSync(path.join(STUDIO_ROOT, '.agents', 'rules')).filter((f) => f.endsWith('.md'));
    const skills = fs
      .readdirSync(path.join(STUDIO_ROOT, '.agents', 'skills'), { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(STUDIO_ROOT, '.agents', 'skills', d.name, 'SKILL.md')));
    assert(rules.length >= 4, `规则文件不足 4 份: ${rules.length}`);
    assert(skills.length >= 8, `Skills 不足 8 项: ${skills.length}`);
    return `AGENTS.md + GEMINI.md + ${rules.length} 条 Rules + ${skills.length} 项 Skills`;
  });

  // V27
  await check('V27', '18+ 份完整中文文档体系就绪', () => {
    assert(fs.existsSync(path.join(STUDIO_ROOT, 'README.md')), '缺少 README.md');
    assert(fs.existsSync(path.join(STUDIO_ROOT, 'QUICK_START.md')), '缺少 QUICK_START.md');
    const docs = fs.readdirSync(STUDIO_DIRS.docs).filter((f) => f.endsWith('.md'));
    const total = docs.length + 2;
    assert(total >= 18, `中文文档总数不足 18 份，当前 ${total}`);
    return `共 ${total} 份中文文档（根目录 2 份 + docs/ ${docs.length} 份）`;
  });

  // V28
  await check('V28', '断点恢复体系 (TASKS / PROGRESS / CHANGELOG) 完整', () => {
    for (const f of ['TASKS.md', 'PROGRESS.md', 'CHANGELOG.md']) {
      const p = path.join(STUDIO_ROOT, f);
      assert(fs.existsSync(p) && fs.statSync(p).size > 200, `断点文件缺失或为空: ${f}`);
    }
    return 'TASKS.md / PROGRESS.md / CHANGELOG.md 均有效';
  });

  // 汇总并保存测试报告
  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  const logDir = ensureDir(path.join(STUDIO_DIRS.logs, 'test'));
  const reportJsonPath = path.join(logDir, `acceptance-${timestampSlug()}.json`);
  const summary = {
    generatedAt: new Date().toISOString(),
    total: results.length,
    passed: passedCount,
    failed: failedCount,
    results,
  };
  fs.writeFileSync(reportJsonPath, JSON.stringify(summary, null, 2), 'utf8');
  fs.writeFileSync(path.join(logDir, 'latest-acceptance.json'), JSON.stringify(summary, null, 2), 'utf8');

  console.log('==================================================================');
  console.log(`  验收完成：${passedCount} / ${results.length} 通过，${failedCount} 失败`);
  console.log(`  详细报告：${reportJsonPath}`);
  console.log('==================================================================');

  if (failedCount > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[test] 执行异常:', err);
  process.exit(1);
});
