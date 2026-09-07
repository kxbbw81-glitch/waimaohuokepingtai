import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync,rmSync,writeFileSync,readFileSync,mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
const require=createRequire(process.env.PLAYWRIGHT_MODULE || 'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');
const {chromium}=require('playwright');
mkdirSync('.deploy',{recursive:true});
const temp=mkdtempSync(path.join(tmpdir(),'trade-full-ui-'));
process.env.DATABASE_PATH=':memory:';process.env.ACQUISITION_SKILLS_DIR=temp;process.env.JWT_SECRET=randomUUID();
const {db,initDatabase}=await import('../server/src/db.js');initDatabase();
const {default:express}=await import('../server/node_modules/express/index.js');
const {router}=await import('../server/src/routes.js');
const {errorHandler}=await import('../server/src/middleware/errorHandler.js');
const {guestTrialService}=await import('../server/src/services/guestTrialService.js');
const {userRepository}=await import('../server/src/repositories/userRepository.js');
const {taskService}=await import('../server/src/services/taskService.js');
const {installResearchFixture}=await import('../server/tests/helpers/researchFixture.js');installResearchFixture();
const {professionalService}=await import('../server/src/services/professionalService.js');
const {signUser}=await import('../server/src/middleware/auth.js');
const {navItems}=await import('../client/src/data/mock.js');
const app=express();app.use(express.json({limit:'15mb'}));app.use('/api',router);app.use(express.static(path.resolve('client/dist')));app.use(errorHandler);
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const localBase=`http://127.0.0.1:${server.address().port}`;
const uiBase=localBase; // 本测试只访问本地隔离服务，不读取或写入生产环境。
const results=[],net=[],errors=[];
async function check(name,fn){try{const evidence=await fn();results.push({name,status:'PASS',evidence});console.log('PASS',name);}catch(e){results.push({name,status:'FAIL',evidence:e.message.slice(0,600)});console.log('FAIL',name,e.message.slice(0,250));}}
let browser;
try{
  browser=await chromium.launch({headless:true,channel:'chrome'});
  for(const plan of ['explorer','growth','conversion','admin']){
    let user;
    if(plan==='admin')user=userRepository.create({id:'qa-ui-admin',email:null,passwordHash:null,role:'admin',plan:'conversion',experienceCode:'QA-ADMIN',allowanceTotal:999,allowanceUsed:0,createdAt:new Date().toISOString()});
    else{const g=await guestTrialService.init('full-ui-'+plan,'qa-ui-'+plan);guestTrialService.adminAddQuota(g.guest_id,200);user=userRepository.updatePlan(g.user.id,plan);}
    professionalService.ensureProfessionalWorkspace(user.id);
    // 显式写入隔离测试夹具；业务默认值不得伪造联系方式。
    for (const customer of professionalService.listCustomers(user)) {
      professionalService.updateCustomer(user, customer.id, { company: "UI Fixture Buyer", website: "https://buyer.example.test", contactEmail: "buyer@example.test" });
    }
    const task=taskService.createTask(user,{product:'QA '+plan+' pumps',market:'Germany',targetCount:20});await taskService.runTask(task.id);
    const context=await browser.newContext({viewport:{width:1920,height:1080},acceptDownloads:true});
    await context.addInitScript(token=>localStorage.setItem('trial_token',token),signUser(user));
    const page=await context.newPage();page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push({plan,message:e.message}));page.on('response',r=>{if(r.status()>=500)net.push({plan,url:new URL(r.url()).pathname,status:r.status()});});
    await page.goto(uiBase+'/#dashboard');await page.locator('.taskForm').waitFor();
    const features=(await (await fetch(localBase+'/api/session',{headers:{Authorization:`Bearer ${signUser(user)}`}})).json()).data.user.plan.features;
    for(const nav of navItems){
      const locked=nav.module&&!features[nav.module]&&plan!=='admin';
      await check(`${plan} 导航 ${nav.label}${locked?'（权限弹窗）':''}`,async()=>{
        await page.locator('.primaryNav').getByRole('button',{name:nav.label,exact:true}).click();
        if(locked){await page.locator('.upgradeDialog').waitFor();await page.locator('.upgradeDialog').getByRole('button',{name:'关闭',exact:true}).click();}
        else{await page.waitForURL('**/#'+nav.key);await page.waitForTimeout(140);assert.ok((await page.locator('.workspaceContent').innerText()).trim().length>5);}
      });
    }
    if(plan==='explorer'){
      await check('导航锁定弹窗正确显示功能名称和目标套餐',async()=>{await page.getByRole('button',{name:'海关数据',exact:true}).click();const text=await page.locator('.upgradeDialog').innerText();await page.screenshot({path:'.deploy/qa-lock-dialog.png'});await page.locator('.upgradeDialog').getByRole('button',{name:'关闭',exact:true}).click();assert.ok(!text.includes('[object Object]'),'升级弹窗显示[object Object]而非功能名');});
      await check('探客版直接访问报价地址也不能生成报价',async()=>{await page.goto(uiBase+'/#quote');await page.getByRole('heading',{name:'外贸报价',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'新建报价单',exact:true}).count(),0);assert.equal(await page.locator('.ledgerFormV2').count(),0,'通过#quote可打开增长版报价表单');});
    }
    await check(`${plan} 导出客户CSV实际触发下载且包含当前20条`,async()=>{await page.goto(uiBase+'/#leads');await page.locator('.leadCard').first().waitFor();const dl=page.waitForEvent('download');await page.getByRole('button',{name:'导出客户',exact:true}).click();const d=await dl;const content=readFileSync(await d.path(),'utf8');assert.equal(content.trim().split('\r\n').length,21);assert.match(content,/Test buyer/);});
    if(plan==='conversion'){
      const recent=taskService.createTask(user,{product:'QA RECENT selection',market:'France',targetCount:20});
      await check('客户开发页进行中数量与服务器一致',async()=>{await page.goto(uiBase+'/#tasks');await page.locator('.taskRow').filter({hasText:'QA RECENT selection'}).waitFor();const text=await page.locator('.usageStrip').innerText();assert.match(text,/进行中任务\s*1\s*\//,`服务器1个queued任务，页面：${text.slice(0,60)}`);});
      await taskService.runTask(recent.id);
      await check('查看历史任务结果不被后台轮询切换为最新任务',async()=>{
        await page.goto(uiBase+'/#tasks');const old=page.locator('.taskRow').filter({hasText:'QA conversion pumps'});await old.getByRole('button',{name:'查看结果',exact:true}).click();
        await page.locator('.lcIntro').first().waitFor();assert.match(await page.locator('.lcIntro').first().innerText(),/QA conversion pumps/);
        await page.waitForResponse(r=>r.url().endsWith('/api/session'));await page.waitForTimeout(150);assert.match(await page.locator('.lcIntro').first().innerText(),/QA conversion pumps/,'4秒轮询后覆盖了手动选择的旧任务');
      });
      await page.goto(uiBase+'/#leads');await page.locator('.leadCard').first().waitFor();
      await check('客户线索加入台账按钮应反映已自动入库状态',async()=>{assert.equal(await page.getByRole('button',{name:/已入台账/}).first().isDisabled(),true);await page.waitForTimeout(250);assert.equal(await page.locator('.formError').count(),0,'初次点击即报已在台账，按钮未反映自动入库状态');});
      await check('海关筛选无匹配结果后仍能清空筛选条件',async()=>{
        await page.goto(uiBase+'/#customs');await page.locator('input[type=file]').setInputFiles({name:'ui.csv',mimeType:'text/csv',buffer:Buffer.from('Importer,Country,Product\nQA Buyer,Germany,Pump')});await page.getByRole('button',{name:'开始导入',exact:true}).click();await page.locator('.leadTable tbody tr').waitFor();
        const input=page.getByPlaceholder('国家筛选（如 Netherlands）');await input.fill('NoSuchMarket');await page.screenshot({path:'.deploy/qa-customs-filter.png'});assert.equal(await input.isDisabled(),false,'零结果时国家与关键词输入均disabled，无法清空恢复');
      });
      await check('海关导入历史刷新后可以重新打开结果',async()=>{await page.reload();await page.getByRole('button',{name:'开始导入',exact:true}).waitFor();const history=page.getByRole('combobox',{name:'导入历史',exact:true});await page.waitForFunction(()=>[...document.querySelectorAll('option')].some(o=>o.textContent.includes('ui.csv')));const option=await history.locator('option').filter({hasText:'ui.csv'}).getAttribute('value');await history.selectOption(option);await page.locator('.leadTable tbody tr').waitFor();assert.match(await page.locator('.leadTable').innerText(),/QA Buyer/);});
      await check('邮件发送必须有正文预览与二次确认，模拟发送不能显示已真实发送',async()=>{
        await page.goto(uiBase+'/#send');await page.getByRole('button',{name:'预览并确认',exact:true}).first().waitFor();
        const before=db.prepare('SELECT COUNT(*) n FROM sent_emails WHERE user_id=?').get(user.id).n;
        await page.getByRole('button',{name:'预览并确认',exact:true}).first().click();await page.waitForTimeout(300);
        await page.screenshot({path:'.deploy/qa-send-result.png'});
        const after=db.prepare('SELECT COUNT(*) n FROM sent_emails WHERE user_id=?').get(user.id).n;
        assert.equal(after,before,'预览不能发送邮件');
        const dialog=page.getByRole('dialog',{name:'发送前预览'});await dialog.waitFor();
        assert.ok((await dialog.locator('textarea').inputValue()).length>10);
        await dialog.getByLabel('公开商务邮箱证据来源').fill('https://buyer.example.test/contact');
        await dialog.getByRole('checkbox').check();
        await dialog.getByRole('button',{name:'确认当前草稿与收件人',exact:true}).click();
        await dialog.getByRole('button',{name:'确认模拟发送',exact:true}).waitFor();
        assert.equal(db.prepare('SELECT COUNT(*) n FROM sent_emails WHERE user_id=?').get(user.id).n,before);
        await dialog.getByRole('button',{name:'确认模拟发送',exact:true}).click();
        await page.getByText('模拟发送完成，没有向客户发出邮件。',{exact:true}).waitFor();
        assert.equal(db.prepare('SELECT COUNT(*) n FROM sent_emails WHERE user_id=?').get(user.id).n,before+1);
      });
      for(const [width,height]of [[1920,1080],[768,1024],[375,812]]){
        await page.setViewportSize({width,height});
        for(const route of ['dashboard','tasks','leads','ledger','products','customs','profile','assistant'])await check(`${width}px ${route} 布局不溢出且有内容`,async()=>{
          await page.goto(uiBase+'/#'+route);await page.waitForTimeout(200);assert.ok((await page.locator('.workspaceContent').innerText()).trim().length>5);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面横向溢出');
          if(['dashboard','leads','profile'].includes(route))await page.screenshot({path:`.deploy/qa-${route}-${width}.png`});
        });
      }
    }
    await context.close();
  }
  await check('所有页面无未捕获JavaScript异常',()=>assert.equal(errors.length,0,JSON.stringify(errors)));
  await check('所有页面无HTTP 5xx',()=>assert.equal(net.length,0,JSON.stringify(net)));
}finally{
  await browser?.close();await new Promise(r=>server.close(r));db.close();rmSync(temp,{recursive:true,force:true});
  const out={at:new Date().toISOString(),uiBase,api:'isolated memory database',passed:results.filter(r=>r.status==='PASS').length,failed:results.filter(r=>r.status==='FAIL').length,results,errors,net};writeFileSync('.deploy/full-flow-fixes-ui-results.json',JSON.stringify(out,null,2));console.log(JSON.stringify({passed:out.passed,failed:out.failed,errors:errors.length}));if(out.failed)process.exitCode=1;
}
