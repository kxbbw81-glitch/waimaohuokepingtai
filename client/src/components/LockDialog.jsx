import { X } from "lucide-react";

export function LockDialog({ feature, session, onClose }) {
  if (!feature) return null;
  return (
    <div className="dialogBackdrop" role="presentation" onMouseDown={onClose}>
      <section className="planDialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <button className="dialogClose" onClick={onClose} aria-label="关闭" type="button"><X size={18} /></button>
        <p className="eyebrow">LICENSE BOUNDARY</p>
        <h2>正式版功能</h2>
        <p className="lockFeature">{feature}属于正式版功能。</p>
        <p className="lockDetail">公开体验不会连接邮箱、发送邮件、导入敏感文件、修改 provider 或写入跟进记录。管理员账号可查看全部模拟管理能力。</p>
        <div className="experiencePanel">
          <span>体验编号</span>
          <strong>{session?.experienceCode || "—"}</strong>
          <small>联系管理员获取再次授权</small>
        </div>
        <div className="dialogActions">
          <button className="secondaryButton" onClick={onClose} type="button">我知道了</button>
          <button className="primaryButton" type="button">联系管理员</button>
        </div>
      </section>
    </div>
  );
}
