import { useState } from "react";

export function AuthDialog({ onClose, onGuest, onAdmin }) {
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("Admin@123456");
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

  return (
    <div className="dialogBackdrop" role="presentation" onMouseDown={onClose}>
      <section className="authDialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <p className="eyebrow">ACCESS CONTROL</p>
        <h2>选择登录入口</h2>
        <div className="authGrid">
          <button className="guestLogin" onClick={onGuest} type="button">
            <strong>访客体验口</strong>
            <span>可体验完整客户开发流程；试用状态下不连接真实邮箱、不直接发送邮件。</span>
          </button>
          <form className="adminForm" onSubmit={submitAdmin}>
            <strong>管理员入口</strong>
            <label><span>邮箱</span><input value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label><span>密码</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            {error && <p className="formError">{error}</p>}
            <button className="primaryButton" type="submit">登录管理员</button>
          </form>
        </div>
      </section>
    </div>
  );
}
