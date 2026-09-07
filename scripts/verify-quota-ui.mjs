import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const { chromium } = require('playwright');
const temp = mkdtempSync(path.join(tmpdir(), 'trade-quota-ui-'));
process.env.DATABASE_PATH = ':memory:';
process.env.ACQUISITION_SKILLS_DIR = temp;
const { db, initDatabase } = await import('../server/src/db.js');
initDatabase();
const { default: express } = await import('../server/node_modules/express/index.js');
const { router } = await import('../server/src/routes.js');
const { errorHandler } = await import('../server/src/middleware/errorHandler.js');
const { guestTrialService } = await import('../server/src/services/guestTrialService.js');
const { installResearchFixture } = await import('../server/tests/helpers/researchFixture.js');installResearchFixture();
const { taskService } = await import('../server/src/services/taskService.js');
const guest = await guestTrialService.init('quota-ui-test-device', '127.0.0.1');
const app = express();
app.use(express.json());
app.use('/api', router);
app.use(express.static(path.resolve('client/dist')));
app.use(errorHandler);
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
let browser;
try {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const localBase = `http://127.0.0.1:${server.address().port}`;
  const uiBase = localBase;
  page.setDefaultTimeout(10000);

  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(token => {
    localStorage.setItem('trial_token', token);
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  }, guest.token);
  await page.goto(`${uiBase}/#tasks`);
  await page.locator('.taskForm').waitFor();
  for (const [width, height] of [[1920, 1080], [1536, 691], [1280, 576], [1080, 780], [768, 1024], [375, 812]]) {
    await page.setViewportSize({ width, height });
    await page.locator('.primaryNav .navItem').last().scrollIntoViewIfNeeded();
    await page.locator('.mainShell').evaluate(el => { el.style.scrollBehavior = 'auto'; el.scrollTop = el.scrollHeight; });
    const metrics = await page.evaluate(() => {
      const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
      return { pageHeight: document.documentElement.scrollHeight, height: innerHeight, pageWidth: document.documentElement.scrollWidth, width: innerWidth,
        sidebar: rect('.sidebar'), nav: rect('.primaryNav'), lastNav: rect('.primaryNav > div:last-child .navItem:last-child'), main: rect('.mainShell'), lastPanel: rect('.workspaceContent .modulePanel:last-child') };
    });
    assert.ok(metrics.pageHeight <= height + 1, `page overflow ${width}x${height}: ${JSON.stringify(metrics)}`);
    assert.ok(metrics.pageWidth <= width + 1, `horizontal page overflow ${width}x${height}`);
    assert.ok(metrics.sidebar.bottom <= height + 1 && metrics.sidebar.bottom >= height - 1);
    assert.ok(metrics.lastNav.bottom <= metrics.nav.bottom + 1 && metrics.lastNav.top >= metrics.nav.top - 1);
    assert.ok(metrics.lastPanel.bottom <= metrics.main.bottom + 1, `last panel clipped ${width}x${height}`);
    await page.screenshot({ path: `.deploy/layout-${width}-${height}.png`, fullPage: true });
    console.log(`LAYOUT PASS ${width}x${height}: no document overflow, sidebar contained, last navigation and content reachable`);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  const form = page.locator('.taskForm');
  await form.getByLabel('产品关键词', { exact: false }).fill('industrial parts');
  await form.getByLabel('目标国家或地区', { exact: false }).fill('Germany');
  await form.locator('button[type=submit]').click();
  await page.waitForFunction(() => /剩余客户名额\s*0\s*家/.test(document.body.innerText), null, { timeout: 10000 }).catch(async error => { console.log((await page.locator('body').innerText()).slice(0,3500)); throw error; });
  const modal = page.locator('.quotaModal');
  await modal.waitFor();
  console.log('AUTO OPEN PASS: first task succeeded, zero quota immediately opened the modal');
  assert.match(await modal.innerText(), /免费体验共 20 家客户/);
  assert.match(await modal.innerText(), new RegExp(guest.guest_id));
  await modal.getByRole('button', { name: '复制体验编号', exact: true }).click();
  await modal.getByRole('button', { name: '已复制', exact: true }).waitFor();
  await modal.getByRole('button', { name: '联系管理员', exact: true }).click();
  await modal.getByRole('button', { name: '管理员微信已复制', exact: true }).waitFor();
  await page.screenshot({ path: '.deploy/quota-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: '.deploy/quota-mobile.png', fullPage: true });
  const bounds = await modal.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 375);
  assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 812);
  await modal.getByRole('button', { name: '我知道了', exact: true }).click();
  await modal.waitFor({ state: 'hidden' });
  for (let i = 0; i < 2; i++) {
    await page.waitForResponse(response => response.url().endsWith('/api/session'));
    assert.equal(await modal.count(), 0);
  }
  console.log('DISMISS PASS: two background polls did not reopen the modal');
  await form.getByLabel('产品关键词', { exact: false }).fill('packaging materials');
  await form.locator('button[type=submit]').click();
  await modal.waitFor();
  await modal.getByRole('button', { name: '我知道了', exact: true }).click();
  assert.equal(await form.getByLabel('产品关键词', { exact: false }).inputValue(), 'packaging materials');
  await page.reload();
  await page.waitForFunction(() => /剩余客户名额\s*0\s*家/.test(document.body.innerText));
  await modal.waitFor();
  console.log('RESTORE PASS: zero quota session opened the modal after reload');
  await modal.getByRole('button', { name: '我知道了', exact: true }).click();
  guestTrialService.adminAddQuota(guest.guest_id, 20);
  for (const task of db.prepare("SELECT id FROM tasks WHERE user_id=?").all(guest.user.id)) await taskService.runTask(task.id);
  await page.waitForFunction(() => /剩余客户名额\s*20\s*家/.test(document.body.innerText));
  assert.equal(await modal.count(), 0);
  await form.getByLabel('产品关键词', { exact: false }).fill('packaging materials');
  await form.getByLabel('目标国家或地区', { exact: false }).fill('Germany');
  await form.locator('button[type=submit]').click();
  await modal.waitFor();
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM tasks WHERE user_id = ?').get(guest.user.id).count, 2);
  console.log('REARM PASS: new grant consumed, zero quota opened the modal again');
  assert.deepEqual(errors, []);
  console.log('UI PASS: 20 -> 0, quota modal, identifier copy, admin contact copy, close, failed form preserved, reload, desktop/mobile bounds, no page errors');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  db.close();
  rmSync(temp, { recursive: true, force: true });
}
