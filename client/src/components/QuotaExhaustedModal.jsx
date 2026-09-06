import { X, Copy, MessageCircle, Mail } from "lucide-react";
import { useState } from "react";

// 额度耗尽弹窗：高亮体验编号 + 复制 + 联系管理员
export function QuotaExhaustedModal({ guestId, remainingQuota = 0, onClose }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function copyText(text, label) {
    setCopyError("");
    setCopied(false);
    try {
      // IP + HTTP 部署不支持 Clipboard API 时，使用手动选中文本的兼容方式。
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement("textarea");
        field.value = text;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        try {
          field.select();
          if (!document.execCommand("copy")) throw new Error("复制失败");
        } finally {
          field.remove();
        }
      }
      setCopied(label);
    } catch {
      setCopyError("无法自动复制，请选中编号或微信号手动复制。");
    }
  }

  return (
    <div className="quotaModalBackdrop" role="presentation">
      <div className="quotaModal" role="dialog" aria-modal="true">
        <button className="quotaModalClose" onClick={onClose} type="button" aria-label="关闭"><X size={16} /></button>
        <p className="quotaModalTag">TRIAL EXHAUSTED</p>
        <h2>{remainingQuota > 0 ? "客户线索体验额度不足" : "客户线索体验额度已用完"}</h2>
        <p className="quotaModalDesc">免费体验共 20 家客户，单次默认开发 20 家，按目标客户数量占用名额。{remainingQuota > 0 ? `当前还可开发 ${remainingQuota} 家，请减少目标数量或联系管理员加量。` : "当前名额已用完，请联系管理员加量。"}已有结果仍可查看。</p>
        <div className="quotaModalIdBox">
          <span className="quotaModalIdLabel">你的体验编号</span>
          <div className="quotaModalIdRow">
            <strong className="mono">{guestId}</strong>
            <button className="quotaModalCopyBtn" onClick={() => copyText(guestId, "id")} type="button">
              <Copy size={13} /> {copied === "id" ? "已复制" : "复制体验编号"}
            </button>
          </div>
        </div>
        <p className="quotaModalTip">请把体验编号提供给管理员；再体验一组 20 家，需要增加 20 家客户名额。</p>
        <div className="quotaModalContact">
          <div className="quotaModalContactRow"><MessageCircle size={13} /> 微信 <b className="mono">dream938382</b>
            <button className="quotaModalCopyBtn" onClick={() => copyText("dream938382", "wx")} type="button"><Copy size={11} /> {copied === "wx" ? "已复制" : "复制"}</button>
          </div>
          <div className="quotaModalContactRow"><Mail size={13} /> 邮箱 <b>kxbbw@foxmail.com</b></div>
        </div>
        {copyError && <p role="alert">{copyError}</p>}
        <div className="quotaModalActions">
          <button
            className="quotaModalBtnWechat"
            onClick={() => copyText("dream938382", "wx")}
            type="button"
          >
            <MessageCircle size={14} /> {copied === "wx" ? "管理员微信已复制" : "联系管理员"}
          </button>
          <button className="quotaModalBtnOk" onClick={onClose} type="button">我知道了</button>
        </div>
      </div>
    </div>
  );
}
