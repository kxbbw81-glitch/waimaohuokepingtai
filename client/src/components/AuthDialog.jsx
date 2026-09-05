import { useState } from "react";
import { ArrowUpRight, X } from "lucide-react";

export function AuthDialog({ canClose = false, onClose, onGuest, onAdmin }) {
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("");
  const [adminOpen, setAdminOpen] = useState(false);
  const [error, setError] = useState("");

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
    <div className="dialogBackdrop authPageBackdrop" role="presentation" onMouseDown={closeIfAllowed}>
      <aside className="authBrandPanel" aria-label="平台说明">
        <div className="authBrandLogo">
          <span>AI</span>
          <strong>AI外贸开发平台</strong>
        </div>
        <div className="authBrandCopy">
          <p className="eyebrow">PUBLIC ENTRY · 4.1</p>
          <h1>先体验。<br />再决定是否登录。</h1>
          <p>无需账号，也无需管理员密码。输入产品与目标市场，先看一轮真实结果。</p>
        </div>
        <ol className="authBrandSteps">
          <li><span>01</span><strong>无需注册，直接开始公开体验</strong></li>
          <li><span>02</span><strong>结果按当前浏览器独立保存</strong></li>
          <li><span>03</span><strong>管理员后台仅供平台所有者使用</strong></li>
        </ol>
      </aside>

      <section className="authDialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        {canClose && <button className="dialogClose authClose" onClick={onClose} type="button" aria-label="关闭登录页"><X size={16} /></button>}
        <p className="eyebrow">PUBLIC TRIAL · NO ACCOUNT</p>
        <h2>先开始访客体验</h2>
        <p className="authLead">无需注册、无需管理员账号，直接进入独立的公开体验工作台。</p>

        <button className="guestLogin" onClick={onGuest} type="button">
          <span>
            <strong>立即开始访客体验</strong>
            <small>无需注册 · 当前浏览器独立保存 · 固定体验 20 家</small>
          </span>
          <ArrowUpRight size={22} />
        </button>

        <div className="authMiniSteps" aria-label="访客体验步骤">
          <span><b>01</b>输入产品与目标市场</span>
          <span><b>02</b>查看真实检索进度</span>
          <span><b>03</b>核验客户与开发信</span>
        </div>

        <div className="authDivider"><span>平台所有者入口</span></div>

        {!adminOpen ? (
          <section className="adminCollapsed">
            <div>
              <p className="eyebrow">OWNER ONLY</p>
              <strong>管理员登录</strong>
              <span>仅用于管理访客任务、额度与服务器设置。</span>
            </div>
            <button className="secondaryButton" onClick={() => setAdminOpen(true)} type="button">打开管理员登录</button>
          </section>
        ) : (
          <form className="adminForm" onSubmit={submitAdmin}>
            <strong>管理员登录</strong>
            <label><span>邮箱</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label><span>密码</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="输入管理员密码" /></label>
            {error && <p className="formError">{error}</p>}
            <div className="inlineActions">
              <button className="primaryButton" type="submit">登录管理员</button>
              <button className="secondaryButton" onClick={() => setAdminOpen(false)} type="button">收起</button>
            </div>
          </form>
        )}

        <p className="authFootnote">访客不需要也不应使用管理员账号。共享电脑给别人体验前，请先退出管理员账号。</p>
      </section>
    </div>
  );
}
