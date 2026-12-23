import { spawn } from 'node:child_process';
import { createDashboardServer } from './dashboard-server.mjs';

const portIdx = process.argv.indexOf('--port');
const port = portIdx >= 0 ? Number(process.argv[portIdx + 1]) || 4170 : 4170;
const openBrowser = process.argv.includes('--open') && process.env.AI3D_NONINTERACTIVE !== '1';

const instance = createDashboardServer({ host: '127.0.0.1', port });
instance.start().then(({ url }) => {
  console.log('======================================================');
  console.log('  AI-3D-Studio 本地中文控制面板已启动 (仅本机 127.0.0.1)');
  console.log(`  访问地址: ${url}`);
  console.log('  按 Ctrl+C 可安全关闭控制面板及关联子服务');
  console.log('======================================================');
  if (openBrowser && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  }
});

process.on('SIGINT', async () => {
  await instance.stop();
  process.exit(0);
});
process.on('SIGTERM', async () => {
  await instance.stop();
  process.exit(0);
});
