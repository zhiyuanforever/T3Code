import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { STUDIO_DIRS, ensureDir, formatBytes } from './lib/paths.mjs';
import { findBlenderExecutable, getBlenderInfo } from './lib/blender.mjs';

const BLENDER_VERSION = '4.5.0';
const BLENDER_URL = `https://download.blender.org/release/Blender4.5/blender-${BLENDER_VERSION}-windows-x64.zip`;

async function main() {
  const existing = findBlenderExecutable();
  if (existing.found) {
    const info = getBlenderInfo();
    console.log(`[setup-blender] 检测到已有 Blender (${info.source}): ${info.executable}`);
    console.log(`[setup-blender] 版本: ${info.rawVersion}`);
    console.log('[setup-blender] 遵循复用原则，跳过重复下载。');
    return;
  }

  console.log(`[setup-blender] 系统未检测到预装 Blender，将从官方源下载便携版 Blender ${BLENDER_VERSION} LTS...`);
  console.log(`[setup-blender] 官方地址: ${BLENDER_URL}`);

  const cacheDir = ensureDir(path.join(STUDIO_DIRS.cache, 'downloads'));
  const zipPath = path.join(cacheDir, `blender-${BLENDER_VERSION}-windows-x64.zip`);
  const targetDir = ensureDir(path.join(STUDIO_DIRS.tools, 'blender'));

  // 幂等下载：支持断点续传 (-C -)
  if (!fs.existsSync(zipPath) || fs.statSync(zipPath).size < 350 * 1024 * 1024) {
    console.log(`[setup-blender] 正在下载至 ${zipPath} ...`);
    const dl = spawnSync(
      'curl.exe',
      ['-L', '--fail', '--retry', '3', '--retry-delay', '3', '-C', '-', '-o', zipPath, BLENDER_URL],
      { stdio: 'inherit', windowsHide: true },
    );
    if (dl.status !== 0) {
      throw new Error(`Blender 下载失败 (exit=${dl.status})，请检查网络连接后重试。`);
    }
  } else {
    console.log(`[setup-blender] 发现已缓存压缩包 (${formatBytes(fs.statSync(zipPath).size)})，直接解压。`);
  }

  console.log(`[setup-blender] 正在解压至 ${targetDir} ...`);
  // 使用 Windows 自带 tar.exe（比 Expand-Archive 快 5-10 倍且支持 UTF-8）
  const extract = spawnSync('tar.exe', ['-xf', zipPath, '-C', targetDir], {
    stdio: 'inherit',
    windowsHide: true,
  });
  if (extract.status !== 0) {
    throw new Error(`Blender 解压失败 (exit=${extract.status})`);
  }

  // 删除压缩包释放 ~380MB 空间
  try {
    fs.unlinkSync(zipPath);
    console.log('[setup-blender] 已清理下载临时压缩包以节省磁盘空间。');
  } catch {
    // ignore
  }

  const info = getBlenderInfo();
  if (!info.installed) {
    throw new Error('解压完成但未能定位 blender.exe，请检查 tools/blender 目录。');
  }
  console.log(`[setup-blender] Blender 部署成功: ${info.executable}`);
  console.log(`[setup-blender] 验证版本: ${info.rawVersion}`);
}

main().catch((err) => {
  console.error('[setup-blender] 错误:', err.message);
  process.exit(1);
});
