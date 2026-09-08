import { useState } from "react";
import { ArrowUpRight, X, Shield, Zap, Database, Lock } from "lucide-react";

const pageContent = {
  leftSection: {
    tag: "AI-POWERED CRM · QUICK ENTRY",
    title: "无需注册，直接生成你的第一批外贸客户",
    subtitle: "输入产品与目标市场，智能检索全球潜在买家，即刻体验完整获客流程。",
    features: [
      { id: "01", title: "免密试用", desc: "零门槛直接进入工作台，不收集个人信息", icon: Zap },
      { id: "02", title: "真实数据", desc: "实时检索海关与企业数据，精准匹配开发信", icon: Database },
      { id: "03", title: "数据隔离", desc: "体验记录基于本地浏览器独立保存，安全可控", icon: Lock }
    ]
  },
  rightSection: {
    guestMode: {
      tag: "TRY IT NOW · NO REGISTRATION",
      title: "开启免费访客体验",
      description: "无需注册账号，直接进入独立公开工作台体验完整获客流程。",
      buttonText: "立即开始体验",
      buttonSubtext: "已为你预置 20 家真实潜在客户额度 · 本地保存",
      steps: [
        { num: "01", text: "输入产品与目标市场" },
        { num: "02", text: "查看真实检索进度" },
        { num: "03", text: "验证客户并生成开发信" }
      ]
    },
    adminMode: {
      tag: "ADMIN ONLY",
      title: "系统管理员登录",
      description: "仅用于管理体验额度、任务分配与服务器设置。",
      buttonText: "打开管理员登录"
    },
    footerNotice: "注：访客体验无需管理员账号。如需切换账号，请先退出当前管理员状态。"
  }
};

export function AuthDialog({ canClose = false, onClose, onGuest, onAdmin, onCustomer, deploymentMode = "cloud" }) {
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPassword, setCustomerPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("");
  const [adminOpen, setAdminOpen] = useState(false);
  const [error, setError] = useState("");
  const L = pageContent.leftSection;
  const R = pageContent.rightSection;

  async function submitAdmin(event) {
    event.preventDefault();
    setError("");
    try {
      await onAdmin({ email, password });
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  function closeIfAllowed() {
    if (canClose) onClose();
  }

  return (
    <div className="authV2Backdrop" role="presentation" onMouseDown={closeIfAllowed}>
      <aside className="authV2Left" aria-label="产品说明">
        <div className="authV2Brand">
          <span className="authV2Logo">AI</span>
          <strong>少宇AI智能外贸平台</strong>
        </div>
        <p className="authV2Tag">{L.tag}</p>
        <h1 className="authV2Title">{deploymentMode === "customer" ? "你的客户，你的工作台" : L.title}</h1>
        <p className="authV2Subtitle">{deploymentMode === "customer" ? "少宇 AI 智能外贸平台 · 正式客户版" : L.subtitle}</p>
        {deploymentMode !== "customer" && <div className="authV2Features">
          {L.features.map((item) => (
            <div className="authV2Feature" key={item.id}>
              <span className="authV2FeatureIcon"><item.icon size={16} /></span>
              <div>
                <strong>{item.title}</strong>
                <p>{item.desc}</p>
              </div>
            </div>
          ))}
        </div>}
      </aside>

      <section className="authV2Right" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        {canClose && <button className="authV2Close" onClick={onClose} type="button" aria-label="关闭"><X size={16} /></button>}

        <div className="authV2Card">
          <h2>正式客户登录</h2>
          <form className="authV2AdminForm" onSubmit={async event => {
            event.preventDefault(); setError(""); setBusy(true);
            try { await onCustomer({ email: customerEmail, password: customerPassword }); onClose(); }
            catch (err) { setError(err.message); } finally { setBusy(false); }
          }}>
            <label>客户邮箱<input type="email" autoComplete="username" required value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} /></label>
            <label>客户密码<input type="password" autoComplete="current-password" required value={customerPassword} onChange={e => setCustomerPassword(e.target.value)} /></label>
            <button className="authV2PrimaryBtn" disabled={busy} type="submit">{busy ? "正在登录" : "登录工作台"}</button>
          </form>
          {error && <p className="authV2Error" role="alert">{error}</p>}
        </div>
        {deploymentMode !== "customer" && <><div className="authV2Card authV2GuestCard">
          <p className="authV2CardTag">{R.guestMode.tag}</p>
          <h2>{R.guestMode.title}</h2>
          <p className="authV2CardDesc">{R.guestMode.description}</p>
          <button className="authV2PrimaryBtn" onClick={onGuest} type="button">
            {R.guestMode.buttonText}
            <ArrowUpRight size={18} />
          </button>
          <p className="authV2BtnSubtext">{R.guestMode.buttonSubtext}</p>
          <div className="authV2Steps">
            {R.guestMode.steps.map((step) => (
              <span key={step.num}><b>{step.num}</b>{step.text}</span>
            ))}
          </div>
        </div>

        <div className="authV2Card authV2AdminCard">
          <p className="authV2CardTag authV2AdminTag">{R.adminMode.tag}</p>
          <h3>{R.adminMode.title}</h3>
          <p className="authV2CardDesc">{R.adminMode.description}</p>
          {!adminOpen ? (
            <button className="authV2SecondaryBtn" onClick={() => setAdminOpen(true)} type="button">
              <Shield size={14} /> {R.adminMode.buttonText}
            </button>
          ) : (
            <form className="authV2AdminForm" onSubmit={submitAdmin}>
              <label><span>邮箱</span><input value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label><span>密码</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="输入管理员密码" /></label>
              {error && <p className="authV2Error">{error}</p>}
              <div className="authV2Inline">
                <button className="authV2PrimaryBtn authV2Small" type="submit">登录</button>
                <button className="authV2SecondaryBtn" onClick={() => setAdminOpen(false)} type="button">收起</button>
              </div>
            </form>
          )}
        </div>

        <p className="authV2Footnote">{R.footerNotice}</p></>}
      </section>
    </div>
  );
}
