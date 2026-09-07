import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const { chromium } = require('playwright');
process.env.DATABASE_PATH = ':memory:';
process.env.CODEX_BRIDGE_ENABLED = '0';
const { db, initDatabase } = await import('../server/src/db.js'); initDatabase();
const { default: express } = await import('../server/node_modules/express/index.js');
const { router } = await import('../server/src/routes.js');
const { errorHandler } = await import('../server/src/middleware/errorHandler.js');
const { guestTrialService } = await import('../server/src/services/guestTrialService.js');
const { professionalService } = await import('../server/src/services/professionalService.js');
const { imapTransport } = await import('../server/src/services/imapService.js');
const { signUser } = await import('../server/src/middleware/auth.js');
const key = randomUUID(); const session = await guestTrialService.init(key, key);
const auth = { id: session.user.id, role: 'guest' };
db.prepare("UPDATE users SET plan='conversion',access_mode='licensed' WHERE id=?").run(auth.id);
const mailbox = professionalService.createMailbox(auth, { label: 'UI fixture', email: 'seller@example.test', smtpHost: 'smtp.example.test', smtpPort: 587, smtpPass: 'TEST_ONLY', status: 'mock_connected' });
db.prepare("UPDATE mailboxes SET status='connected' WHERE id=?").run(mailbox.id);
// 仅使用本地虚拟邮件；不连接任何真实邮箱、搜索或AI服务。
imapTransport.connect = async () => ({ validity: '1', next: 2, list: async () => [{ uid: 1, size: 200 }],
  source: async () => Buffer.from('From: buyer@example.test\r\nSubject: UI inquiry\r\nContent-Type: text/plain\r\n\r\nPlease quote twenty units.'), close: async () => {} });
const app = express(); app.use(express.json()); app.use('/api', router); app.use(express.static(path.resolve('client/dist'))); app.use(errorHandler);
const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
let browser; const checks = [];
try {
  browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.setDefaultTimeout(8000);
  await page.addInitScript(token => localStorage.setItem('trial_token', token), signUser(auth));
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const url = `http://127.0.0.1:${server.address().port}`;
  await page.goto(url + '/#profile');
  await page.getByLabel('Tavily 搜索 API Key').fill('ISOLATED_SEARCH_SECRET');
  await page.getByRole('button', { name: '保存搜索配置', exact: true }).click();
  await page.getByText('搜索配置已保存，创建任务后才调用服务。', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Tavily 搜索 API Key').inputValue(), ''); checks.push('搜索配置保存后清空密钥');
  await page.getByLabel('收信邮箱', { exact: true }).selectOption(mailbox.id);
  await page.getByLabel('IMAP 服务器', { exact: true }).fill('imap.example.test');
  await page.getByLabel('收信用户名', { exact: true }).fill('seller@example.test');
  await page.getByLabel('IMAP 授权码', { exact: true }).fill('ISOLATED_IMAP_SECRET');
  await page.getByLabel('允许定时读取此邮箱INBOX并保存到平台，不自动回复').check();
  await page.getByRole('button', { name: '保存收信配置', exact: true }).click();
  await page.getByText('收信配置已保存。', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('IMAP 授权码', { exact: true }).inputValue(), ''); checks.push('IMAP保存后清空授权码');
  await page.getByRole('button', { name: '测试已保存的收信连接', exact: true }).click();
  await page.getByText('IMAP连接测试通过，未导入邮件。', { exact: true }).waitFor(); checks.push('收信测试入口');
  mkdirSync('.deploy', { recursive: true });
  for (const width of [1920, 768, 375]) {
    await page.setViewportSize({ width, height: 1080 });
    await page.getByRole('heading', { name: '自动收信 · IMAP', exact: true }).scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: `.deploy/real-connections-${width}.png` }); checks.push(`${width}px配置布局`);
  }
  await page.setViewportSize({ width: 1920, height: 1080 }); await page.goto(url + '/#inbox');
  await page.getByLabel('同步邮箱', { exact: true }).selectOption(mailbox.id);
  await page.getByRole('button', { name: '从邮箱同步', exact: true }).click();
  await page.getByText('同步完成：新增 1 封，跳过 0 封。', { exact: true }).waitFor();
  await page.getByText('Please quote twenty units.', { exact: true }).waitFor(); checks.push('虚拟邮件完整同步到页面');
  assert.deepEqual(errors, []); checks.push('无页面异常');
  writeFileSync('.deploy/real-connections-ui-results.json', JSON.stringify({ passed: checks.length, checks }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); db.close(); }
