// MeasureLab 浏览器自动化测试（playwright-core + 本机 Chrome/Edge）
// 用法：npm run build ; npm run e2e        （默认使用 vite preview 服务 dist）
//       node scripts/e2e.mjs --dev          （使用开发服务器）
//       node scripts/e2e.mjs --no-shots     （不保存截图）
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser } from './shot.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const useDev = args.has('--dev');
const shots = !args.has('--no-shots');
const PORT = useDev ? 5299 : 4299;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOT_DIR = path.join(root, 'screenshots', 'e2e');

const EXPERIMENTS = ['oscilloscope', 'spectrum', 'filter', 'sampling', 'pid', 'analysis', 'pendulum', 'circuits', 'sensors', 'records'];

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  ✔' : '  ✘'} ${name}${detail ? `  —  ${detail}` : ''}`);
}

async function startServer() {
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const sub = useDev ? ['vite', '--port', String(PORT), '--strictPort'] : ['vite', 'preview', '--port', String(PORT), '--strictPort'];
  if (!useDev && !fs.existsSync(path.join(root, 'dist', 'index.html'))) throw new Error('未找到 dist，请先运行 npm run build');
  const proc = spawn(cmd, sub, { cwd: root, stdio: 'pipe', shell: process.platform === 'win32' });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE);
      if (r.ok) return proc;
    } catch {
      /* 等待 */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  proc.kill();
  throw new Error('服务器启动超时');
}

function killTree(proc) {
  if (!proc) return;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
  else proc.kill('SIGTERM');
}

