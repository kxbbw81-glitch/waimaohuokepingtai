import { X, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";

// 额度耗尽弹窗：高亮体验编号 + 复制 + 联系管理员
export function QuotaExhaustedModal({ guestId, onClose }) {
  const [copied, setCopied] = useState(false);

  function copyId() {
    navigator.clipboard?.writeText(guestId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="quotaModalBackdrop" role="presentation">
      <div className="quotaModal" role="dialog" aria-modal="true">
        <button className="quotaModalClose" onClick={onClose} type="button" aria-label="关闭"><X size={16} /></button>
        <p className="quotaModalTag">TRIAL EXHAUSTED</p>
        <h2>体验额度已用完</h2>
        <p className="quotaModalDesc">你已用完全部免费体验额度。旧结果不会删除，管理员授权后可继续使用。</p>
        <div className="quotaModalIdBox">
          <span className="quotaModalIdLabel">你的体验编号</span>
          <div className="quotaModalIdRow">
            <strong className="mono">{guestId}</strong>
            <button className="quotaModalCopyBtn" onClick={copyId} type="button">
              <Copy size={13} /> {copied ? "已复制" : "复制体验编号"}
            </button>
          </div>
        </div>
        <p className="quotaModalTip">请把体验编号提供给管理员，管理员可人工授权再体验一次。</p>
        <div className="quotaModalActions">
          <button
            className="quotaModalBtnWechat"
            onClick={() => window.open("https://work.weixin.qq.com/", "_blank")}
            type="button"
          >
            <MessageCircle size={14} /> 联系管理员（微信）
          </button>
          <button className="quotaModalBtnOk" onClick={onClose} type="button">我知道了</button>
        </div>
      </div>
    </div>
  );
}
