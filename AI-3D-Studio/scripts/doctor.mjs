import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { STUDIO_DIRS, STUDIO_ROOT, ensureDir } from './lib/paths.mjs';
import { getBlenderInfo, runBlenderScript } from './lib/blender.mjs';

function runCmd(cmd, args = [], timeout = 10000) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    shell: process.platform === 'win32' && /\.(cmd|bat|ps1)$/i.test(cmd),
  });
  return {
    ok: res.status === 0 && !res.error,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
    status: res.status,
  };
}

function runPowerShellJson(psScript) {
  const res = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ${psScript} | ConvertTo-Json -Depth 4 -Compress`,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 15000 },
  );
  if (res.status !== 0 || !res.stdout.trim()) return null;
  try {
    return JSON.parse(res.stdout.trim());
  } catch {
    return null;
  }
}

function findCommandPath(name) {
  const safeName = name.replace(/'/g, "''");
  const psRes = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $c = Get-Command '${safeName}' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { $c.Source }`,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 6000 },
  );
  if (psRes.status === 0 && psRes.stdout.trim()) {
    return psRes.stdout.trim().split(/\r?\n/)[0].trim();
  }
  const res = runCmd('where', [name], 5000);
  if (!res.ok || !res.stdout) return null;
  return res.stdout.split(/\r?\n/)[0]?.trim() || null;
}

function getFileVersion(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const res = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `(Get-Item -LiteralPath '${filePath.replace(/'/g, "''")}').VersionInfo.ProductVersion`,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 8000 },
  );
  return res.status === 0 ? res.stdout.trim() : null;
}

function probeBrowsers() {
  const chromeCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  const edgeCandidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];

  const chromePath = chromeCandidates.find((p) => p && fs.existsSync(p)) || null;
  const edgePath = edgeCandidates.find((p) => p && fs.existsSync(p)) || null;

  const playwrightDir = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  let playwrightBrowsers = [];
  if (fs.existsSync(playwrightDir)) {
    try {
      playwrightBrowsers = fs
        .readdirSync(playwrightDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^(chromium|chrome|firefox|webkit)/i.test(d.name))
        .map((d) => d.name);
    } catch {
      // ignore
    }
  }

  return {
    chrome: {
      installed: Boolean(chromePath),
      path: chromePath,
      version: getFileVersion(chromePath),
    },
    edge: {
      installed: Boolean(edgePath),
      path: edgePath,
      version: getFileVersion(edgePath),
    },
    playwrightCache: {
      dir: fs.existsSync(playwrightDir) ? playwrightDir : null,
      browsers: playwrightBrowsers,
    },
  };
}

function checkWorkspacePermissions() {
  const probeFile = path.join(STUDIO_DIRS.cache, '.perm-check.tmp');
  try {
    ensureDir(STUDIO_DIRS.cache);
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    const content = fs.readFileSync(probeFile, 'utf8');
    fs.unlinkSync(probeFile);
    return { readable: content === 'ok', writable: true, path: STUDIO_ROOT };
  } catch (err) {
    return { readable: false, writable: false, path: STUDIO_ROOT, error: String(err) };
  }
}

async function probeBlenderDevices(blenderInfo) {
  if (!blenderInfo.installed) return null;
  const probeScript = path.join(STUDIO_DIRS.blender, 'scripts', 'detect_devices.py');
  if (!fs.existsSync(probeScript)) return null;
  const outJson = path.join(STUDIO_DIRS.cache, 'blender-devices.json');
  try {
    await runBlenderScript({
      scriptPath: probeScript,
      scriptArgs: ['--output', outJson],
      logPrefix: 'blender-device-probe',
      timeoutMs: 60000,
    });
    if (fs.existsSync(outJson)) {
      return JSON.parse(fs.readFileSync(outJson, 'utf8'));
    }
  } catch (err) {
    return { error: err.message };
  }
  return null;
}

