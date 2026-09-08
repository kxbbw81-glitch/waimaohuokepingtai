import { MODULE_PLAN_LABEL, navGroups } from "../data/mock.js";
import { Lock } from "lucide-react";

export function Sidebar({ activeView, onNavigate, counts, user, onUpgrade }) {
  const plan = user?.plan;
  const features = plan?.features || {};
  const isAdmin = user?.role === "admin";
  const quotas = plan?.quotas || {};

  function locked(item) {
    return Boolean(item.module) && !isAdmin && !features[item.module];
  }

  return (
    <aside className="sidebar" aria-label="平台导航">
      <button className="brand" onClick={() => onNavigate("dashboard")} aria-label="回到工作台">
        <span className="brandMark">AI</span>
        <span>
          <strong>少宇AI智能外贸平台</strong>
          <small>LOCAL WORKBENCH · V5</small>
        </span>
      </button>

      <nav className="primaryNav">
        {user?.accountType === "customer_admin" && <button type="button" className={`navItem ${activeView === "license" ? "isActive" : ""}`} onClick={() => onNavigate("license")}><Lock size={16} /><span>账号与授权</span></button>}
        {navGroups.map((group) => (
          <div key={group.group}>
            <p className="navGroupLabel">{group.group}</p>
            {group.items.map((item) => {
              const isLocked = locked(item);
              // 独立付费服务不等同于套餐升级，仍可进入查看其免费与付费方案。
              const isPaidService = item.paidService && !isAdmin;
              const count = item.key === "leads" ? counts.leads : item.key === "outreach" ? counts.outreach : null;
              return (
                <button
                  key={item.key}
                  aria-label={item.label}
                  title={isPaidService ? `${item.label} · 单独付费服务` : item.label}
                  className={`navItem ${activeView === item.key ? "isActive" : ""} ${isLocked || isPaidService ? "isLocked" : ""}`}
                  onClick={() => (isLocked ? onUpgrade({ feature: item.module, source: "nav" }) : onNavigate(item.key))}
                  type="button"
                >
                  <span className="navIcon">{item.icon}</span>
                  <span>{item.label}</span>
                  {count ? <b>{count}</b> : null}
                  {isLocked && <span className="planBadge">🔒 {MODULE_PLAN_LABEL[item.module]}</span>}
                  {isPaidService && <span className="planBadge paidServiceBadge" aria-label="单独付费"><Lock size={10} aria-hidden="true" /><span>单独付费</span></span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {isAdmin ? (
        <div className="sidebarFoot">
          <button className="profileLink" onClick={() => onNavigate("admin")} type="button">
            <span className="companyAvatar">♛</span>
            <span><strong>管理员后台</strong><small>用户 · 套餐 · 任务审计</small></span>
          </button>
        </div>
      ) : (
        <div className="planCard">
          <div className="pcName"><strong>{plan?.name || "探客版"}</strong><span>¥{plan?.price ?? 299}</span></div>
          <p className="pcQuota">
            单次 <b>{quotas.maxBatchSize ?? 20} 家</b> · 并发 <b>{quotas.concurrentTasks ?? 1} 组</b><br />
            获客 Skill <b>{quotas.skillCount ?? 1} 套</b> · 台账 <b>{quotas.customerLedgerLimit === null || quotas.customerLedgerLimit === undefined ? "不限" : quotas.customerLedgerLimit}</b> 条
          </p>
          {plan?.key === "conversion" ? (
            <button className="upgradeBtn allPlans" onClick={() => onNavigate("trial")} type="button">已是最高套餐 ✓</button>
          ) : (
            <button className="upgradeBtn" onClick={() => onUpgrade({ source: "planCard" })} type="button">
              升级{plan?.key === "explorer" ? "增长" : "转化"}版 →
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
