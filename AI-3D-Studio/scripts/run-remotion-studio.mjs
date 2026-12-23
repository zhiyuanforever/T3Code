import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { STUDIO_DIRS, STUDIO_ROOT, ensureDir } from './lib/paths.mjs';

// 同步空间站 GLB 到 remotion-studio/public，确保 Studio 直接可视化打开
const srcGlb = path.join(STUDIO_DIRS.assets, 'models', 'orbital_station.glb');
const dstGlb = path.join(STUDIO_DIRS.apps, 'remotion-studio', 'public', 'models', 'orbital_station.glb');
if (fs.existsSync(srcGlb)) {
  ensureDir(path.dirname(dstGlb));
  fs.copyFileSync(srcGlb, dstGlb);
}

const portArgIdx = process.argv.indexOf('--port');
const port = portArgIdx >= 0 ? process.argv[portArgIdx + 1] : '4175';

const remotionBin = path.join(STUDIO_ROOT, 'node_modules', '.bin', 'remotion.cmd');
console.log(`[remotion-studio] 正在启动 Remotion Studio: http://127.0.0.1:${port}`);

const child = spawn(
  remotionBin,
  ['studio', 'src/index.ts', '--port', String(port)],
  {
    cwd: path.join(STUDIO_DIRS.apps, 'remotion-studio'),
    stdio: 'inherit',
    shell: true,
  },
);

child.on('exit', (code) => process.exit(code ?? 0));