export async function runDoctor({ writeFiles = true, silent = false } = {}) {
  const osInfo = runPowerShellJson(
    'Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, BuildNumber, OSArchitecture, TotalVisibleMemorySize, FreePhysicalMemory',
  );
  const cpuInfo = runPowerShellJson(
    'Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed',
  );
  const gpuListRaw = runPowerShellJson(
    'Get-CimInstance Win32_VideoController | Select-Object Name, AdapterRAM, DriverVersion, Status, VideoProcessor',
  );
  const gpuList = Array.isArray(gpuListRaw) ? gpuListRaw : gpuListRaw ? [gpuListRaw] : [];
  const disksRaw = runPowerShellJson(
    "Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Free -ne $null } | Select-Object Name, @{N='UsedGB';E={[math]::Round($_.Used/1GB,2)}}, @{N='FreeGB';E={[math]::Round($_.Free/1GB,2)}}, @{N='TotalGB';E={[math]::Round(($_.Used+$_.Free)/1GB,2)}}",
  );
  const disks = Array.isArray(disksRaw) ? disksRaw : disksRaw ? [disksRaw] : [];

  const nvidiaSmi = runCmd('nvidia-smi', [
    '--query-gpu=name,memory.total,driver_version',
    '--format=csv,noheader',
  ]);
  const nvidiaGpus = nvidiaSmi.ok
    ? nvidiaSmi.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [name, memoryTotal, driverVersion] = line.split(',').map((s) => s.trim());
          return { name, memoryTotal, driverVersion };
        })
    : [];

  const nodeVer = process.version;
  const npmRes = runCmd('npm.cmd', ['-v']);
  const gitRes = runCmd('git', ['--version']);
  const pyRes = runCmd('python', ['--version']);
  const ffmpegRes = runCmd('ffmpeg', ['-version']);
  const ffprobeRes = runCmd('ffprobe', ['-version']);
  const codexRes = runCmd('codex.cmd', ['--version']);

  const blenderInfo = getBlenderInfo();
  const blenderDevices = await probeBlenderDevices(blenderInfo);
  const browsers = probeBrowsers();
  const permissions = checkWorkspacePermissions();

  // 检查包依赖是否已安装
  const rootPkgPath = path.join(STUDIO_ROOT, 'package.json');
  const installedDeps = {};
  if (fs.existsSync(rootPkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
    const allDepNames = [
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
    ];
    for (const dep of allDepNames) {
      const depPkgJson = path.join(STUDIO_ROOT, 'node_modules', ...dep.split('/'), 'package.json');
      if (fs.existsSync(depPkgJson)) {
        try {
          installedDeps[dep] = JSON.parse(fs.readFileSync(depPkgJson, 'utf8')).version;
        } catch {
          installedDeps[dep] = 'installed';
        }
      }
    }
  }

  const totalRamGB = osInfo?.TotalVisibleMemorySize
    ? Number((osInfo.TotalVisibleMemorySize / 1024 / 1024).toFixed(2))
    : Number((os.totalmem() / 1024 / 1024 / 1024).toFixed(2));
  const freeRamGB = osInfo?.FreePhysicalMemory
    ? Number((osInfo.FreePhysicalMemory / 1024 / 1024).toFixed(2))
    : Number((os.freemem() / 1024 / 1024 / 1024).toFixed(2));

  const cpuObj = Array.isArray(cpuInfo) ? cpuInfo[0] : cpuInfo;

  // 区分核显与独显
  const discreteGpus = gpuList.filter((g) => /NVIDIA|RTX|GTX|Radeon RX|Arc/i.test(g.Name || ''));
  const integratedGpus = gpuList.filter(
    (g) => /Radeon\(TM\)|780M|680M|UHD|Iris|Vega/i.test(g.Name || ''),
  );
  const cpuIntegratedHint =
    cpuObj?.Name && /Radeon\s+\d+M/i.test(cpuObj.Name)
      ? `${cpuObj.Name.match(/Radeon\s+\w+/i)?.[0]} (集成于 CPU，当前系统以独显/直连输出为主)`
      : null;

  const report = {
    generatedAt: new Date().toISOString(),
    workspace: {
      root: STUDIO_ROOT,
      hasChineseChars: /[\u4e00-\u9fa5]/.test(STUDIO_ROOT),
      hasSpaces: /\s/.test(STUDIO_ROOT),
      permissions,
    },
    os: {
      caption: osInfo?.Caption || `${os.type()} ${os.release()}`,
      version: osInfo?.Version || os.release(),
      buildNumber: osInfo?.BuildNumber || 'unknown',
      architecture: osInfo?.OSArchitecture || os.arch(),
    },
    hardware: {
      cpu: {
        model: (cpuObj?.Name || os.cpus()[0]?.model || 'unknown').trim(),
        physicalCores: cpuObj?.NumberOfCores || Math.max(1, Math.floor(os.cpus().length / 2)),
        logicalCores: cpuObj?.NumberOfLogicalProcessors || os.cpus().length,
        maxClockMHz: cpuObj?.MaxClockSpeed || null,
      },
      memory: {
        totalGB: totalRamGB,
        freeGB: freeRamGB,
      },
      gpus: {
        discrete: discreteGpus.map((g) => {
          const nv = nvidiaGpus.find((n) => g.Name && n.name.includes(g.Name.replace('NVIDIA ', '').split(' ')[0]));
          return {
            name: g.Name,
            vram: nv?.memoryTotal || `${Math.round((g.AdapterRAM || 0) / 1024 / 1024)} MiB`,
            driverVersion: nv?.driverVersion || g.DriverVersion,
            status: g.Status,
          };
        }),
        integrated:
          integratedGpus.length > 0
            ? integratedGpus.map((g) => ({ name: g.Name, driverVersion: g.DriverVersion, status: g.Status }))
            : cpuIntegratedHint
              ? [{ name: cpuIntegratedHint, status: 'CPU 内置（当前设备管理器未启用或由独显直连）' }]
              : [],
        allAdapters: gpuList,
      },
      disks,
    },
    software: {
      node: { installed: true, version: nodeVer, path: process.execPath },
      npm: { installed: npmRes.ok, version: npmRes.stdout || null, path: findCommandPath('npm') },
      git: { installed: gitRes.ok, version: gitRes.stdout || null, path: findCommandPath('git') },
      python: {
        installed: pyRes.ok,
        version: pyRes.stdout || pyRes.stderr || null,
        path: findCommandPath('python'),
      },
      ffmpeg: {
        installed: ffmpegRes.ok,
        version: ffmpegRes.stdout.split(/\r?\n/)[0] || null,
        path: findCommandPath('ffmpeg'),
      },
      ffprobe: {
        installed: ffprobeRes.ok,
        version: ffprobeRes.stdout.split(/\r?\n/)[0] || null,
        path: findCommandPath('ffprobe'),
      },
      blender: {
        ...blenderInfo,
        devices: blenderDevices,
      },
      browsers,
      codex: {
        installed: codexRes.ok,
        version: codexRes.stdout || null,
        path: findCommandPath('codex'),
      },
      antigravity: {
        available: true,
        capabilities: [
          '文件系统读写与搜索',
          'PowerShell 终端命令执行',
          'Node.js / Python / Blender 自动化调用',
          'Playwright 浏览器自动化与截图',
          '多模态图像理解与视觉质量检查',
          '项目级 Rules (.agents/rules/) 与 Skills (.agents/skills/)',
        ],
      },
    },
    installedNodePackages: installedDeps,
    missingDependencies: [
      !blenderInfo.installed ? 'Blender（将通过官方便携版部署至 tools/blender/）' : null,
      !ffmpegRes.ok ? 'FFmpeg' : null,
      !ffprobeRes.ok ? 'FFprobe' : null,
      !npmRes.ok ? 'npm' : null,
      Object.keys(installedDeps).length === 0 ? '项目 npm 核心依赖（尚未安装）' : null,
    ].filter(Boolean),
  };

  if (writeFiles) {
    ensureDir(STUDIO_DIRS.config);
    ensureDir(STUDIO_DIRS.docs);
    fs.writeFileSync(
      path.join(STUDIO_DIRS.config, 'environment.json'),
      JSON.stringify(report, null, 2),
      'utf8',
    );
    fs.writeFileSync(
      path.join(STUDIO_DIRS.docs, 'environment-report.md'),
      buildMarkdownReport(report),
      'utf8',
    );
  }

  if (!silent) {
    console.log('==============================================');
    console.log('  AI-3D-Studio 环境检测摘要');
    console.log('==============================================');
    console.log(`工作目录: ${report.workspace.root}`);
    console.log(`操作系统: ${report.os.caption} (Build ${report.os.buildNumber}, ${report.os.architecture})`);
    console.log(`处理器  : ${report.hardware.cpu.model} (${report.hardware.cpu.physicalCores}核/${report.hardware.cpu.logicalCores}线程)`);
    console.log(`独立显卡: ${report.hardware.gpus.discrete.map((g) => `${g.name} [${g.vram}]`).join(', ') || '未检测到'}`);
    console.log(`系统内存: ${report.hardware.memory.totalGB} GB (可用 ${report.hardware.memory.freeGB} GB)`);
    console.log(`Node/npm: ${report.software.node.version} / ${report.software.npm.version}`);
    console.log(`FFmpeg  : ${report.software.ffmpeg.installed ? '已安装' : '缺失'}`);
    console.log(`Blender : ${report.software.blender.installed ? `${report.software.blender.version} (${report.software.blender.source})` : '未检测到'}`);
    console.log(`Codex   : ${report.software.codex.installed ? report.software.codex.version : '未安装'}`);
    console.log(`读写权限: ${report.workspace.permissions.writable ? '正常' : '异常'}`);
    if (report.missingDependencies.length > 0) {
      console.log(`待补齐项: ${report.missingDependencies.join('；')}`);
    } else {
      console.log('待补齐项: 无（核心工具链已就绪）');
    }
  }

  return report;
}

