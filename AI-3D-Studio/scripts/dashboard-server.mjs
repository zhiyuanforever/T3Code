import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  STUDIO_DIRS,
  STUDIO_ROOT,
  assertInsideStudio,
  formatBytes,
  isInsideStudio,
  timestampSlug,
} from './lib/paths.mjs';
import { runDoctor } from './doctor.mjs';
import { createStudioProject, listTemplates } from './create-project.mjs';
import { collectDiskUsage } from './disk-usage.mjs';
import { cleanStudioCache } from './clean-cache.mjs';
import { findLatestOutputs } from './open-latest.mjs';
import { getBlenderInfo, runBlenderScript } from './lib/blender.mjs';

const MEDIA_ALLOWED_ROOTS = new Set(['videos', 'renders', 'previews', 'exports', 'assets']);
const OPEN_ALLOWED_ROOTS = new Set([
  'videos',
  'renders',
  'previews',
  'exports',
  'assets',
  'projects',
  'logs',
  'docs',
  'blender',
  'templates',
]);

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.obj': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('无效 JSON 请求体'));
      }
    });
    req.on('error', reject);
  });
}

function listProjects() {
  if (!fs.existsSync(STUDIO_DIRS.projects)) return [];
  const items = [];
  for (const entry of fs.readdirSync(STUDIO_DIRS.projects, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const projDir = path.join(STUDIO_DIRS.projects, entry.name);
    const metaPath = path.join(projDir, 'project.json');
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        items.push({ ...meta, path: projDir });
        continue;
      } catch {
        // fallback below
      }
    }
    items.push({
      id: entry.name.toLowerCase(),
      name: entry.name,
      displayName: entry.name,
      template: 'custom',
      workflowMode: 'three-realtime',
      createdAt: fs.statSync(projDir).birthtime.toISOString(),
      updatedAt: fs.statSync(projDir).mtime.toISOString(),
      hasWebApp: fs.existsSync(path.join(projDir, 'index.html')),
      hasRemotion: fs.existsSync(path.join(projDir, 'src', 'remotion', 'index.ts')),
      hasBlender: fs.existsSync(path.join(projDir, 'blender')),
      path: projDir,
    });
  }
  return items.sort((a, b) => (a.name === 'Planet-Laboratory' ? -1 : a.name.localeCompare(b.name)));
}

function listLogs() {
  const result = [];
  if (!fs.existsSync(STUDIO_DIRS.logs)) return result;
  for (const sub of ['install', 'build', 'render', 'test']) {
    const dir = path.join(STUDIO_DIRS.logs, sub);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const full = path.join(dir, entry.name);
      const st = fs.statSync(full);
      result.push({
        category: sub,
        name: entry.name,
        relPath: `${sub}/${entry.name}`,
        size: st.size,
        formattedSize: formatBytes(st.size),
        mtimeMs: st.mtimeMs,
      });
    }
  }
  return result.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 80);
}

function listDocs() {
  const docs = [];
  for (const rootFile of ['README.md', 'QUICK_START.md', 'TASKS.md', 'PROGRESS.md', 'CHANGELOG.md']) {
    const full = path.join(STUDIO_ROOT, rootFile);
    if (fs.existsSync(full)) {
      docs.push({ name: rootFile, relPath: rootFile, category: '根目录' });
    }
  }
  if (fs.existsSync(STUDIO_DIRS.docs)) {
    for (const entry of fs.readdirSync(STUDIO_DIRS.docs, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        docs.push({ name: entry.name, relPath: `docs/${entry.name}`, category: 'docs' });
      }
    }
  }
  return docs;
}

function resolveWhitelistedPath(relPath, allowedTopDirs) {
  const cleaned = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const topDir = cleaned.split('/')[0];
  if (!allowedTopDirs.has(topDir)) {
    throw new Error(`访问被拒绝：目录 "${topDir}" 不在白名单内`);
  }
  const full = path.resolve(STUDIO_ROOT, cleaned);
  if (!isInsideStudio(full)) {
    throw new Error('访问被拒绝：检测到路径穿越');
  }
  return full;
}

