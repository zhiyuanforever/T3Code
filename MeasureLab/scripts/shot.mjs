// 截图辅助脚本：node scripts/shot.mjs <url> <输出.png> [宽] [高] [dark|light] [等待毫秒] [fullPage:0|1]
// 使用本机已安装的 Chrome/Edge（playwright-core，不下载浏览器）。会打印页面控制台错误。
import { chromium } from 'playwright-core';
import fs from 'node:fs';

export function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('未找到 Chrome / Edge，请设置环境变量 CHROME_PATH');
  return found;
}

async function main() {
  const [url, out = 'screenshots/shot.png', w = '1440', h = '900', theme = 'dark', wait = '1500', full = '1'] = process.argv.slice(2);
  if (!url) {
    console.log('用法: node scripts/shot.mjs <url> <out.png> [width] [height] [dark|light] [waitMs] [fullPage 0|1]');
    process.exit(1);
  }
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('measurelab.theme', t), theme);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(Number(wait));
  fs.mkdirSync(out.replace(/[\\/][^\\/]*$/, '') || '.', { recursive: true });
  // 主体内容在 .content 中滚动，全页截图时展开它
  if (full === '1') {
    await page.addStyleTag({ content: '.app{height:auto!important;overflow:visible!important}.content{overflow:visible!important}.sidebar{position:sticky;top:0;height:100vh}' });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: out, fullPage: full === '1' });
  console.log(`截图已保存: ${out}`);
  if (errors.length) {
    console.log('控制台错误:');
    errors.forEach((e) => console.log('  ' + e));
  } else console.log('无控制台错误');
  await browser.close();
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/shot.mjs')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
