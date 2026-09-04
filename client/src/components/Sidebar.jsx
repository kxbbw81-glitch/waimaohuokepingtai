import { Building2, LockKeyhole, ShieldCheck } from "lucide-react";
import { navItems } from "../data/mock.js";

export function Sidebar({ activeView, onNavigate, counts, user }) {
  const isAdmin = user?.role === "admin";
  return (
    <aside className="sidebar" aria-label="公开体验导航">
      <button className="brand" onClick={() => onNavigate("dashboard")} aria-label="回到工作台">
        <span className="brandMark">AI</span>
        <span>
          <strong>AI 外贸客户开发平台</strong>
          <small>LOCAL WORKBENCH · 4.1</small>
        </span>
      </button>

      <nav className="primaryNav">
        {navItems.map(([key, code, label, locked]) => {
          const lockedForUser = locked && !isAdmin;
          return (
          <button
            key={key}
            className={`navItem ${activeView === key ? "isActive" : ""}`}
            onClick={() => onNavigate(key, lockedForUser ? label : null)}
            type="button"
          >
            <span className="navCode">{code}</span>
            <span>{label}</span>
            {key === "leads" && <b>{counts.leads}</b>}
            {key === "outreach" && <b>{counts.outreach}</b>}
            {lockedForUser && <LockKeyhole size={13} />}
          </button>
          );
        })}
      </nav>

      <div className="sidebarFoot">
        <button className="profileLink" onClick={() => onNavigate("profile", isAdmin ? null : "AI/provider 设置")} type="button">
          <span className="companyAvatar"><Building2 size={16} /></span>
          <span><strong>企业与 AI 设置</strong><small>{isAdmin ? "管理员可编辑" : "管理员权限"}</small></span>
          {!isAdmin && <LockKeyhole size={13} />}
        </button>
        <p><ShieldCheck size={13} /> 本地部署工作台。公开体验只检索公开网页，不连接邮箱、不自动发送邮件。</p>
      </div>
    </aside>
  );
}
