import { X } from "lucide-react";
import { PLAN_INFO } from "../data/mock.js";

// 升级引导弹窗：后端 403 UPGRADE_REQUIRED 与导航锁定统一入口。
export function LockDialog({ upgrade, onClose }) {
  if (!upgrade) return null;
  const targetKey = upgrade.requiredPlan || (upgrade.currentPlan === "explorer" ? "growth" : "conversion");
  const targetName = upgrade.requiredPlanName || PLAN_INFO.find((plan) => plan.key === targetKey)?.name || "更高套餐";

  return (
    <div className="dialogBackdrop" role="presentation" onMouseDown={onClose}>
      <section className="upgradeDialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="dialogClose" onClick={onClose} aria-label="关闭" type="button"><X size={18} /></button>
        <div className="udHead">
          <p className="eyebrow">UPGRADE</p>
          <h2>{upgrade.featureLabel ? `「${upgrade.featureLabel}」属于${targetName}` : `升级到${targetName}`}</h2>
          <p>{upgrade.message || "该能力未包含在当前套餐内；升级后立即解锁，不影响已有工作流。"}</p>
        </div>
        <div className="udBody">
          <div className="udPlans">
            {PLAN_INFO.map((plan) => (
              <div key={plan.key} className={`udPlan ${plan.key === targetKey ? "target" : ""}`}>
                <strong>{plan.name}{plan.key === targetKey ? " ← 推荐" : ""}</strong>
                <div className="pp">¥{plan.price}</div>
                <small>{plan.blurb}</small>
              </div>
            ))}
          </div>
          <p className="udNote">本地部署一次性买断，数据保存在用户自己的电脑。升级由管理员在后台为账号分配套餐。</p>
          <div className="dialogActions">
            <button className="secondaryButton" onClick={onClose} type="button">暂不需要</button>
            <button className="primaryButton" onClick={onClose} type="button">预约升级演示</button>
          </div>
        </div>
      </section>
    </div>
  );
}
