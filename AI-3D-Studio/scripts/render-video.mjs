import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { STUDIO_DIRS, STUDIO_ROOT, ensureDir, resolveStudioPath, timestampSlug } from './lib/paths.mjs';

function loadPresets() {
  const file = path.join(STUDIO_DIRS.config, 'video-presets.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function findLocalBrowserExecutable() {
  const candidates = [
    process.env.REMOTION_BROWSER_EXECUTABLE,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function parseCliArgs(argv) {
  const opts = {
    composition: 'PlanetLaboratory-1080p',
    preset: '',
    entry: '',
    project: 'Planet-Laboratory',
    output: '',
    publicDir: '',
    frames: '',
    stillFrame: null,
    concurrency: 4,
    gl: 'angle',
    durationSec: null,
    propsJson: '{}',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = argv[i + 1];
    switch (token) {
      case '--composition':
      case '-c':
        opts.composition = next;
        i += 1;
        break;
      case '--preset':
      case '-p':
        opts.preset = next;
        i += 1;
        break;
      case '--project':
        opts.project = next;
        i += 1;
        break;
      case '--entry':
        opts.entry = next;
        i += 1;
        break;
      case '--output':
      case '-o':
        opts.output = next;
        i += 1;
        break;
      case '--public-dir':
        opts.publicDir = next;
        i += 1;
        break;
      case '--frames':
        opts.frames = next;
        i += 1;
        break;
      case '--still':
        opts.stillFrame = Number(next);
        i += 1;
        break;
      case '--concurrency':
        opts.concurrency = Math.max(1, Number(next) || 4);
        i += 1;
        break;
      case '--gl':
        opts.gl = next;
        i += 1;
        break;
      case '--duration':
        opts.durationSec = Number(next);
        i += 1;
        break;
      case '--props':
        opts.propsJson = next;
        i += 1;
        break;
      default:
        break;
    }
  }
  return opts;
}

function probeVideoWithFfprobe(filePath) {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 },
  );
  if (res.status !== 0 || !res.stdout) return null;
  try {
    const info = JSON.parse(res.stdout);
    const vStream = (info.streams || []).find((s) => s.codec_type === 'video');
    return {
      codec: vStream?.codec_name || 'unknown',
      width: vStream?.width || 0,
      height: vStream?.height || 0,
      fps: vStream?.avg_frame_rate || vStream?.r_frame_rate || '0',
      pixFmt: vStream?.pix_fmt || 'unknown',
      durationSec: Number(info.format?.duration || 0),
      sizeBytes: Number(info.format?.size || 0),
    };
  } catch {
    return null;
  }
}

export async function renderStudioVideo(opts) {
  const presetsConfig = loadPresets();
  const presetObj = opts.preset ? presetsConfig.presets[opts.preset] : null;
  if (opts.preset && !presetObj) {
    throw new Error(
      `未知视频预设 "${opts.preset}"，可选值：${Object.keys(presetsConfig.presets).join(', ')}`,
    );
  }

  let entryPoint = opts.entry
    ? resolveStudioPath(opts.entry)
    : path.join(STUDIO_DIRS.apps, 'remotion-studio', 'src', 'index.ts');

  if (!opts.entry && opts.project && opts.project !== 'Planet-Laboratory') {
    const projEntry = path.join(STUDIO_DIRS.projects, opts.project, 'src', 'remotion', 'index.ts');
    if (fs.existsSync(projEntry)) entryPoint = projEntry;
  }

  if (!fs.existsSync(entryPoint)) {
    throw new Error(`找不到 Remotion 入口文件: ${entryPoint}`);
  }

  const publicDir = opts.publicDir
    ? resolveStudioPath(opts.publicDir)
    : fs.existsSync(path.join(STUDIO_DIRS.projects, opts.project || 'Planet-Laboratory', 'public'))
      ? path.join(STUDIO_DIRS.projects, opts.project || 'Planet-Laboratory', 'public')
      : path.join(STUDIO_DIRS.apps, 'remotion-studio', 'public');

  const isStill = opts.stillFrame !== null && !Number.isNaN(opts.stillFrame);
  const defaultExt = isStill ? '.png' : '.mp4';
  const defaultDir = isStill ? STUDIO_DIRS.previews : STUDIO_DIRS.videos;
  const outputPath = opts.output
    ? resolveStudioPath(opts.output)
    : path.join(
        defaultDir,
        `${opts.composition.toLowerCase()}${opts.preset ? `-${opts.preset}` : ''}${defaultExt}`,
      );
  ensureDir(path.dirname(outputPath));

  const logDir = ensureDir(path.join(STUDIO_DIRS.logs, 'render'));
  const logFile = path.join(logDir, `remotion-${timestampSlug()}.log`);
  const log = (line) => {
    const formatted = `[render-video] ${line}`;
    console.log(formatted);
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${formatted}\n`, 'utf8');
  };

  const browserExecutable = findLocalBrowserExecutable();
  if (!browserExecutable) {
    log('未找到系统 Chrome/Edge，正在检查 Remotion 本地浏览器...');
    await ensureBrowser();
  } else {
    log(`复用本地浏览器: ${browserExecutable} (GL=${opts.gl})`);
  }

  const startedAt = Date.now();
  log(`正在打包 Remotion 工程: ${entryPoint}`);
  log(`静态资源目录 (publicDir): ${publicDir}`);

  const bundleDir = path.join(STUDIO_DIRS.cache, 'remotion-bundle');
  const serveUrl = await bundle({
    entryPoint,
    publicDir,
    outDir: bundleDir,
    webpackOverride: (currentConfig) => ({
      ...currentConfig,
      resolve: {
        ...currentConfig.resolve,
        alias: {
          ...(currentConfig.resolve?.alias || {}),
          '@ai3d/shared': path.join(STUDIO_ROOT, 'packages/shared/src/index.ts'),
          '@ai3d/animation-engine': path.join(STUDIO_ROOT, 'packages/animation-engine/src/index.ts'),
          '@ai3d/three-components': path.join(STUDIO_ROOT, 'packages/three-components/src/index.ts'),
          '@ai3d/video-components': path.join(STUDIO_ROOT, 'packages/video-components/src/index.tsx'),
          '@ai3d/utilities': path.join(STUDIO_ROOT, 'packages/utilities/src/index.ts'),
        },
      },
    }),
  });

  const inputProps = JSON.parse(opts.propsJson || '{}');
  const chromiumOptions = {
    gl: opts.gl,
    enableMultiProcessOnLinux: false,
  };

  let composition = await selectComposition({
    serveUrl,
    id: opts.composition,
    inputProps,
    browserExecutable: browserExecutable || undefined,
    chromiumOptions,
  });

  // 如指定了 8 套视频预设，覆盖目标分辨率与帧率并保持时长一致
  if (presetObj) {
    const baseDurationSec =
      opts.durationSec ?? Math.max(1, Math.round(composition.durationInFrames / composition.fps));
    composition = {
      ...composition,
      width: presetObj.width,
      height: presetObj.height,
      fps: presetObj.fps,
      durationInFrames: Math.round(baseDurationSec * presetObj.fps),
    };
  } else if (opts.durationSec) {
    composition = {
      ...composition,
      durationInFrames: Math.round(opts.durationSec * composition.fps),
    };
  }

  log(
    `目标合成: ${composition.id} | ${composition.width}x${composition.height} @ ${composition.fps}FPS | 总帧数=${composition.durationInFrames}`,
  );

  if (isStill) {
    await renderStill({
      composition,
      serveUrl,
      output: outputPath,
      frame: opts.stillFrame,
      inputProps,
      browserExecutable: browserExecutable || undefined,
      chromiumOptions,
      imageFormat: 'png',
    });
    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);
    log(`单帧静图渲染完成: ${outputPath} (耗时 ${elapsed}s)`);
    return { outputPath, logFile, elapsedSec: Number(elapsed) };
  }

  let frameRange = null;
  if (opts.frames) {
    const m = opts.frames.match(/^(\d+)-(\d+)$/);
    if (!m) throw new Error(`无效帧范围 "${opts.frames}"，格式示例: 0-29`);
    frameRange = [Number(m[1]), Number(m[2])];
  }

  let lastLoggedPct = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: presetObj?.codec || 'h264',
    crf: presetObj?.crf ?? 18,
    pixelFormat: presetObj?.pixelFormat || 'yuv420p',
    outputLocation: outputPath,
    inputProps,
    frameRange: frameRange || undefined,
    concurrency: opts.concurrency,
    browserExecutable: browserExecutable || undefined,
    chromiumOptions,
    timeoutInMilliseconds: 90000,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastLoggedPct + 10 || pct === 100) {
        lastLoggedPct = pct;
        log(`渲染进度 ${pct}% (已渲染 ${renderedFrames} 帧 / 已编码 ${encodedFrames} 帧)`);
      }
    },
  });

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2);
  const probe = probeVideoWithFfprobe(outputPath);
  log(`视频渲染完成: ${outputPath} (耗时 ${elapsed}s)`);
  if (probe) {
    log(
      `FFprobe 校验: codec=${probe.codec}, ${probe.width}x${probe.height}, fps=${probe.fps}, pix_fmt=${probe.pixFmt}, duration=${probe.durationSec.toFixed(2)}s, size=${(probe.sizeBytes / 1024 / 1024).toFixed(2)} MB`,
    );
  }
  return { outputPath, logFile, elapsedSec: Number(elapsed), probe };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path
      .resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')))
      .toLowerCase();

if (isDirectRun) {
  const opts = parseCliArgs(process.argv.slice(2));
  renderStudioVideo(opts).catch((err) => {
    console.error('[render-video] 渲染失败:', err.message);
    process.exit(1);
  });
}
