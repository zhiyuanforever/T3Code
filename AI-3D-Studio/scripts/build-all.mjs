import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { STUDIO_DIRS, STUDIO_ROOT, ensureDir, timestampSlug } from './lib/paths.mjs';

const logDir = ensureDir(path.join(STUDIO_DIRS.logs, 'build'));
const logFile = path.join(logDir, `build-${timestampSlug()}.log`);

function runStep(label, cmd, args, cwd) {
  console.log(`[build] 开始: ${label}`);
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    shell: true,
    windowsHide: true,
  });
  const block = `\n=== ${label} (exit=${res.status}) ===\n${res.stdout || ''}\n${res.stderr || ''}\n`;
  fs.appendFileSync(logFile, block, 'utf8');
  if (res.status !== 0) {
    console.error(`[build] 失败: ${label}\n${res.stdout || ''}\n${res.stderr || ''}`);
    process.exit(res.status || 1);
  }
  console.log(`[build] 通过: ${label}`);
}

const tscBin = path.join(STUDIO_ROOT, 'node_modules', '.bin', 'tsc.cmd');
const viteBin = path.join(STUDIO_ROOT, 'node_modules', '.bin', 'vite.cmd');

runStep('TypeScript 全量类型检查 (tsc --noEmit)', `"${tscBin}"`, ['--noEmit'], STUDIO_ROOT);
runStep('构建 Three.js 实时预览工作台 (apps/three-studio)', `"${viteBin}"`, ['build'], path.join(STUDIO_DIRS.apps, 'three-studio'));
runStep('构建基准作品「星球实验室」(projects/Planet-Laboratory)', `"${viteBin}"`, ['build'], path.join(STUDIO_DIRS.projects, 'Planet-Laboratory'));

if (fs.existsSync(path.join(STUDIO_DIRS.apps, 'dashboard', 'vite.config.ts'))) {
  runStep('构建本地中文控制面板 (apps/dashboard)', `"${viteBin}"`, ['build'], path.join(STUDIO_DIRS.apps, 'dashboard'));
}

console.log(`[build] 全部构建任务成功完成！日志: ${logFile}`);
