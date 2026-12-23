import fs from 'node:fs';
import path from 'node:path';
import { STUDIO_DIRS, assertInsideStudio, ensureDir, formatBytes, getDirectorySize } from './lib/paths.mjs';

/**
 * 安全缓存清理：
 * 严格白名单：仅清理 cache/ 下的打包与下载临时缓存、以及各子目录的 .vite 缓存。
 * 绝不删除 projects/、videos/、renders/、exports/、previews/、assets/、tools/blender/ 或 node_modules/。
 */
export function cleanStudioCache({ dryRun = false } = {}) {
  const safeTargets = [
    path.join(STUDIO_DIRS.cache, 'remotion-bundle'),
    path.join(STUDIO_DIRS.cache, 'downloads'),
    path.join(STUDIO_DIRS.root, 'node_modules', '.vite'),
  ];

  // 额外检查 cache/ 根下的 *.tmp 文件
  if (fs.existsSync(STUDIO_DIRS.cache)) {
    for (const entry of fs.readdirSync(STUDIO_DIRS.cache, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.tmp')) {
        safeTargets.push(path.join(STUDIO_DIRS.cache, entry.name));
      }
    }
  }

  let freedBytes = 0;
  const removed = [];

  for (const rawTarget of safeTargets) {
    const target = assertInsideStudio(rawTarget, '缓存清理目录');
    if (!fs.existsSync(target)) continue;
    const stat = fs.statSync(target);
    const bytes = stat.isDirectory() ? getDirectorySize(target).bytes : stat.size;
    freedBytes += bytes;
    removed.push({ path: target, bytes, formatted: formatBytes(bytes) });
    if (!dryRun) {
      fs.rmSync(target, { recursive: true, force: true });
    }
  }

  ensureDir(STUDIO_DIRS.cache);
  return {
    dryRun,
    freedBytes,
    freedFormatted: formatBytes(freedBytes),
    removed,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path
      .resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')))
      .toLowerCase();

if (isDirectRun) {
  const dryRun = process.argv.includes('--dry-run');
  const res = cleanStudioCache({ dryRun });
  console.log(
    `[clean-cache] ${dryRun ? '[演练模式] 预计可释放' : '已安全释放'}: ${res.freedFormatted}（受保护目录 projects/videos/renders/assets/tools 未受任何影响）`,
  );
  for (const item of res.removed) {
    console.log(`  - ${item.path} (${item.formatted})`);
  }
}
