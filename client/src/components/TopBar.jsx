import { LogOut, UserRoundCog } from "lucide-react";
import { viewMeta } from "../data/mock.js";

export function TopBar({ activeView, session, user, onQuota, onAdminLogin, onLogout }) {
  const [kicker, title] = viewMeta[activeView] || viewMeta.dashboard;

  return (
    <>
      <div className="guestStrip">
        <strong>{user?.role === "admin" ? "管理员模式" : "访客模式"}</strong>
        <span>体验编号 <b>{session?.experienceCode || "—"}</b></span>
        <span>本地部署不限总量 · 每次最多 20 家</span>
      </div>
      <header className="workspaceBar">
        <div>
          <p className="eyebrow">{kicker}</p>
          <h1>{title}</h1>
        </div>
        <div className="workspaceActions">
          <span className="liveChip"><i /> 公开结果</span>
          <button className="quotaButton" onClick={onQuota} type="button">
            <span>平台不限制开发总量</span>
            <small>实际消耗受 AI 模型、搜索服务额度及限速影响</small>
          </button>
          <button className="iconButton" title="管理员入口" onClick={onAdminLogin} type="button">
            <UserRoundCog size={18} />
          </button>
          {user && (
            <button className="iconButton" title="退出登录" onClick={onLogout} type="button">
              <LogOut size={18} />
            </button>
          )}
        </div>
      </header>
    </>
  );
}
