import { useEffect, useState } from "react";
import { request } from "../api.js";
import { RealConnections } from "../components/RealConnections.jsx";

// 服务商元数据：分组、默认 Base URL 提示、控制台链接（登录后即可创建 API Key）。
const AI_PROVIDERS = [
  { group: "国内大模型", items: [
    { key: "deepseek", name: "DeepSeek（深度求索）", console: "https://platform.deepseek.com/api_keys", model: "deepseek-chat", hint: "性价比高，适合大批量背调与开发信" },
    { key: "moonshot", name: "Kimi（月之暗面）", console: "https://platform.moonshot.cn/console/api-keys", model: "moonshot-v1-8k", hint: "长文本理解强" },
    { key: "zhipu", name: "智谱 GLM", console: "https://open.bigmodel.cn/usercenter/apikeys", model: "glm-4-flash", hint: "glm-4-flash 免费额度大" },
    { key: "tongyi", name: "通义千问（阿里）", console: "https://bailian.console.aliyun.com/?apiKey=1", model: "qwen-plus", hint: "阿里云百炼控制台取 Key" },
    { key: "ernie", name: "文心千帆（百度）", console: "https://console.bce.baidu.com/iam/#/iam/apikeylist", model: "ernie-4.0-8k", hint: "百度智能云 API Key" },
    { key: "spark", name: "讯飞星火", console: "https://console.xfyun.cn/services/bm3", model: "generalv3.5", hint: "星火大模型开放平台" },
    { key: "hunyuan", name: "腾讯混元", console: "https://console.cloud.tencent.com/hunyuan/api-key", model: "hunyuan-lite", hint: "hunyuan-lite 免费" },
    { key: "minimax", name: "MiniMax", console: "https://platform.minimaxi.com/user-center/basic-information/interface-key", model: "abab6.5s-chat", hint: "abab 系列模型" }
  ]},
  { group: "国际大模型", items: [
    { key: "openai", name: "OpenAI（GPT）", console: "https://platform.openai.com/api-keys", model: "gpt-4.1-mini", hint: "需国际网络环境" }
  ]},
  { group: "本地与自定义", items: [
    { key: "codex", name: "Codex（本机文本桥接）", console: "", model: "codex-local", hint: "需在部署环境中启用桥接，并指定本机授权账号" },
    { key: "ollama", name: "Ollama（本地部署）", console: "", model: "qwen2.5:7b", hint: "本机 http://127.0.0.1:11434，完全离线" },
    { key: "compatible", name: "兼容 OpenAI 接口（自定义）", console: "", model: "", hint: "任意 OpenAI 兼容服务，手填 Base URL" }
  ]}
];

function providerMeta(key) {
  for (const group of AI_PROVIDERS) {
    const found = group.items.find((item) => item.key === key);
    if (found) return { ...found, group: group.group };
  }
  return null;
}

