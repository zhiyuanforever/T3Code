import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { STUDIO_DIRS, formatBytes } from './lib/paths.mjs';

function walkFiles(dir, exts) {
  const found = [];
  if (!fs.existsSync(dir)) return found;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (exts.includes(ext)) {
          const st = fs.statSync(full);
          found.push({ path: full, name: entry.name, size: st.size, mtimeMs: st.mtimeMs });
        }
      }
    }
  }
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

export function findLatestOutputs() {
  const videos = walkFiles(STUDIO_DIRS.videos, ['.mp4', '.webm', '.mov']);
  const renders = walkFiles(STUDIO_DIRS.renders, ['.png', '.jpg', '.jpeg', '.webp']);
  const previews = walkFiles(STUDIO_DIRS.previews, ['.png', '.jpg', '.jpeg', '.webp']);
  const exportsList = walkFiles(STUDIO_DIRS.exports, ['.glb', '.gltf', '.obj', '.stl']);
  return {
    latestVideo: videos[0] || null,
    latestRender: renders[0] || null,
    latestPreview: previews[0] || null,
    latestExport: exportsList[0] || null,
    videos,
    renders,
    previews,
    exports: exportsList,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path
      .resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')))
      .toLowerCase();

if (isDirectRun) {
  const printOnly = process.argv.includes('--print-only') || process.env.AI3D_NONINTERACTIVE === '1';
  const latest = findLatestOutputs();
  const target = latest.latestVideo || latest.latestRender || latest.latestPreview || latest.latestExport;
  if (!target) {
    console.log('[open-latest] 暂未找到已渲染的视频或图片输出。');
    process.exit(0);
  }
  console.log(`[open-latest] 最新成果: ${target.path} (${formatBytes(target.size)})`);
  if (!printOnly && process.platform === 'win32') {
    spawn('explorer.exe', ['/select,', target.path], { detached: true, stdio: 'ignore' }).unref();
  }
}