function buildMarkdownReport(r) {
  const diskRows = r.hardware.disks
    .map((d) => `| ${d.Name}:\\ | ${d.TotalGB} GB | ${d.UsedGB} GB | ${d.FreeGB} GB |`)
    .join('\n');

  const discreteText =
    r.hardware.gpus.discrete.length > 0
      ? r.hardware.gpus.discrete.map((g) => `${g.name}（显存 ${g.vram}，驱动 ${g.driverVersion}）`).join('<br>')
      : '未检测到独立显卡';

  const integratedText =
    r.hardware.gpus.integrated.length > 0
      ? r.hardware.gpus.integrated.map((g) => `${g.name}（${g.status || '正常'}）`).join('<br>')
      : '未检测到独立启用的集成显卡适配器';

  const blenderDevicesMd = r.software.blender.devices?.backends
    ? Object.entries(r.software.blender.devices.backends)
        .map(([k, v]) => `- **${k}**: ${v.available ? `支持 (${v.devices.join(', ')})` : '不可用'}`)
        .join('\n')
    : '- 尚未完成 Blender 渲染设备细项检测';

  const pkgRows = Object.entries(r.installedNodePackages || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, ver]) => `| \`${name}\` | \`${ver}\` |`)
    .join('\n');

  return `# AI-3D-Studio 硬件与开发环境检测报告

> 检测时间：\`${r.generatedAt}\`
> 配置文件：\`config/environment.json\`（由 \`scripts/doctor.mjs\` 自动生成，未采集任何账号、密钥或敏感信息）

## 1. 工作区状态

| 项目 | 检测结果 |
| :--- | :--- |
| 工作室根目录 | \`${r.workspace.root}\` |
| 包含中文路径 | ${r.workspace.hasChineseChars ? '是（全链路已按 UTF-8 与参数数组安全处理）' : '否'} |
| 目录读写权限 | ${r.workspace.permissions.writable ? '可读可写（正常）' : '异常'} |

## 2. 硬件与系统规格

| 项目 | 规格详情 |
| :--- | :--- |
| 操作系统 | ${r.os.caption} |
| 系统版本与构建号 | ${r.os.version} (Build ${r.os.buildNumber}) / ${r.os.architecture} |
| CPU 型号 | ${r.hardware.cpu.model} |
| CPU 核心数 | ${r.hardware.cpu.physicalCores} 物理核心 / ${r.hardware.cpu.logicalCores} 逻辑线程 |
| 独立显卡与显存 | ${discreteText} |
| 集成显卡 | ${integratedText} |
| 系统内存 | 总计 ${r.hardware.memory.totalGB} GB（检测时可用 ${r.hardware.memory.freeGB} GB） |

### 磁盘剩余空间

| 盘符 | 总容量 | 已用空间 | 剩余空间 |
| :--- | :---: | :---: | :---: |
${diskRows}

## 3. 核心开发工具检测

| 工具 | 状态 | 版本 | 路径 |
| :--- | :---: | :--- | :--- |
| Node.js | ${r.software.node.installed ? '已就绪' : '缺失'} | \`${r.software.node.version}\` | \`${r.software.node.path}\` |
| npm | ${r.software.npm.installed ? '已就绪' : '缺失'} | \`${r.software.npm.version || '-'}\` | \`${r.software.npm.path || '-'}\` |
| Git | ${r.software.git.installed ? '已就绪' : '缺失'} | \`${r.software.git.version || '-'}\` | \`${r.software.git.path || '-'}\` |
| Python | ${r.software.python.installed ? '已就绪' : '缺失'} | \`${r.software.python.version || '-'}\` | \`${r.software.python.path || '-'}\` |
| FFmpeg | ${r.software.ffmpeg.installed ? '已就绪' : '缺失'} | \`${(r.software.ffmpeg.version || '-').slice(0, 60)}\` | \`${r.software.ffmpeg.path || '-'}\` |
| FFprobe | ${r.software.ffprobe.installed ? '已就绪' : '缺失'} | \`${(r.software.ffprobe.version || '-').slice(0, 60)}\` | \`${r.software.ffprobe.path || '-'}\` |
| Blender | ${r.software.blender.installed ? `已就绪 (${r.software.blender.source})` : '未检测到'} | \`${r.software.blender.version || '-'}\` | \`${r.software.blender.executable || '-'}\` |
| Chrome | ${r.software.browsers.chrome.installed ? '已就绪' : '缺失'} | \`${r.software.browsers.chrome.version || '-'}\` | \`${r.software.browsers.chrome.path || '-'}\` |
| Edge | ${r.software.browsers.edge.installed ? '已就绪' : '缺失'} | \`${r.software.browsers.edge.version || '-'}\` | \`${r.software.browsers.edge.path || '-'}\` |
| Playwright 缓存 | ${r.software.browsers.playwrightCache.browsers.length > 0 ? '已就绪' : '待准备'} | \`${r.software.browsers.playwrightCache.browsers.join(', ') || '-'}\` | \`${r.software.browsers.playwrightCache.dir || '-'}\` |
| Codex CLI | ${r.software.codex.installed ? '已就绪' : '未安装'} | \`${r.software.codex.version || '-'}\` | \`${r.software.codex.path || '-'}\` |

## 4. Blender 渲染后端检测

${blenderDevicesMd}

## 5. Antigravity 可用开发能力

${r.software.antigravity.capabilities.map((c) => `- ${c}`).join('\n')}

## 6. 已安装项目核心 npm 依赖

${pkgRows ? `| 包名 | 已安装版本 |\n| :--- | :--- |\n${pkgRows}` : '尚未安装项目 npm 依赖。'}

## 7. 缺失或待处理依赖

${r.missingDependencies.length > 0 ? r.missingDependencies.map((m) => `- ${m}`).join('\n') : '- 无，全部核心依赖已就绪。'}
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.url.replace(/^file:\/\/\//, '').replace(/\//g, path.sep))) {
  // Handled below via URL check
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(decodeURIComponent(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))).toLowerCase();

if (isDirectRun) {
  runDoctor({ writeFiles: true, silent: false }).catch((err) => {
    console.error('[doctor] 检测失败:', err);
    process.exit(1);
  });
}