function streamMediaFile(req, res, fullPath) {
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const stat = fs.statSync(fullPath);
  const ext = path.extname(fullPath).toLowerCase();
  const mime = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': mime,
    'Accept-Ranges': 'bytes',
  });
  fs.createReadStream(fullPath).pipe(res);
}

export function createDashboardServer({ host = '127.0.0.1', port = 4170 } = {}) {
  const tasks = new Map();
  const managedServices = new Map();

  const SERVICE_SPECS = {
    'three-studio': {
      id: 'three-studio',
      name: 'Three.js 实时预览与模型展示器',
      port: 4173,
      url: 'http://127.0.0.1:4173',
      cmd: process.execPath,
      args: [path.join(STUDIO_DIRS.scripts, 'dev.mjs'), '--port', '4173'],
    },
    'planet-laboratory': {
      id: 'planet-laboratory',
      name: '星球实验室（基准交互网页）',
      port: 4176,
      url: 'http://127.0.0.1:4176',
      cmd: process.execPath,
      args: [path.join(STUDIO_DIRS.scripts, 'dev.mjs'), '--project', 'Planet-Laboratory', '--port', '4176'],
    },
    'remotion-studio': {
      id: 'remotion-studio',
      name: 'Remotion 可视化视频工作台',
      port: 4175,
      url: 'http://127.0.0.1:4175',
      cmd: process.execPath,
      args: [path.join(STUDIO_DIRS.scripts, 'run-remotion-studio.mjs'), '--port', '4175'],
    },
  };

  function spawnBackgroundTask(type, title, cmd, args) {
    const id = `task-${timestampSlug()}-${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      type,
      title,
      status: 'running',
      startedAt: new Date().toISOString(),
      finishedAt: null,
      exitCode: null,
      logs: [],
      child: null,
    };

    const child = spawn(cmd, args, {
      cwd: STUDIO_ROOT,
      windowsHide: true,
      env: { ...process.env, AI3D_NONINTERACTIVE: '1' },
    });
    record.child = child;

    const pushLog = (text) => {
      const lines = String(text).split(/\r?\n/).filter(Boolean);
      for (const line of lines) {
        record.logs.push(line);
        if (record.logs.length > 250) record.logs.shift();
      }
    };

    child.stdout?.on('data', (d) => pushLog(d.toString('utf8')));
    child.stderr?.on('data', (d) => pushLog(`[ERR] ${d.toString('utf8')}`));
    child.on('close', (code) => {
      record.status = code === 0 ? 'completed' : 'failed';
      record.exitCode = code;
      record.finishedAt = new Date().toISOString();
      record.child = null;
    });
    child.on('error', (err) => {
      pushLog(`[SPAWN ERROR] ${err.message}`);
      record.status = 'failed';
      record.finishedAt = new Date().toISOString();
      record.child = null;
    });

    tasks.set(id, record);
    return sanitizeTask(record);
  }

  function sanitizeTask(t) {
    return {
      id: t.id,
      type: t.type,
      title: t.title,
      status: t.status,
      startedAt: t.startedAt,
      finishedAt: t.finishedAt,
      exitCode: t.exitCode,
      logs: t.logs,
    };
  }

  function getServicesSnapshot() {
    return Object.values(SERVICE_SPECS).map((spec) => {
      const proc = managedServices.get(spec.id);
      const running = Boolean(proc && proc.exitCode === null && !proc.killed);
      return {
        id: spec.id,
        name: spec.name,
        port: spec.port,
        url: spec.url,
        status: running ? 'running' : 'stopped',
        pid: running ? proc.pid : null,
      };
    });
  }

  const distDir = path.join(STUDIO_DIRS.apps, 'dashboard', 'dist');

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${host}:${port}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    try {
      // 允许本地 Vite 开发模式 4171 访问 4170 API
      res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4171');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      // 1. 健康检查
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          host,
          port,
          studioRoot: STUDIO_ROOT,
          uptimeSec: Math.round(process.uptime()),
          blender: getBlenderInfo(),
        });
      }

      // 2. 环境报告
      if (req.method === 'GET' && pathname === '/api/environment') {
        const envPath = path.join(STUDIO_DIRS.config, 'environment.json');
        if (fs.existsSync(envPath)) {
          return sendJson(res, 200, JSON.parse(fs.readFileSync(envPath, 'utf8')));
        }
        const report = await runDoctor({ writeFiles: true, silent: true });
        return sendJson(res, 200, report);
      }

      if (req.method === 'POST' && pathname === '/api/environment/doctor') {
        const report = await runDoctor({ writeFiles: true, silent: true });
        return sendJson(res, 200, { ok: true, report });
      }

      if (req.method === 'POST' && pathname === '/api/blender/probe') {
        const outJson = path.join(STUDIO_DIRS.cache, 'blender-devices.json');
        await runBlenderScript({
          scriptPath: path.join(STUDIO_DIRS.blender, 'scripts', 'detect_devices.py'),
          scriptArgs: ['--output', outJson],
          logPrefix: 'dashboard-blender-probe',
        });
        const devices = fs.existsSync(outJson) ? JSON.parse(fs.readFileSync(outJson, 'utf8')) : null;
        return sendJson(res, 200, { ok: true, blender: getBlenderInfo(), devices });
      }

      // 3. 工作室配置与预设
      if (req.method === 'GET' && pathname === '/api/config') {
        const cfg = JSON.parse(fs.readFileSync(path.join(STUDIO_DIRS.config, 'studio.config.json'), 'utf8'));
        return sendJson(res, 200, cfg);
      }

      if (req.method === 'POST' && pathname === '/api/config') {
        const body = await readBodyJson(req);
        const cfgPath = path.join(STUDIO_DIRS.config, 'studio.config.json');
        const current = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (body.defaults && typeof body.defaults === 'object') {
          current.defaults = { ...current.defaults, ...body.defaults };
        }
        fs.writeFileSync(cfgPath, JSON.stringify(current, null, 2), 'utf8');
        return sendJson(res, 200, { ok: true, config: current });
      }

      if (req.method === 'GET' && pathname === '/api/presets') {
        const presets = JSON.parse(
          fs.readFileSync(path.join(STUDIO_DIRS.config, 'video-presets.json'), 'utf8'),
        );
        return sendJson(res, 200, presets);
      }

      // 4. 模板与项目管理
      if (req.method === 'GET' && pathname === '/api/templates') {
        return sendJson(res, 200, { templates: listTemplates() });
      }

      if (req.method === 'GET' && pathname === '/api/projects') {
        return sendJson(res, 200, { projects: listProjects() });
      }

      if (req.method === 'POST' && pathname === '/api/projects/create') {
        const body = await readBodyJson(req);
        const created = createStudioProject({
          name: body.name,
          displayName: body.displayName,
          template: body.template || 'three-basic',
          description: body.description || '',
        });
        return sendJson(res, 201, { ok: true, project: created.meta, targetDir: created.targetDir });
      }

      // 5. 本地预览服务进程管理
      if (req.method === 'GET' && pathname === '/api/services') {
        return sendJson(res, 200, { services: getServicesSnapshot() });
      }

      if (req.method === 'POST' && pathname === '/api/services/start') {
        const body = await readBodyJson(req);
        const spec = SERVICE_SPECS[body.id];
        if (!spec) return sendJson(res, 400, { ok: false, error: '未知服务 ID' });
        const existing = managedServices.get(spec.id);
        if (existing && existing.exitCode === null && !existing.killed) {
          return sendJson(res, 200, { ok: true, alreadyRunning: true, services: getServicesSnapshot() });
        }
        const child = spawn(spec.cmd, spec.args, { cwd: STUDIO_ROOT, windowsHide: true });
        managedServices.set(spec.id, child);
        return sendJson(res, 200, { ok: true, services: getServicesSnapshot() });
      }

      if (req.method === 'POST' && pathname === '/api/services/stop') {
        const body = await readBodyJson(req);
        const proc = managedServices.get(body.id);
        if (proc && proc.pid) {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
          } else {
            proc.kill('SIGTERM');
          }
          managedServices.delete(body.id);
        }
        return sendJson(res, 200, { ok: true, services: getServicesSnapshot() });
      }

      // 6. 后台任务队列（视频渲染 / Blender 建模 / Blender 渲染）
      if (req.method === 'GET' && pathname === '/api/tasks') {
        const list = Array.from(tasks.values())
          .map(sanitizeTask)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
        return sendJson(res, 200, { tasks: list });
      }

      if (req.method === 'POST' && pathname === '/api/tasks/render-video') {
        const body = await readBodyJson(req);
        const composition = String(body.composition || 'PlanetLaboratory-1080p');
        const preset = String(body.preset || 'standard-1080p');
        const project = String(body.project || 'Planet-Laboratory');
        const args = [
          path.join(STUDIO_DIRS.scripts, 'render-video.mjs'),
          '--composition',
          composition,
          '--preset',
          preset,
          '--project',
          project,
        ];
        if (body.frames) args.push('--frames', String(body.frames));
        const task = spawnBackgroundTask('remotion-render', `渲染视频: ${composition} (${preset})`, process.execPath, args);
        return sendJson(res, 202, { ok: true, task });
      }

      if (req.method === 'POST' && pathname === '/api/tasks/blender-model') {
        const body = await readBodyJson(req);
        const project = String(body.project || 'Planet-Laboratory');
        const samples = String(body.samples || 32);
        const task = spawnBackgroundTask(
          'blender-model',
          `Blender 程序化建模: ${project}`,
          process.execPath,
          [
            path.join(STUDIO_DIRS.scripts, 'blender-run.mjs'),
            '--mode',
            'model',
            '--project',
            project,
            '--',
            '--samples',
            samples,
          ],
        );
        return sendJson(res, 202, { ok: true, task });
      }

      if (req.method === 'POST' && pathname === '/api/tasks/blender-render') {
        const body = await readBodyJson(req);
        const project = String(body.project || 'Planet-Laboratory');
        const engine = String(body.engine || 'CYCLES');
        const samples = String(body.samples || 32);
        const task = spawnBackgroundTask(
          'blender-render',
          `Blender 后台渲染: ${project} (${engine})`,
          process.execPath,
          [
            path.join(STUDIO_DIRS.scripts, 'blender-run.mjs'),
            '--mode',
            'render',
            '--project',
            project,
            '--engine',
            engine,
            '--samples',
            samples,
          ],
        );
        return sendJson(res, 202, { ok: true, task });
      }

      if (req.method === 'POST' && pathname === '/api/tasks/cancel') {
        const body = await readBodyJson(req);
        const rec = tasks.get(body.id);
        if (rec && rec.child && rec.child.pid) {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/PID', String(rec.child.pid), '/T', '/F'], { windowsHide: true });
          } else {
            rec.child.kill('SIGTERM');
          }
          rec.status = 'cancelled';
          rec.finishedAt = new Date().toISOString();
        }
        return sendJson(res, 200, { ok: true });
      }

      // 7. 成果媒体库与安全媒体流
      if (req.method === 'GET' && pathname === '/api/media') {
        const latest = findLatestOutputs();
        const toPublic = (list) =>
          list.map((item) => {
            const rel = path.relative(STUDIO_ROOT, item.path).replace(/\\/g, '/');
            return {
              ...item,
              relPath: rel,
              formattedSize: formatBytes(item.size),
              url: `/media/${rel.split('/').map(encodeURIComponent).join('/')}`,
            };
          });
        return sendJson(res, 200, {
          videos: toPublic(latest.videos),
          renders: toPublic(latest.renders),
          previews: toPublic(latest.previews),
          exports: toPublic(latest.exports),
        });
      }

      if (req.method === 'GET' && pathname.startsWith('/media/')) {
        const rel = pathname.slice('/media/'.length);
        const full = resolveWhitelistedPath(rel, MEDIA_ALLOWED_ROOTS);
        return streamMediaFile(req, res, full);
      }

      // 8. 磁盘占用与安全缓存清理
      if (req.method === 'GET' && pathname === '/api/disk') {
        return sendJson(res, 200, collectDiskUsage());
      }

      if (req.method === 'POST' && pathname === '/api/cache/clean') {
        const body = await readBodyJson(req);
        const result = cleanStudioCache({ dryRun: Boolean(body.dryRun) });
        return sendJson(res, 200, { ok: true, ...result });
      }

      // 9. 日志中心与中文文档中心
      if (req.method === 'GET' && pathname === '/api/logs') {
        return sendJson(res, 200, { logs: listLogs() });
      }

      if (req.method === 'GET' && pathname === '/api/logs/read') {
        const rel = reqUrl.searchParams.get('file') || '';
        const full = assertInsideStudio(path.join(STUDIO_DIRS.logs, rel), '日志文件');
        if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
          return sendJson(res, 404, { ok: false, error: '日志文件不存在' });
        }
        const content = fs.readFileSync(full, 'utf8');
        return sendJson(res, 200, { file: rel, content: content.slice(-24000) });
      }

      if (req.method === 'GET' && pathname === '/api/docs') {
        return sendJson(res, 200, { docs: listDocs() });
      }

      if (req.method === 'GET' && pathname === '/api/docs/read') {
        const rel = (reqUrl.searchParams.get('file') || '').replace(/\\/g, '/');
        const allowedRootMd = new Set(['README.md', 'QUICK_START.md', 'TASKS.md', 'PROGRESS.md', 'CHANGELOG.md']);
        let full;
        if (allowedRootMd.has(rel)) {
          full = path.join(STUDIO_ROOT, rel);
        } else {
          full = resolveWhitelistedPath(rel, new Set(['docs']));
        }
        if (!fs.existsSync(full) || !full.endsWith('.md')) {
          return sendJson(res, 404, { ok: false, error: '文档不存在' });
        }
        return sendJson(res, 200, { file: rel, content: fs.readFileSync(full, 'utf8') });
      }

      // 10. 白名单打开本地目录
      if (req.method === 'POST' && pathname === '/api/open-folder') {
        const body = await readBodyJson(req);
        const full = resolveWhitelistedPath(body.folder || 'videos', OPEN_ALLOWED_ROOTS);
        if (!fs.existsSync(full)) {
          return sendJson(res, 404, { ok: false, error: '目录不存在' });
        }
        if (process.platform === 'win32' && process.env.AI3D_NONINTERACTIVE !== '1') {
          spawn('explorer.exe', [full], { detached: true, stdio: 'ignore' }).unref();
        }
        return sendJson(res, 200, { ok: true, opened: full });
      }

      // 11. 静态提供已构建的中文控制面板前端
      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const candidate = path.resolve(distDir, safeRel);
        if (candidate.startsWith(path.resolve(distDir)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return streamMediaFile(req, res, candidate);
        }
        const indexHtml = path.join(distDir, 'index.html');
        if (fs.existsSync(indexHtml)) {
          return streamMediaFile(req, res, indexHtml);
        }
        return sendJson(res, 200, {
          message: 'AI-3D-Studio 控制面板 API 正常运行。请先执行 npm run build 生成前端界面，或访问开发服务器 http://127.0.0.1:4171',
        });
      }

      return sendJson(res, 404, { ok: false, error: '接口不存在' });
    } catch (err) {
      const status = /拒绝|穿越|白名单|安全拦截/.test(err.message) ? 403 : 400;
      return sendJson(res, status, { ok: false, error: err.message });
    }
  });

  function stopAllChildren() {
    for (const proc of managedServices.values()) {
      if (proc && proc.pid) {
        try {
          if (process.platform === 'win32') {
            spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true });
          } else {
            proc.kill('SIGTERM');
          }
        } catch {
          // ignore
        }
      }
    }
    managedServices.clear();
  }

  return {
    server,
    start: () =>
      new Promise((resolve) => {
        server.listen(port, host, () => {
          resolve({ host, port, url: `http://${host}:${port}` });
        });
      }),
    stop: () =>
      new Promise((resolve) => {
        stopAllChildren();
        server.close(() => resolve());
      }),
  };
}