// 企业与 AI 设置：AI 模型接入（多服务商+控制台直跳）· 多邮箱接入（转化版）· 飞书接入（独立分区）。
export function CompanyProfile({ plan, onError }) {
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const can = (feature) => isAdmin || features[feature];

  const [aiForm, setAiForm] = useState({
    provider: "codex",
    baseUrl: "",
    model: "codex-local",
    apiKey: "",
    feishuAppToken: "",
    feishuTableId: "",
    feishuAccessToken: "",
    temperature: 0.3,
    maxTokens: 4000
  });
  const [mailboxes, setMailboxes] = useState([]);
  const [mailboxForm, setMailboxForm] = useState({
    id: "",
    label: "Sales Mailbox",
    email: "sales@example.com",
    smtpHost: "smtp.example.com",
    smtpPort: 587,
    smtpUser: "",
    smtpPass: "",
    smtpSecure: false,
    senderName: "Sales Team",
    isDefault: false,
    status: "mock_connected"
  });
  const [aiStatus, setAiStatus] = useState("未读取");
  const [mailboxStatus, setMailboxStatus] = useState("未读取");
  const [message, setMessage] = useState("");

  const meta = providerMeta(aiForm.provider) || {};
  const multiMailbox = can("multi_mailbox");
  const mailboxQuota = plan?.quotas?.mailboxLimit ?? 0;

  async function loadSettings() {
    const ai = await request("/ai-settings");
    setAiForm((current) => ({
      ...current,
      provider: ai.aiSettings.provider,
      baseUrl: ai.aiSettings.baseUrl || "",
      model: ai.aiSettings.model,
      apiKey: "",
      feishuAppToken: ai.aiSettings.feishuAppToken || "",
      feishuTableId: ai.aiSettings.feishuTableId || "",
      feishuAccessToken: "",
      temperature: ai.aiSettings.temperature,
      maxTokens: ai.aiSettings.maxTokens
    }));
    setAiStatus(`${ai.aiSettings.status} · AI ${ai.aiSettings.apiKeyStatus} · 飞书 ${ai.aiSettings.feishuTokenStatus}`);
    if (multiMailbox) {
      try {
        const mailboxes = await request("/mailboxes");
        setMailboxes(mailboxes.mailboxes || []);
        setMailboxStatus(`已配置 ${mailboxes.mailboxes.length} / ${mailboxQuota === null ? "不限" : mailboxQuota} 个邮箱`);
      } catch {
        setMailboxes([]);
      }
    } else {
      setMailboxStatus("多邮箱接入为转化版能力，当前套餐不可配置");
    }
  }

  // 登录态异步返回套餐权限后重新加载邮箱，避免直接进入设置页时列表永久为空。
  useEffect(() => { loadSettings().catch((error) => setMessage(error.message)); }, [Boolean(multiMailbox)]);

  function pickProvider(key) {
    const item = providerMeta(key);
    setAiForm((current) => ({
      ...current,
      provider: key,
      model: item?.model || current.model,
      baseUrl: key === "codex" || key === "ollama" || key === "compatible" ? current.baseUrl : ""
    }));
  }

  async function saveAi(event) {
    event.preventDefault();
    setMessage("");
    try {
      const data = await request("/ai-settings", { method: "PUT", body: aiForm });
      setAiStatus(`${data.aiSettings.status} · AI ${data.aiSettings.apiKeyStatus} · 飞书 ${data.aiSettings.feishuTokenStatus}`);
      setAiForm((current) => ({ ...current, apiKey: "", feishuAccessToken: "" }));
      setMessage("配置已保存到本地数据库。API Key 与飞书 token 不会在页面回显。");
    } catch (err) {
      setError2Message(err.message);
    }
  }

  function setError2Message(text) { setMessage(text); }

  async function initFeishuTable() {
    setMessage("");
    try {
      const data = await request("/exports/feishu/init", { method: "POST", body: {} });
      if (data.degraded) {
        setMessage(`已生成建表方案（演示模式）：${data.reason}`);
      } else {
        setMessage(`飞书数据表「${data.tableName}」创建成功，table_id 已自动保存：${data.tableId}`);
        loadSettings();
      }
    } catch (err) {
      setMessage(err.message);
      onError?.(err);
    }
  }

  async function testAi() {
    setMessage("");
    try {
      const data = await request("/ai-settings/test", { method: "POST", body: {} });
      setAiStatus(`${data.aiSettings.status} · AI ${data.aiSettings.apiKeyStatus} · 飞书 ${data.aiSettings.feishuTokenStatus}`);
      setMessage(`AI连接测试结果：${data.aiSettings.status}。未连接成功时不会生成虚构研究结果。`);
    } catch (err) {
      setMessage(err.message);
    }
  }

  function editMailbox(mailbox) {
    setMailboxForm({
      id: mailbox.id,
      label: mailbox.label,
      email: mailbox.email,
      smtpHost: mailbox.smtpHost,
      smtpPort: mailbox.smtpPort,
      smtpUser: mailbox.smtpUser || "",
      smtpPass: "",
      smtpSecure: mailbox.smtpSecure || false,
      senderName: mailbox.senderName || "",
      isDefault: mailbox.isDefault,
      status: mailbox.status
    });
    setMailboxStatus(`编辑中：${mailbox.label}`);
  }

  function newMailbox() {
    setMailboxForm({
      id: "",
      label: `Mailbox ${mailboxes.length + 1}`,
      email: `sales${mailboxes.length + 1}@example.com`,
      smtpHost: "smtp.example.com",
      smtpPort: 587,
      smtpUser: "",
      smtpPass: "",
      smtpSecure: false,
      senderName: "Sales Team",
      isDefault: false,
      status: "mock_connected"
    });
  }

  async function saveMailbox(event) {
    event.preventDefault();
    setMessage("");
    try {
      const body = { ...mailboxForm, smtpPort: Number(mailboxForm.smtpPort) };
      const data = mailboxForm.id
        ? await request(`/mailboxes/${mailboxForm.id}`, { method: "PUT", body })
        : await request("/mailboxes", { method: "POST", body });
      setMailboxForm((current) => ({ ...current, id: data.mailbox.id, smtpPass: "" }));
      setMailboxStatus(`${data.mailbox.status} · ${data.mailbox.smtpPasswordStatus}`);
      setMessage("SMTP 发件邮箱配置已保存。授权码不在页面回显。");
      loadSettings();
    } catch (err) {
      setError2Message(err.message);
    }
  }

  async function testMailbox() {
    if (!mailboxForm.id) {
      setMessage("请先保存邮箱配置，再执行连接测试。");
      return;
    }
    try {
      const data = await request(`/mailboxes/${mailboxForm.id}/test`, { method: "POST", body: {} });
      setMailboxStatus(`${data.mailbox.status} · ${data.mailbox.smtpPasswordStatus}`);
      setMessage(data.mailbox.status === "connected" ? "SMTP 真实连接测试通过。" : "Mock 邮箱测试完成；切换为真实 SMTP 后会执行 verify。");
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function deleteMailbox(mailbox) {
    try {
      await request(`/mailboxes/${mailbox.id}`, { method: "DELETE" });
      if (mailboxForm.id === mailbox.id) newMailbox();
      loadSettings();
    } catch (err) {
      setMessage(err.message);
      onError?.(err);
    }
  }

  const providerGroups = AI_PROVIDERS;

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">COMPANY & AI SETTINGS</p><h2>企业与 AI 设置</h2><p>开发信只使用用户确认过的企业资料与供应优势，不擅自编造认证、产能、客户案例或产品参数。</p></div>
      </div>

      <section className="profileGrid">
        <form className="modulePanel profileForm">
          <h3>企业资料</h3>
          <label><span>公司名称</span><input placeholder="例如：Your Company Co., Ltd." /></label>
          <label><span>公司官网</span><input placeholder="https://your-company.com" /></label>
          <label><span>联系人</span><input placeholder="Sales Manager" /></label>
          <label><span>商务邮箱</span><input placeholder="Contact Us / To be verified" /></label>
        </form>
        <form className="modulePanel profileForm">
          <h3>产品与供应优势</h3>
          <label><span>主营产品</span><textarea placeholder="主营产品、规格范围、应用领域、目标市场" /></label>
          <label><span>认证标准</span><textarea placeholder="只填写真实可验证的认证和标准" /></label>
          <label><span>可验证供应优势</span><textarea placeholder="交期、样品、包装、供货能力、售后响应等" /></label>
        </form>
      </section>

      <form className="modulePanel profileForm" style={{ marginTop: 18 }} onSubmit={saveAi}>
        <h3>AI 模型接入</h3>
        <div className="settingsStatus"><span>当前状态</span><strong>{aiStatus}</strong></div>
        <label>
          <span>服务商（国内 / 国际 / 本地）</span>
          <select value={aiForm.provider} onChange={(event) => pickProvider(event.target.value)}>
            {providerGroups.map((group) => (
              <optgroup key={group.group} label={group.group}>
                {group.items.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {meta?.hint ? <p className="moduleCopy" style={{ marginTop: -6 }}>{meta.hint}</p> : null}
        {meta?.console ? (
          <p className="moduleCopy">
            <a href={meta.console} target="_blank" rel="noreferrer" className="providerLink">
              ↗ 登录 {meta.name} 开放平台，创建 API Key 后粘贴到下方
            </a>
          </p>
        ) : (
          <p className="moduleCopy">{aiForm.provider === "codex" ? "本机 Codex 无需 API Key，直接可用。" : aiForm.provider === "ollama" ? "Ollama 本地运行无需 API Key；确认服务地址后即可使用。" : "自定义服务：请填写下方 Base URL。"}</p>
        )}
        {aiForm.provider !== "codex" && (
          <label><span>Base URL{aiForm.provider === "compatible" ? "（必填）" : "（默认已按服务商自动填充，可覆盖）"}</span>
            <input value={aiForm.baseUrl} onChange={(event) => setAiForm({ ...aiForm, baseUrl: event.target.value })} placeholder="留空使用服务商默认地址" />
          </label>
        )}
        <label><span>模型名称</span><input value={aiForm.model} onChange={(event) => setAiForm({ ...aiForm, model: event.target.value })} placeholder={meta?.model || "模型 ID"} /></label>
        {aiForm.provider !== "codex" && aiForm.provider !== "ollama" && (
          <label><span>API Key</span><input type="password" value={aiForm.apiKey} onChange={(event) => setAiForm({ ...aiForm, apiKey: event.target.value })} placeholder="保存后只记录已配置状态，不回显密钥" /></label>
        )}
        <label><span>Temperature</span><input type="number" min="0" max="2" step="0.1" value={aiForm.temperature} onChange={(event) => setAiForm({ ...aiForm, temperature: event.target.value })} /></label>
        <label><span>Max Tokens</span><input type="number" min="256" max="128000" value={aiForm.maxTokens} onChange={(event) => setAiForm({ ...aiForm, maxTokens: event.target.value })} /></label>
        <div className="inlineActions"><button className="primaryButton" type="submit">保存 AI 配置</button><button className="secondaryButton" onClick={testAi} type="button">测试连接</button></div>
      </form>

      <section className="modulePanel profileForm" style={{ marginTop: 18 }}>
        <h3>邮箱接入（SMTP）{multiMailbox ? " · 转化版多邮箱" : ""}</h3>
        <div className="settingsStatus"><span>当前状态</span><strong>{mailboxStatus}</strong></div>
        {multiMailbox ? (
          <>
            <div className="mailboxList">
              {mailboxes.map((mailbox) => (
                <div className={`mailboxCard ${mailboxForm.id === mailbox.id ? "isEditing" : ""}`} key={mailbox.id}>
                  <div>
                    <strong>{mailbox.label}{mailbox.isDefault ? " · 默认" : ""}</strong>
                    <span>{mailbox.email} · {mailbox.smtpHost}:{mailbox.smtpPort}</span>
                    <small>{mailbox.status === "connected" ? "真实 SMTP" : mailbox.status === "mock_connected" ? "Mock 演示" : "已停用"}</small>
                  </div>
                  <div className="mailboxActions">
                    <button className="miniBtn" onClick={() => editMailbox(mailbox)} type="button">编辑</button>
                    <button className="miniBtn" onClick={() => { editMailbox(mailbox); window.setTimeout(testMailbox, 50); }} type="button">测试</button>
                    {!mailbox.isDefault && <button className="miniBtn" style={{ color: "#b42318" }} onClick={() => deleteMailbox(mailbox)} type="button">删除</button>}
                  </div>
                </div>
              ))}
              {!mailboxes.length && <p className="lcHint">还没有配置邮箱。999 转化版支持 5 个发件邮箱切换、每日 100 封。</p>}
            </div>
            <form onSubmit={saveMailbox} style={{ borderTop: "1px dashed var(--line)", paddingTop: 14, marginTop: 4 }}>
              <div className="ledgerFormV2">
                <label><span>邮箱名称</span><input value={mailboxForm.label} onChange={(event) => setMailboxForm({ ...mailboxForm, label: event.target.value })} /></label>
                <label><span>发件邮箱</span><input value={mailboxForm.email} onChange={(event) => setMailboxForm({ ...mailboxForm, email: event.target.value })} /></label>
                <label><span>发件人名称</span><input value={mailboxForm.senderName} onChange={(event) => setMailboxForm({ ...mailboxForm, senderName: event.target.value })} /></label>
                <label><span>SMTP Host</span><input value={mailboxForm.smtpHost} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpHost: event.target.value })} /></label>
                <label><span>SMTP Port</span><input type="number" min="1" max="65535" value={mailboxForm.smtpPort} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpPort: event.target.value })} /></label>
                <label><span>连接模式</span>
                  <select value={mailboxForm.status} onChange={(event) => setMailboxForm({ ...mailboxForm, status: event.target.value })}>
                    <option value="mock_connected">Mock 连接（演示）</option>
                    <option value="connected">真实 SMTP</option>
                    <option value="disabled">停用</option>
                  </select>
                </label>
                <label><span>SMTP 用户名</span><input value={mailboxForm.smtpUser} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpUser: event.target.value })} placeholder="通常为完整邮箱地址" /></label>
                <label><span>SMTP 授权码</span><input type="password" value={mailboxForm.smtpPass} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpPass: event.target.value })} placeholder="保存后不回显；留空沿用已存授权码" /></label>
                <label className="checkLine" style={{ alignSelf: "end" }}>
                  <input type="checkbox" checked={mailboxForm.smtpSecure} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpSecure: event.target.checked })} />
                  <span>SSL/TLS（465 端口常见）</span>
                </label>
              </div>
              <div className="inlineActions">
                <button className="primaryButton" type="submit">{mailboxForm.id ? "保存修改" : "添加邮箱"}</button>
                <button className="secondaryButton" onClick={testMailbox} type="button">测试 SMTP</button>
                {mailboxForm.id && <button className="secondaryButton" onClick={newMailbox} type="button">清空表单（新增）</button>}
              </div>
            </form>
            <p className="moduleCopy">转化版支持 {mailboxQuota === null ? "不限" : mailboxQuota} 个邮箱切换、每日 {plan?.quotas?.dailySendLimit ?? 100} 封。SMTP 授权码只保存在本地部署环境，不写入任何导出文件；所有发送前均需人工确认。</p>
          </>
        ) : (
          <div className="gateRow">
            <span><b>多邮箱接入属于转化版能力</b>：5 个发件邮箱切换、每日 100 封、SMTP 授权码本地加密保存。当前套餐可继续使用 Mock 演示模式。</span>
            <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "conversion", requiredPlanName: "转化版" }, message: "多邮箱接入属于转化版能力。" })} type="button">升级转化版 →</button>
          </div>
        )}
      </section>

      <section className="modulePanel profileForm" style={{ marginTop: 18 }}>
        <h3>飞书智能表格接入（转化版 · 独立配置）</h3>
        <div className="settingsStatus"><span>当前状态</span><strong>{aiStatus.split("·").pop().trim()}</strong></div>
        {can("feishu_export") ? (
          <>
            <p className="moduleCopy">飞书接入与 AI 模型相互独立：配置后可在「导出中心」把客户台账 / 跟进计划一键写入飞书多维表格，团队实时协作。同步动作在导出中心触发。</p>
            <div className="ledgerFormV2">
              <label><span>飞书多维表格 App Token</span><input value={aiForm.feishuAppToken} onChange={(event) => setAiForm({ ...aiForm, feishuAppToken: event.target.value })} placeholder="表格链接中 app_token= 后的部分" /></label>
              <label><span>数据表 Table ID</span><input value={aiForm.feishuTableId} onChange={(event) => setAiForm({ ...aiForm, feishuTableId: event.target.value })} placeholder="目标数据表 table_id" /></label>
              <label><span>飞书访问 Token</span><input type="password" value={aiForm.feishuAccessToken} onChange={(event) => setAiForm({ ...aiForm, feishuAccessToken: event.target.value })} placeholder="保存后不回显；留空沿用本地已存 token" /></label>
            </div>
            <p className="lcHint" style={{ marginTop: 8 }}>获取方式：飞书多维表格链接复制 app_token；开放平台创建应用并开通 bitable 权限后获取 user_access_token。</p>
            <div className="inlineActions">
              <button className="primaryButton" onClick={saveAi} type="button">保存飞书配置</button>
              <button className="secondaryButton" onClick={initFeishuTable} type="button">一键初始化数据表（按台账字段建表）</button>
            </div>
            <p className="lcHint">初始化后无需手工创建数据表或复制 table_id：系统自动按台账 13 个字段建表并保存。已初始化时重复点击会新建一张同名表。</p>
          </>
        ) : (
          <div className="gateRow">
            <span><b>飞书智能表格属于转化版模块</b>：一键写入 / 同步台账与跟进计划到企业飞书，团队实时协作。与 AI 模型配置相互独立。</span>
            <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "conversion", requiredPlanName: "转化版" }, message: "飞书智能表格属于转化版能力。" })} type="button">升级转化版 →</button>
          </div>
        )}
      </section>

      <RealConnections mailboxes={mailboxes} canReceive={can("inbox_ai")} onError={onError}/>
      {message && <p className="saveToast">{message}</p>}
    </section>
  );
}
