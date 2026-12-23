import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { STUDIO_DIRS, ensureDir, timestampSlug } from './paths.mjs';

/**
 * 自动探测 Blender 安装位置：
 * 1. 环境变量 BLENDER_EXECUTABLE
 * 2. PATH 中的 blender
 * 3. 常见 Windows 安装目录（Program Files / Steam / LocalAppData）
 * 4. 工作室内便携版 tools/blender/blender.exe
 */
export function findBlenderExecutable() {
  const candidates = [];

  if (process.env.BLENDER_EXECUTABLE) {
    candidates.push(process.env.BLENDER_EXECUTABLE);
  }

  // 检查 PATH
  const whereRes = spawnSync('where', ['blender'], { encoding: 'utf8', windowsHide: true });
  if (whereRes.status === 0 && whereRes.stdout) {
    for (const line of whereRes.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
      candidates.push(line);
    }
  }

  // 检查常见系统安装目录
  const roots = [
    'C:\\Program Files\\Blender Foundation',
    'C:\\Program Files (x86)\\Blender Foundation',
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Blender',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Blender Foundation'),
  ];
  for (const root of roots) {
    if (!root || !fs.existsSync(root)) continue;
    const direct = path.join(root, 'blender.exe');
    if (fs.existsSync(direct)) candidates.push(direct);
    try {
      const subdirs = fs
        .readdirSync(root, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
        .reverse();
      for (const sub of subdirs) {
        const exe = path.join(root, sub, 'blender.exe');
        if (fs.existsSync(exe)) candidates.push(exe);
      }
    } catch {
      // ignore
    }
  }

  // 检查工作室便携目录
  const localBlenderDir = path.join(STUDIO_DIRS.tools, 'blender');
  if (fs.existsSync(localBlenderDir)) {
    const direct = path.join(localBlenderDir, 'blender.exe');
    if (fs.existsSync(direct)) candidates.push(direct);
    try {
      for (const entry of fs.readdirSync(localBlenderDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const nested = path.join(localBlenderDir, entry.name, 'blender.exe');
          if (fs.existsSync(nested)) candidates.push(nested);
        }
      }
    } catch {
      // ignore
    }
  }

  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) {
      return {
        found: true,
        executable: exe,
        source: exe.startsWith(STUDIO_DIRS.tools) ? 'studio-portable' : 'system',
      };
    }
  }

  return { found: false, executable: null, source: null };
}

export function getBlenderInfo() {
  const loc = findBlenderExecutable();
  if (!loc.found) {
    return {
      installed: false,
      executable: null,
      source: null,
      version: null,
      pythonVersion: null,
      devices: [],
    };
  }

  const verRes = spawnSync(loc.executable, ['--version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
  });
  const firstLine = (verRes.stdout || '').split(/\r?\n/)[0]?.trim() || 'Unknown';
  const versionMatch = firstLine.match(/Blender\s+([\d.]+)/i);

  return {
    installed: true,
    executable: loc.executable,
    source: loc.source,
    version: versionMatch ? versionMatch[1] : firstLine,
    rawVersion: firstLine,
  };
}

/**
 * 统一后台运行 Blender Python 脚本，自动写入日志并检测 Python Traceback 错误
 */
export function runBlenderScript(options) {
  const {
    scriptPath,
    blendFile = null,
    scriptArgs = [],
    factoryStartup = true,
    logPrefix = 'blender-run',
    onStdout = null,
    onStderr = null,
    timeoutMs = 10 * 60 * 1000,
  } = options;

  const loc = findBlenderExecutable();
  if (!loc.found) {
    return Promise.reject(
      new Error('未找到 Blender 可执行文件。请先运行 `node scripts/setup-blender.mjs` 或安装 Blender。'),
    );
  }
  if (!fs.existsSync(scriptPath)) {
    return Promise.reject(new Error(`Blender 脚本不存在: ${scriptPath}`));
  }

  const args = ['--background'];
  if (factoryStartup) args.push('--factory-startup');
  if (blendFile) args.push(blendFile);
  args.push('--python-exit-code', '1', '--python', scriptPath, '--', ...scriptArgs);

  const logDir = ensureDir(path.join(STUDIO_DIRS.logs, 'render'));
  const logFile = path.join(logDir, `${logPrefix}-${timestampSlug()}.log`);
  const logStream = fs.createWriteStream(logFile, { encoding: 'utf8' });

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const child = spawn(loc.executable, args, {
      cwd: STUDIO_DIRS.root,
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
      },
    });

    let stdoutBuf = '';
    let stderrBuf = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk) => {
      stdoutBuf += chunk;
      logStream.write(chunk);
      if (onStdout) onStdout(chunk);
    });

    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk;
      logStream.write(`[STDERR] ${chunk}`);
      if (onStderr) onStderr(chunk);
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      logStream.end();
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      logStream.end();
      const durationMs = Date.now() - startedAt;
      const hasTraceback =
        stderrBuf.includes('Traceback (most recent call last)') ||
        stdoutBuf.includes('Traceback (most recent call last)');

      if (timedOut) {
        return reject(new Error(`Blender 执行超时 (${timeoutMs}ms)，日志见 ${logFile}`));
      }
      if (code !== 0 || hasTraceback) {
        return reject(
          new Error(
            `Blender 执行失败 (exit=${code}${hasTraceback ? ', 检测到 Python Traceback' : ''})，日志见 ${logFile}\n${stderrBuf.slice(-800)}`,
          ),
        );
      }

      resolve({
        exitCode: code,
        durationMs,
        logFile,
        stdout: stdoutBuf,
        stderr: stderrBuf,
      });
    });
  });
}
