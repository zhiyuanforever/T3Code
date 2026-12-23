import path from 'node:path';
import { STUDIO_DIRS, STUDIO_ROOT, formatBytes, getDirectorySize } from './lib/paths.mjs';

export function collectDiskUsage() {
  const buckets = [
    { key: 'node_modules', label: '共享依赖 (node_modules)', dir: path.join(STUDIO_ROOT, 'node_modules') },
    { key: 'tools', label: '本地便携工具 (tools/blender)', dir: STUDIO_DIRS.tools },
    { key: 'projects', label: '三维作品项目 (projects)', dir: STUDIO_DIRS.projects },
    { key: 'videos', label: '成品视频输出 (videos)', dir: STUDIO_DIRS.videos },
    { key: 'renders', label: 'Blender 渲染图 (renders)', dir: STUDIO_DIRS.renders },
    { key: 'previews', label: '预览与验收截图 (previews)', dir: STUDIO_DIRS.previews },
    { key: 'exports', label: '导出三维模型 (exports)', dir: STUDIO_DIRS.exports },
    { key: 'assets', label: '共享资产库 (assets)', dir: STUDIO_DIRS.assets },
    { key: 'cache', label: '临时缓存 (cache，可安全清理)', dir: STUDIO_DIRS.cache },
    { key: 'logs', label: '运行日志 (logs)', dir: STUDIO_DIRS.logs },
    { key: 'docs', label: '中文文档 (docs)', dir: STUDIO_DIRS.docs },
  ];

  let totalBytes = 0;
  let totalFiles = 0;
  const items = buckets.map((b) => {
    const stat = getDirectorySize(b.dir);
    totalBytes += stat.bytes;
    totalFiles += stat.files;
    return {
      key: b.key,
      label: b.label,
      path: b.dir,
      bytes: stat.bytes,
      formatted: formatBytes(stat.bytes),
      files: stat.files,
      cleanable: b.key === 'cache',
    };
  });

  return {
    studioRoot: STUDIO_ROOT,
    totalBytes,
    totalFormatted: formatBytes(totalBytes),
    totalFiles,
    items,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path
      .resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')))
      .toLowerCase();

if (isDirectRun) {
  const report = collectDiskUsage();
  console.log('======================================================');
  console.log('  AI-3D-Studio 磁盘空间占用统计');
  console.log('======================================================');
  for (const item of report.items) {
    console.log(
      `${item.label.padEnd(32)} ${item.formatted.padStart(12)}  (${item.files} 文件)`,
    );
  }
  console.log('------------------------------------------------------');
  console.log(`工作室总计: ${report.totalFormatted} (${report.totalFiles} 文件)`);
}
