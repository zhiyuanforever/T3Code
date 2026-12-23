import fs from 'node:fs';
import path from 'node:path';
import { STUDIO_DIRS, assertInsideStudio, ensureDir } from './lib/paths.mjs';

export function listTemplates() {
  if (!fs.existsSync(STUDIO_DIRS.templates)) return [];
  const entries = fs.readdirSync(STUDIO_DIRS.templates, { withFileTypes: true });
  const list = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const metaPath = path.join(STUDIO_DIRS.templates, e.name, 'template.json');
    if (fs.existsSync(metaPath)) {
      list.push(JSON.parse(fs.readFileSync(metaPath, 'utf8')));
    }
  }
  return list.sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
}

function sanitizeFolderName(name) {
  const noCtrl = Array.from(String(name || ''))
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join('');
  const cleaned = noCtrl
    .trim()
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) throw new Error('项目名称不能为空，且不可包含非法路径字符');
  if (cleaned === '.' || cleaned === '..') throw new Error('非法项目名称');
  return cleaned;
}

function toProjectId(name) {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return ascii || `project-${Date.now()}`;
}

function copyTemplateRecursive(srcDir, dstDir, replacements) {
  ensureDir(dstDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === 'template.json') continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyTemplateRecursive(srcPath, dstPath, replacements);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      const isText = ['.ts', '.tsx', '.js', '.mjs', '.json', '.html', '.css', '.md', '.py', '.txt'].includes(ext);
      if (isText) {
        let text = fs.readFileSync(srcPath, 'utf8');
        for (const [k, v] of Object.entries(replacements)) {
          text = text.split(k).join(v);
        }
        fs.writeFileSync(dstPath, text, 'utf8');
      } else {
        fs.copyFileSync(srcPath, dstPath);
      }
    }
  }
}

export function createStudioProject({ name, displayName, template = 'three-basic', description = '' }) {
  const folderName = sanitizeFolderName(name);
  const templateDir = assertInsideStudio(path.join(STUDIO_DIRS.templates, template), '模板目录');
  if (!fs.existsSync(path.join(templateDir, 'template.json'))) {
    const valid = listTemplates()
      .map((t) => t.id)
      .join(', ');
    throw new Error(`模板 "${template}" 不存在。可用模板: ${valid}`);
  }

  const targetDir = assertInsideStudio(path.join(STUDIO_DIRS.projects, folderName), '新项目目录');
  if (fs.existsSync(targetDir)) {
    throw new Error(`项目目录已存在: ${targetDir}`);
  }

  const tplMeta = JSON.parse(fs.readFileSync(path.join(templateDir, 'template.json'), 'utf8'));
  const projectId = toProjectId(folderName);
  const now = new Date().toISOString();
  const title = displayName || folderName;

  copyTemplateRecursive(templateDir, targetDir, {
    '{{PROJECT_NAME}}': folderName,
    '{{PROJECT_ID}}': projectId,
    '{{DISPLAY_NAME}}': title,
    '{{CREATED_AT}}': now,
  });

  // 为需要默认模型的模板自动准备示例 GLB（零重复下载、直接复用 assets/models）
  if (['three-interactive', 'full-pipeline'].includes(template)) {
    const srcGlb = path.join(STUDIO_DIRS.assets, 'models', 'orbital_station.glb');
    if (fs.existsSync(srcGlb)) {
      const dstGlb = path.join(targetDir, 'public', 'models', 'asset.glb');
      ensureDir(path.dirname(dstGlb));
      fs.copyFileSync(srcGlb, dstGlb);
    }
  }

  const projectMeta = {
    id: projectId,
    name: folderName,
    displayName: title,
    template: tplMeta.id,
    workflowMode: tplMeta.workflowMode,
    createdAt: now,
    updatedAt: now,
    description: description || `基于「${tplMeta.name}」创建的三维创作项目`,
    hasWebApp: Boolean(tplMeta.hasWebApp),
    hasRemotion: Boolean(tplMeta.hasRemotion),
    hasBlender: Boolean(tplMeta.hasBlender),
    reusesRootNodeModules: true,
  };

  fs.writeFileSync(
    path.join(targetDir, 'project.json'),
    JSON.stringify(projectMeta, null, 2),
    'utf8',
  );

  return { targetDir, meta: projectMeta };
}

function parseCli(argv) {
  const opts = { name: '', displayName: '', template: 'three-basic', description: '', list: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--list' || a === '-l') opts.list = true;
    else if (a === '--name' || a === '-n') {
      opts.name = argv[i + 1] || '';
      i += 1;
    } else if (a === '--display-name') {
      opts.displayName = argv[i + 1] || '';
      i += 1;
    } else if (a === '--template' || a === '-t') {
      opts.template = argv[i + 1] || 'three-basic';
      i += 1;
    } else if (a === '--desc') {
      opts.description = argv[i + 1] || '';
      i += 1;
    } else if (!a.startsWith('-') && !opts.name) {
      opts.name = a;
    }
  }
  return opts;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path
      .resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')))
      .toLowerCase();

if (isDirectRun) {
  const opts = parseCli(process.argv.slice(2));
  if (opts.list || !opts.name) {
    console.log('AI-3D-Studio 可用模板列表（创建项目时自动复用根目录 node_modules，无需重复安装依赖）：\n');
    for (const t of listTemplates()) {
      console.log(`  [${t.code}] ${t.id.padEnd(18)} - ${t.name}`);
    }
    if (!opts.name && !opts.list) {
      console.log('\n用法示例:');
      console.log('  npm run create-project -- --name MyScene --template three-basic --display-name "我的三维场景"');
    }
    process.exit(0);
  }
  try {
    const res = createStudioProject(opts);
    console.log(`[create-project] 项目创建成功: ${res.targetDir}`);
    console.log(`[create-project] 模板: ${res.meta.template} | 复用根依赖: 是（无需再次 npm install）`);
  } catch (err) {
    console.error('[create-project] 创建失败:', err.message);
    process.exit(1);
  }
}
