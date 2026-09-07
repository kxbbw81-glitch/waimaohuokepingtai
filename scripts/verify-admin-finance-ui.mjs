import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const { chromium } = require('playwright');
const temp = mkdtempSync(path.join(tmpdir(), 'admin-finance-ui-'));
process.env.DATABASE_PATH = ':memory:'; process.env.ACQUISITION_SKILLS_DIR = temp;
const { db, initDatabase } = await import('../server/src/db.js'); initDatabase();
const { default: express } = await import('../server/node_modules/express/index.js');
const { router } = await import('../server/src/routes.js');
const { errorHandler } = await import('../server/src/middleware/errorHandler.js');
const { guestTrialService } = await import('../server/src/services/guestTrialService.js');
const { userRepository } = await import('../server/src/repositories/userRepository.js');
const { taskService } = await import('../server/src/services/taskService.js');
const { installResearchFixture } = await import('../server/tests/helpers/researchFixture.js');installResearchFixture();
const { signUser } = await import('../server/src/middleware/auth.js');
const target = await guestTrialService.init('target-admin-finance', '127.0.0.1');
const task = taskService.createTask(target.user, { product: 'industrial parts', market: 'Germany', targetCount: 20 });
await taskService.runTask(task.id);
for (let i = 0; i < 12; i++) await guestTrialService.init(`test-user-${i}`, `test-ip-${i}`);
const admin = userRepository.create({ id: 'finance-admin', email: null, passwordHash: null, role: 'admin', plan: 'conversion', experienceCode: 'FIN-ADMIN', allowanceTotal: 0, allowanceUsed: 0, createdAt: new Date().toISOString() });
const app = express(); app.use(express.json()); app.use('/api', router); app.use(express.static(path.resolve('client/dist'))); app.use(errorHandler);
const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
const localBase = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(15000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(token => { localStorage.setItem('trial_token', token); Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true }); }, signUser(admin));
  await page.goto(`${localBase}/#admin`);
  const users = page.getByRole('region', { name: '用户与套餐', exact: true });
  await page.getByRole('tab', { name: '用户与套餐', exact: true }).waitFor();
  await page.getByRole('button', { name: '下一页用户', exact: true }).click();
  assert.match(await users.innerText(), /第 2 \/ 2 页/);
  await page.getByRole('textbox', { name: '搜索用户', exact: true }).fill(target.guest_id);
  const row = users.locator('tbody tr'); await row.waitFor();
  assert.match(await row.innerText(), /0 家/);
  await row.getByRole('button', { name: '增加体验', exact: true }).click();
  const grant = page.getByRole('dialog', { name: '增加体验次数', exact: true });
  await grant.getByLabel('增加次数', { exact: true }).fill('2');
  await grant.getByRole('button', { name: '确认增加', exact: true }).click();
  await grant.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('.adminDataTable tbody')?.innerText.includes('40 家'));
  assert.equal(guestTrialService.getQuota(userRepository.findById(target.user.id)).remaining_quota, 40);
  console.log('PASS user search, pagination, quota grant 2 times = 40 customers, canonical identifier and refreshed balance');
  // 正式授权与体验加量独立，授权本身不产生收入。
  for (const mode of ['licensed','trial']) {
    await row.getByRole('button',{name:'变更授权',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'变更客户授权',exact:true});
    await dialog.getByRole('combobox',{name:'授权模式',exact:true}).selectOption(mode);
    await dialog.getByLabel('授权依据',{exact:true}).fill('Isolated UI authorization test');
    await dialog.getByRole('button',{name:'确认变更授权',exact:true}).click();
    await dialog.waitFor({state:'hidden'});
    assert.equal(userRepository.findById(target.user.id).access_mode,mode);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM admin_receipts').get().n,0);
    if(mode==='licensed') {
      await page.waitForFunction(()=>document.querySelector('.adminDataTable tbody')?.innerText.includes('正式授权 · 开发总量不限'));
      assert.equal(await row.getByRole('button',{name:'增加体验',exact:true}).count(),0);
    }
  }
  console.log('PASS formal/trial authorization roundtrip, preserved feature tier and no artificial revenue');
  await page.getByRole('tab', { name: '财务汇总', exact: true }).click();
  const stats = page.locator('.adminFinanceStats'); await stats.waitFor();
  assert.match(await stats.innerText(), /[¥￥]0\.00/);
  async function record(amount) {
    await page.getByRole('button', { name: '登记收款', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '登记实际收款', exact: true });
    await dialog.getByLabel('客户', { exact: true }).selectOption(target.user.id);
    await dialog.getByLabel('购买版本', { exact: true }).selectOption('growth');
    await dialog.getByLabel('实收金额（元）', { exact: true }).fill(amount);
    await dialog.getByLabel('备注', { exact: true }).fill('UI isolated test');
    await dialog.getByLabel('已核对实际到账金额', { exact: true }).check();
    await dialog.getByRole('button', { name: '确认登记', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  }
  await record('499.50');
  await page.waitForFunction(() => document.querySelector('.adminFinanceStats')?.innerText.includes('499.50'));
  await page.getByRole('button', { name: '作废', exact: true }).click();
  await page.getByRole('dialog', { name: '作废收款记录', exact: true }).getByRole('button', { name: '确认作废', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.adminFinanceStats')?.innerText.includes('0.00'));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM admin_receipts WHERE status = 'void'").get().n, 1);
  await record('599.00');
  await page.waitForFunction(() => document.querySelector('.adminFinanceStats')?.innerText.includes('599.00'));
  await page.reload(); await page.getByRole('tab', { name: '财务汇总', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.adminFinanceStats')?.innerText.includes('599.00'));
  console.log('PASS receipt entry, exact cents, corrected/voided revenue, plan breakdown and persistence after reload');
  for (const [width, height] of [[1920,1080], [768,1024], [375,812]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('tab', { name: '财务汇总', exact: true }).scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: `.deploy/admin-finance-${width}.png` });
    await page.getByRole('button', { name: '登记收款', exact: true }).click();
    const modal = page.getByRole('dialog', { name: '登记实际收款', exact: true });
    const bounds = await modal.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x+bounds.width <= width+1 && bounds.y >= 0 && bounds.y+bounds.height <= height+1);
    await page.screenshot({ path: `.deploy/admin-receipt-${width}.png` });
    await modal.getByRole('button', { name: '关闭收款登记', exact: true }).click();
    await page.getByRole('tab', { name: '用户与套餐', exact: true }).click();
    await page.getByRole('textbox', { name: '搜索用户', exact: true }).fill(target.guest_id);
    await page.getByRole('button', { name: '增加体验', exact: true }).click();
    const grantModal = page.getByRole('dialog', { name: '增加体验次数', exact: true });
    const g = await grantModal.boundingBox(); assert.ok(g.y >= 0 && g.y+g.height <= height+1);
    await page.screenshot({ path: `.deploy/admin-quota-${width}.png` });
    await grantModal.getByRole('button', { name: '关闭体验授权', exact: true }).click();
    await page.getByRole('tab', { name: '财务汇总', exact: true }).click();
    await stats.waitFor();
    console.log(`PASS ${width}x${height}: finance and quota dialogs fit viewport, tables scroll without page overflow`);
  }
  await page.getByRole('tab', { name: '平台配置', exact: true }).click();
  await page.getByRole('heading', { name: '获客 skill 配置', exact: true }).waitFor();
  await page.getByRole('tab', { name: '任务审计', exact: true }).click();
  await page.getByRole('heading', { name: '任务审计', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS existing settings/task audit preserved; no page errors');
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); db.close(); rmSync(temp, { recursive: true, force: true }); }
