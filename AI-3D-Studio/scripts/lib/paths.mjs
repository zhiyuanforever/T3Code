import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 工作室根目录（动态定位，完全兼容中文路径与空格路径）
 */
export const STUDIO_ROOT = path.resolve(__dirname, '..', '..');

export const STUDIO_DIRS = {
  root: STUDIO_ROOT,
  config: path.join(STUDIO_ROOT, 'config'),
  apps: path.join(STUDIO_ROOT, 'apps'),
  packages: path.join(STUDIO_ROOT, 'packages'),
  templates: path.join(STUDIO_ROOT, 'templates'),
  projects: path.join(STUDIO_ROOT, 'projects'),
  blender: path.join(STUDIO_ROOT, 'blender'),
  assets: path.join(STUDIO_ROOT, 'assets'),
  videos: path.join(STUDIO_ROOT, 'videos'),
  renders: path.join(STUDIO_ROOT, 'renders'),
  exports: path.join(STUDIO_ROOT, 'exports'),
  previews: path.join(STUDIO_ROOT, 'previews'),
  scripts: path.join(STUDIO_ROOT, 'scripts'),
  tools: path.join(STUDIO_ROOT, 'tools'),
  tests: path.join(STUDIO_ROOT, 'tests'),
  logs: path.join(STUDIO_ROOT, 'logs'),
  cache: path.join(STUDIO_ROOT, 'cache'),
  docs: path.join(STUDIO_ROOT, 'docs'),
};

/**
 * 将相对路径解析为工作室根目录下的绝对路径
 */
export function resolveStudioPath(...segments) {
  return path.resolve(STUDIO_ROOT, ...segments);
}

/**
 * 校验目标路径是否严格位于工作室根目录之内，防止路径穿越
 */
export function isInsideStudio(targetPath) {
  const resolved = path.resolve(targetPath);
  const rootNormalized = path.resolve(STUDIO_ROOT);
  const rel = path.relative(rootNormalized, resolved);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function assertInsideStudio(targetPath, label = '目标路径') {
  const resolved = path.resolve(targetPath);
  if (!isInsideStudio(resolved)) {
    throw new Error(`安全拦截：${label} (${resolved}) 超出工作室根目录 ${STUDIO_ROOT}`);
  }
  return resolved;
}

/**
 * 递归计算目录字节大小（可选跳过指定目录名）
 */
export function getDirectorySize(dirPath, options = {}) {
  const { skipDirs = new Set() } = options;
  if (!fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(full);
          bytes += stat.size;
          files += 1;
        } catch {
          // ignore transient files
        }
      }
    }
  }
  return { bytes, files };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

export function timestampSlug() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}
