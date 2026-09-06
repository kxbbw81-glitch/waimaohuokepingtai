import { useState } from "react";
import { X, Copy, MessageCircle, Mail, Phone } from "lucide-react";
import { PLAN_INFO } from "../data/mock.js";

const CONTACT = {
  wechat: "dream938382",
  email: "kxbbw@foxmail.com",
  phone: "+86 130-1875-6615"
};

export function LockDialog({ upgrade, onClose }) {
  const [showContact, setShowContact] = useState(false);
  const [copied, setCopied] = useState("");
  if (!upgrade) return null;
  const targetKey = upgrade.requiredPlan || (upgrade.currentPlan === "explorer" ? "growth" : "conversion");
  const targetName = upgrade.requiredPlanName || PLAN_INFO.find((plan) => plan.key === targetKey)?.name || "更高套餐";

  function copyText(text, label) {
    navigator.clipboard?.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(""), 2000);
  }

  return (
    <div className="dialogBackdrop" role="presentation" onMouseDown={onClose}>
      <section className="upgradeDialog" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <button className="dialogClose" onClick={onClose} aria-label="关闭" type="button"><X size={18} /></button>
        <div className="udHead">
          <p className="eyebrow">UPGRADE</p>
          <h2>{upgrade.featureLabel ? `「${upgrade.featureLabel}」属于${targetName}` : `升级到${targetName}`}</h2>
          <p>{upgrade.message || `该能力未包含在当前套餐内；升级后立即解锁，不影响已有工作流。`}</p>
        </div>
        <div className="udBody">
          <div className="udPlans" id="udPlans">
            {PLAN_INFO.map((plan) => (
              <div key={plan.key} className={`udPlan ${plan.key === targetKey ? "target" : ""}`}>
                <strong>{plan.name}{plan.key === targetKey ? " ← 推荐" : ""}</strong>
                <div className="pp">¥{plan.price}</div>
                <small>{plan.blurb}</small>
              </div>
            ))}
          </div>

          {showContact ? (
            <div className="udContactPanel">
              <h4>联系客服 · 预约升级演示</h4>
              <p className="udContactHint">请提供你的体验编号和需求场景，客服会安排演示。</p>
              <div className="udContactRow">
                <MessageCircle size={14} />
                <span>微信：</span>
                <b className="mono">{CONTACT.wechat}</b>
                <button className="udCopyBtn" onClick={() => copyText(CONTACT.wechat, "wechat")} type="button">
                  <Copy size={11} /> {copied === "wechat" ? "已复制" : "复制"}
                </button>
              </div>
              <div className="udContactRow">
                <Mail size={14} />
                <span>邮箱：</span>
                <b>{CONTACT.email}</b>
                <button className="udCopyBtn" onClick={() => copyText(CONTACT.email, "email")} type="button">
                  <Copy size={11} /> {copied === "email" ? "已复制" : "复制"}
                </button>
              </div>
              <div className="udContactRow">
                <Phone size={14} />
                <span>电话：</span>
                <b>{CONTACT.phone}</b>
              </div>
              <p className="udContactTip">工作日 9:00–18:00 · 演示约 30 分钟 · 远程协助</p>
            </div>
          ) : (
            <div className="udNote">
              本地部署一次性买断，数据保存在用户自己的电脑。升级由管理员在后台为账号分配套餐。
              <button className="udContactLink" onClick={() => setShowContact(true)} type="button">点击查看联系方式 →</button>
            </div>
          )}

          <div className="udActions">
            <button className="cancelBtn" onClick={onClose} type="button">暂不需要</button>
            {showContact
              ? <button className="okBtn" onClick={onClose} type="button">知道了</button>
              : <button className="okBtn" onClick={() => setShowContact(true)} type="button">预约升级演示</button>}
          </div>
        </div>
      </section>
    </div>
  );
}
