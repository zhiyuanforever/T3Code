import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { STUDIO_DIRS, STUDIO_ROOT } from './lib/paths.mjs';

const args = process.argv.slice(2);
const projIdx = args.indexOf('--project');
const portIdx = args.indexOf('--port');
const targetProject = projIdx >= 0 ? args[projIdx + 1] : '';
const customPort = portIdx >= 0 ? args[portIdx + 1] : '';

let targetDir = path.join(STUDIO_DIRS.apps, 'three-studio');
let defaultPort = '4173';

if (targetProject) {
  const candidate = path.join(STUDIO_DIRS.projects, targetProject);
  if (!fs.existsSync(path.join(candidate, 'vite.config.ts')) && !fs.existsSync(path.join(candidate, 'index.html'))) {
    console.error(`[dev] 项目 "${targetProject}" 不含 Web 预览入口 (${candidate})`);
    process.exit(1);
  }
  targetDir = candidate;
  defaultPort = targetProject === 'Planet-Laboratory' ? '4176' : '4178';
}

const port = customPort || defaultPort;
const viteBin = path.join(STUDIO_ROOT, 'node_modules', '.bin', 'vite.cmd');
console.log(`[dev] 启动实时三维预览 (${path.basename(targetDir)}): http://127.0.0.1:${port}`);

const child = spawn(viteBin, ['--host', '127.0.0.1', '--port', String(port)], {
  cwd: targetDir,
  stdio: 'inherit',
  shell: true,
});

child.on('exit', (code) => process.exit(code ?? 0));
