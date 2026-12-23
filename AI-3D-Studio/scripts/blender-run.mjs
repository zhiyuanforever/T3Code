import fs from 'node:fs';
import path from 'node:path';
import { STUDIO_DIRS, resolveStudioPath, ensureDir } from './lib/paths.mjs';
import { runBlenderScript, getBlenderInfo } from './lib/blender.mjs';

function parseCliArgs(argv) {
  const opts = {
    mode: 'script',
    project: '',
    script: '',
    blend: '',
    output: '',
    engine: 'CYCLES',
    width: 1920,
    height: 1080,
    fps: 30,
    frameStart: 1,
    frameEnd: 1,
    samples: 48,
    seed: 42,
    extra: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      opts.extra = argv.slice(i + 1);
      break;
    }
    const next = argv[i + 1];
    switch (token) {
      case '--mode':
        opts.mode = next;
        i += 1;
        break;
      case '--project':
        opts.project = next;
        i += 1;
        break;
      case '--script':
        opts.script = next;
        i += 1;
        break;
      case '--blend':
        opts.blend = next;
        i += 1;
        break;
      case '--output':
        opts.output = next;
        i += 1;
        break;
      case '--engine':
        opts.engine = next;
        i += 1;
        break;
      case '--width':
        opts.width = Number(next);
        i += 1;
        break;
      case '--height':
        opts.height = Number(next);
        i += 1;
        break;
      case '--fps':
        opts.fps = Number(next);
        i += 1;
        break;
      case '--frame-start':
        opts.frameStart = Number(next);
        i += 1;
        break;
      case '--frame-end':
        opts.frameEnd = Number(next);
        i += 1;
        break;
      case '--samples':
        opts.samples = Number(next);
        i += 1;
        break;
      case '--seed':
        opts.seed = Number(next);
        i += 1;
        break;
      default:
        opts.extra.push(token);
        break;
    }
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const info = getBlenderInfo();
  if (!info.installed) {
    console.error('[blender-run] 未检测到 Blender，请先运行 npm run setup:blender');
    process.exit(1);
  }

  let scriptPath = opts.script ? resolveStudioPath(opts.script) : '';
  let blendFile = opts.blend ? resolveStudioPath(opts.blend) : null;
  let scriptArgs = [...opts.extra];

  if (!scriptPath) {
    if (opts.mode === 'model') {
      const targetProject = opts.project || 'Planet-Laboratory';
      const candidate = path.join(STUDIO_DIRS.projects, targetProject, 'blender', 'build_station.py');
      const fallback = path.join(STUDIO_DIRS.blender, 'scripts', 'smoke_render_test.py');
      scriptPath = fs.existsSync(candidate) ? candidate : fallback;
      if (scriptPath === fallback && !scriptArgs.includes('--out-dir')) {
        scriptArgs.push('--out-dir', path.join(STUDIO_DIRS.renders, 'smoke-test'));
      }
    } else if (opts.mode === 'render') {
      scriptPath = path.join(STUDIO_DIRS.blender, 'scripts', 'render_blend.py');
      if (!blendFile) {
        const defaultBlend = path.join(
          STUDIO_DIRS.projects,
          opts.project || 'Planet-Laboratory',
          'blender',
          'planet_laboratory_station.blend',
        );
        if (fs.existsSync(defaultBlend)) {
          blendFile = defaultBlend;
        }
      }
      const outPath = opts.output
        ? resolveStudioPath(opts.output)
        : path.join(STUDIO_DIRS.renders, opts.project || 'blender-render', 'render_####.png');
      ensureDir(path.dirname(outPath));
      scriptArgs.push(
        '--output',
        outPath,
        '--engine',
        opts.engine,
        '--width',
        String(opts.width),
        '--height',
        String(opts.height),
        '--fps',
        String(opts.fps),
        '--frame-start',
        String(opts.frameStart),
        '--frame-end',
        String(opts.frameEnd),
        '--samples',
        String(opts.samples),
        '--seed',
        String(opts.seed),
      );
    } else {
      console.error('[blender-run] 请通过 --script 指定 Python 脚本，或使用 --mode model|render');
      process.exit(2);
    }
  }

  console.log(`[blender-run] Blender ${info.version} (${info.source})`);
  console.log(`[blender-run] 脚本: ${scriptPath}`);
  if (blendFile) console.log(`[blender-run] 工程: ${blendFile}`);

  const result = await runBlenderScript({
    scriptPath,
    blendFile,
    scriptArgs,
    logPrefix: `blender-${opts.mode}`,
    onStdout: (chunk) => process.stdout.write(chunk),
    onStderr: (chunk) => process.stderr.write(chunk),
  });

  console.log(`[blender-run] 执行完成，耗时 ${(result.durationMs / 1000).toFixed(2)}s，日志: ${result.logFile}`);
}

main().catch((err) => {
  console.error('[blender-run] 失败:', err.message);
  process.exit(1);
});
