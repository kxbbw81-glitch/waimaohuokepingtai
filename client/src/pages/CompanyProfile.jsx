import { useEffect, useState } from "react";
import { request } from "../api.js";

export function CompanyProfile() {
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
    isDefault: true,
    status: "mock_connected"
  });
  const [aiStatus, setAiStatus] = useState("未读取");
  const [mailboxStatus, setMailboxStatus] = useState("未读取");
  const [message, setMessage] = useState("");

  async function loadSettings() {
    const ai = await request("/ai-settings");
    setAiForm({
      provider: ai.aiSettings.provider,
      baseUrl: ai.aiSettings.baseUrl || "",
      model: ai.aiSettings.model,
      apiKey: "",
      feishuAppToken: ai.aiSettings.feishuAppToken || "",
      feishuTableId: ai.aiSettings.feishuTableId || "",
      feishuAccessToken: "",
      temperature: ai.aiSettings.temperature,
      maxTokens: ai.aiSettings.maxTokens
    });
    setAiStatus(`${ai.aiSettings.status} · AI ${ai.aiSettings.apiKeyStatus} · 飞书 ${ai.aiSettings.feishuTokenStatus}`);
    // 多邮箱为转化版能力：探客/增长版加载失败时静默降级，不影响 AI 配置。
    try {
      const mailboxes = await request("/mailboxes");
      const first = mailboxes.mailboxes[0];
      if (first) {
        setMailboxForm({
          id: first.id,
          label: first.label,
          email: first.email,
          smtpHost: first.smtpHost,
          smtpPort: first.smtpPort,
          smtpUser: first.smtpUser || "",
          smtpPass: "",
          smtpSecure: first.smtpSecure || false,
          senderName: first.senderName || "",
          isDefault: first.isDefault,
          status: first.status
        });
        setMailboxStatus(`${first.status} · ${first.smtpPasswordStatus}`);
      }
    } catch {
      setMailboxStatus("多邮箱为转化版能力，当前套餐不可配置");
    }
  }

  useEffect(() => {
    loadSettings().catch((error) => setMessage(error.message));
  }, []);

  async function saveAi(event) {
    event.preventDefault();
    setMessage("");
    const data = await request("/ai-settings", { method: "PUT", body: aiForm });
    setAiStatus(`${data.aiSettings.status} · AI ${data.aiSettings.apiKeyStatus} · 飞书 ${data.aiSettings.feishuTokenStatus}`);
    setAiForm({ ...aiForm, apiKey: "", feishuAccessToken: "" });
    setMessage("AI 与飞书连接配置已保存到本地数据库。密钥不会在页面回显。");
  }

  async function testAi() {
    setMessage("");
    const data = await request("/ai-settings/test", { method: "POST", body: {} });
    setAiStatus(`${data.aiSettings.status} · AI ${data.aiSettings.apiKeyStatus} · 飞书 ${data.aiSettings.feishuTokenStatus}`);
    setMessage("AI 服务连接测试完成；飞书同步在导出中心触发。");
  }

  async function saveMailbox(event) {
    event.preventDefault();
    setMessage("");
    const body = { ...mailboxForm, smtpPort: Number(mailboxForm.smtpPort) };
    const data = mailboxForm.id
      ? await request(`/mailboxes/${mailboxForm.id}`, { method: "PUT", body })
      : await request("/mailboxes", { method: "POST", body });
    setMailboxForm({ ...mailboxForm, id: data.mailbox.id, smtpPass: "" });
    setMailboxStatus(`${data.mailbox.status} · ${data.mailbox.smtpPasswordStatus}`);
    setMessage("SMTP 发件邮箱配置已保存到本地数据库。授权码不在页面回显。");
  }

  async function testMailbox() {
    if (!mailboxForm.id) {
      setMessage("请先保存邮箱配置，再执行连接测试。");
      return;
    }
    const data = await request(`/mailboxes/${mailboxForm.id}/test`, { method: "POST", body: {} });
    setMailboxStatus(`${data.mailbox.status} · ${data.mailbox.smtpPasswordStatus}`);
    setMessage(data.mailbox.status === "connected" ? "SMTP 真实连接测试通过。" : "Mock 邮箱测试完成；切换为真实 SMTP 后会执行 verify。");
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">COMPANY & AI SETTINGS</p><h2>企业与产品资料</h2><p>开发信只使用用户确认过的企业资料、主营产品和供应优势，不擅自编造认证、产能、客户案例或产品参数。</p></div>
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
        <form className="modulePanel profileForm" onSubmit={saveAi}>
          <h3>AI 服务连接</h3>
          <div className="settingsStatus"><span>当前状态</span><strong>{aiStatus}</strong></div>
          <label>
            <span>服务商</span>
            <select value={aiForm.provider} onChange={(event) => setAiForm({ ...aiForm, provider: event.target.value })}>
              <option value="codex">本机 Codex</option>
              <option value="openai">OpenAI</option>
              <option value="deepseek">DeepSeek</option>
              <option value="tongyi">通义</option>
              <option value="ollama">Ollama</option>
              <option value="compatible">兼容 OpenAI 接口</option>
            </select>
          </label>
          <label><span>Base URL</span><input value={aiForm.baseUrl} onChange={(event) => setAiForm({ ...aiForm, baseUrl: event.target.value })} placeholder="https://api.deepseek.com / http://localhost:11434" /></label>
          <label><span>模型名称</span><input value={aiForm.model} onChange={(event) => setAiForm({ ...aiForm, model: event.target.value })} placeholder="deepseek-chat / gpt-4.1-mini / qwen-plus" /></label>
          <label><span>API Key / 本地授权标记</span><input type="password" value={aiForm.apiKey} onChange={(event) => setAiForm({ ...aiForm, apiKey: event.target.value })} placeholder="保存后只记录已配置状态，不回显密钥" /></label>
          <label><span>飞书 App Token</span><input value={aiForm.feishuAppToken} onChange={(event) => setAiForm({ ...aiForm, feishuAppToken: event.target.value })} placeholder="多维表格 app_token，未配置时保持 Mock 同步" /></label>
          <label><span>飞书 Table ID</span><input value={aiForm.feishuTableId} onChange={(event) => setAiForm({ ...aiForm, feishuTableId: event.target.value })} placeholder="目标数据表 table_id" /></label>
          <label><span>飞书访问 Token</span><input type="password" value={aiForm.feishuAccessToken} onChange={(event) => setAiForm({ ...aiForm, feishuAccessToken: event.target.value })} placeholder="保存后不回显；留空表示沿用本地已保存 token" /></label>
          <label><span>Temperature</span><input type="number" min="0" max="2" step="0.1" value={aiForm.temperature} onChange={(event) => setAiForm({ ...aiForm, temperature: event.target.value })} /></label>
          <label><span>Max Tokens</span><input type="number" min="256" max="128000" value={aiForm.maxTokens} onChange={(event) => setAiForm({ ...aiForm, maxTokens: event.target.value })} /></label>
          <div className="inlineActions"><button className="primaryButton" type="submit">保存 AI 配置</button><button className="secondaryButton" onClick={testAi} type="button">测试连接</button></div>
        </form>
        <form className="modulePanel profileForm" onSubmit={saveMailbox}>
          <h3>邮箱配置边界</h3>
          <div className="settingsStatus"><span>当前状态</span><strong>{mailboxStatus}</strong></div>
          <label><span>邮箱名称</span><input value={mailboxForm.label} onChange={(event) => setMailboxForm({ ...mailboxForm, label: event.target.value })} /></label>
          <label><span>发件邮箱</span><input value={mailboxForm.email} onChange={(event) => setMailboxForm({ ...mailboxForm, email: event.target.value })} /></label>
          <label><span>SMTP Host</span><input value={mailboxForm.smtpHost} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpHost: event.target.value })} /></label>
          <label><span>SMTP Port</span><input type="number" min="1" max="65535" value={mailboxForm.smtpPort} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpPort: event.target.value })} /></label>
          <label>
            <span>连接模式</span>
            <select value={mailboxForm.status} onChange={(event) => setMailboxForm({ ...mailboxForm, status: event.target.value })}>
              <option value="mock_connected">Mock 连接（演示）</option>
              <option value="connected">真实 SMTP</option>
              <option value="disabled">停用</option>
            </select>
          </label>
          <label><span>SMTP 用户名</span><input value={mailboxForm.smtpUser} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpUser: event.target.value })} placeholder="通常为完整邮箱地址" /></label>
          <label><span>SMTP 授权码</span><input type="password" value={mailboxForm.smtpPass} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpPass: event.target.value })} placeholder="保存后不回显；留空表示沿用本地已保存授权码" /></label>
          <label><span>发件人名称</span><input value={mailboxForm.senderName} onChange={(event) => setMailboxForm({ ...mailboxForm, senderName: event.target.value })} /></label>
          <label className="checkLine"><input type="checkbox" checked={mailboxForm.smtpSecure} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpSecure: event.target.checked })} /><span>使用 SSL/TLS secure 连接（常见 465 端口开启）</span></label>
          <p className="moduleCopy">SMTP 授权码应只保存在用户电脑的本地部署环境或后续加密密钥存储中，不写入客户表格、页面状态或导出文件。所有邮件发送前均需人工确认。</p>
          <div className="inlineActions"><button className="primaryButton" type="submit">保存邮箱配置</button><button className="secondaryButton" onClick={testMailbox} type="button">测试 SMTP</button></div>
        </form>
      </section>
      {message && <p className="saveToast">{message}</p>}
    </section>
  );
}