async function main() {
  if (shots) fs.mkdirSync(SHOT_DIR, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const takeErrors = () => errors.splice(0, errors.length);

  try {
    // ---------- 首页 ----------
    console.log('\n[首页]');
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid=page-home]');
    const cards = await page.locator('.exp-card').count();
    record('首页渲染全部实验卡片', cards === EXPERIMENTS.length, `${cards} 张`);
    record('首页无控制台错误', takeErrors().length === 0);
    if (shots) await page.screenshot({ path: path.join(SHOT_DIR, 'home-dark.png') });

    // ---------- 主题切换 ----------
    await page.click('[data-testid=theme-toggle]');
    const theme = await page.evaluate(() => document.documentElement.dataset.theme);
    record('主题切换到浅色', theme === 'light');
    if (shots) await page.screenshot({ path: path.join(SHOT_DIR, 'home-light.png') });
    await page.click('[data-testid=theme-toggle]');

    // ---------- 各实验页面 ----------
    for (const id of EXPERIMENTS) {
      console.log(`\n[${id}]`);
      await page.goto(`${BASE}#/${id}`, { waitUntil: 'networkidle' });
      try {
        await page.waitForSelector(`[data-testid=page-${id}]`, { timeout: 15000 });
        record(`${id} 页面加载`, true);
      } catch {
        record(`${id} 页面加载`, false, '未找到页面根节点');
        continue;
      }
      await page.waitForTimeout(1800);

      // 图表/画布存在且有尺寸
      const canvases = await page.evaluate(() =>
        [...document.querySelectorAll('.lab-body canvas')].filter((c) => c.clientWidth > 50 && c.clientHeight > 50).length,
      );
      if (id !== 'records') record(`${id} 渲染图表画布`, canvases > 0, `${canvases} 个`);

      // 实验指导完整性
      const tabs = page.locator('.guide-tabs button');
      await tabs.nth(1).click();
      const formulas = await page.locator('.formula-card').count();
      const katexErr = await page.locator('.formula-card .katex-error').count();
      await tabs.nth(2).click();
      const steps = await page.locator('.guide-steps li').count();
      await tabs.nth(3).click();
      const params = await page.locator('.guide .data-table tbody tr').count();
      await tabs.nth(0).click();
      const principle = await page.locator('.guide-para').count();
      record(`${id} 实验指导完整`, formulas >= 5 && steps >= 6 && params >= 3 && principle >= 3 && katexErr === 0, `原理${principle}段 公式${formulas} 步骤${steps} 参数${params} 公式错误${katexErr}`);

      if (id !== 'records') {
        // 参数联动：键盘调节第一个滑块，检查其数值显示变化
        const slider = page.locator('.lab-body input[type=range]').first();
        if ((await slider.count()) > 0) {
          const before = await slider.inputValue();
          await slider.focus();
          for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
          await page.waitForTimeout(400);
          const after = await slider.inputValue();
          if (before === after) {
            for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft');
            await page.waitForTimeout(300);
          }
          const after2 = await slider.inputValue();
          record(`${id} 滑块交互响应`, before !== after || before !== after2, `${before} → ${after === before ? after2 : after}`);
        }

        // 导出 CSV
        const exportBtn = page.locator('[data-testid=export-csv]');
        if ((await exportBtn.count()) > 0) {
          const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), exportBtn.click()]);
          if (dl) {
            const p = await dl.path();
            const text = fs.readFileSync(p, 'utf8').replace(/^\ufeff/, '');
            const lines = text.split(/\r?\n/).filter(Boolean);
            const cols = lines[0]?.split(',').length ?? 0;
            const numeric = lines.slice(1, 6).every((l) => l.split(',').every((v) => v === '' || Number.isFinite(Number(v))));
            record(`${id} 导出 CSV`, lines.length > 2 && cols >= 2 && numeric, `${lines.length - 1} 行 × ${cols} 列`);
          } else record(`${id} 导出 CSV`, false, '未触发下载');
        }

        // 保存记录
        const saveBtn = page.locator('[data-testid=save-record]');
        if ((await saveBtn.count()) > 0) {
          await saveBtn.click();
          await page.fill('[data-testid=record-name]', `自动化测试-${id}`);
          await page.click('[data-testid=confirm-save]');
          await page.waitForTimeout(300);
          const n = await page.evaluate((rid) => JSON.parse(localStorage.getItem('measurelab.records.v1') || '[]').filter((r) => r.experimentId === rid).length, id);
          record(`${id} 保存实验记录`, n >= 1);
        }
      }

      const errs = takeErrors();
      record(`${id} 无运行时错误`, errs.length === 0, errs.slice(0, 2).join(' | '));
      if (shots) {
        await page.evaluate(() => document.querySelector('.content')?.scrollTo({ top: 0 }));
        await page.screenshot({ path: path.join(SHOT_DIR, `${id}-dark.png`) });
      }
    }

    // ---------- 报告生成 ----------
    console.log('\n[报告]');
    await page.goto(`${BASE}#/records`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid=record-list]');
    const items = await page.locator('[data-testid=record-list] li').count();
    record('记录列表显示已保存记录', items >= EXPERIMENTS.length - 1, `${items} 条`);
    await page.locator('.link-btn', { hasText: '全选' }).click();
    await page.fill('[data-testid=report-author]', '自动化测试');
    await page.click('[data-testid=report-preview]');
    const frame = page.frameLocator('[data-testid=report-frame]');
    await frame.locator('h1').waitFor({ timeout: 5000 });
    const sections = await frame.locator('section.exp').count();
    const svgs = await frame.locator('svg polyline').count();
    record('报告预览包含全部记录与曲线', sections === items && svgs > 0, `${sections} 节, ${svgs} 条曲线`);
    record('报告页无错误', takeErrors().length === 0);

    // ---------- 浅色主题截图 ----------
    if (shots) {
      console.log('\n[浅色主题截图]');
      await page.click('[data-testid=theme-toggle]');
      const lightOk = await page.evaluate(() => document.documentElement.dataset.theme === 'light');
      record('切换到浅色主题成功', lightOk);
      for (const id of EXPERIMENTS) {
        await page.goto(`${BASE}#/${id}`, { waitUntil: 'networkidle' });
        await page.waitForSelector(`[data-testid=page-${id}]`);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: path.join(SHOT_DIR, `${id}-light.png`) });
      }
      const errs = takeErrors();
      record('浅色主题全部页面无错误', errs.length === 0, errs.slice(0, 2).join(' | '));
      await page.click('[data-testid=theme-toggle]');
    }

    // ---------- 移动端布局 ----------
    console.log('\n[移动端]');
    await page.setViewportSize({ width: 390, height: 844 });
    for (const id of ['', ...EXPERIMENTS]) {
      await page.goto(`${BASE}#/${id}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(900);
      const overflow = await page.evaluate(() => {
        const c = document.querySelector('.content');
        return Math.max(document.documentElement.scrollWidth - window.innerWidth, c ? c.scrollWidth - c.clientWidth : 0);
      });
      record(`移动端 ${id || 'home'} 无横向溢出`, overflow <= 2, `溢出 ${overflow}px`);
      if (shots && ['', 'oscilloscope', 'pendulum', 'circuits'].includes(id)) await page.screenshot({ path: path.join(SHOT_DIR, `mobile-${id || 'home'}.png`) });
    }
    await page.click('.menu-btn');
    await page.waitForTimeout(400);
    const navVisible = await page.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().left >= 0);
    record('移动端导航抽屉可打开', navVisible);
    takeErrors();
  } finally {
    await browser.close();
    killTree(server);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n共 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
  if (failed.length) {
    failed.forEach((f) => console.log(`  ✘ ${f.name} ${f.detail}`));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
