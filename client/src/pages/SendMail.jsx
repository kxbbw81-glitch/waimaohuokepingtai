import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, X, Send, Settings } from "lucide-react";
import { request } from "../api.js";

export function SendMail({plan,onError}) {
  const [drafts,setDrafts]=useState([]),[mailboxes,setMailboxes]=useState([]),[sent,setSent]=useState([]);
  const [mailboxId,setMailboxId]=useState(""),[preview,setPreview]=useState(null),[approval,setApproval]=useState(null);
  const [evidence,setEvidence]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[message,setMessage]=useState("");
  const can=plan?.isAdmin||plan?.features?.email_send;
  async function load(){
    const [d,m,s]=await Promise.all([request("/email-drafts"),request("/mailboxes"),request("/sent-emails")]);
    setDrafts(d.drafts);setMailboxes(m.mailboxes);setSent(s.sentEmails);setMailboxId(id=>id||m.mailboxes.find(m=>m.status!=="disabled")?.id||"");
  }
  function failure(e){setError(e.message);onError?.(e);}
  useEffect(()=>{if(can)load().catch(failure);},[can]);
  async function approve(event){
    event.preventDefault();setBusy(true);setError("");
    try {setApproval(await request(`/email-drafts/${preview.id}/approve`,{method:"POST",body:{mailboxId,revision:preview.revision,recipientEmail:preview.contactEmail,evidenceUrl:evidence,confirmed}}));}
    catch(e){failure(e);}finally{setBusy(false);}
  }
  async function send(){
    setBusy(true);setError("");
    try{
      const data=await request(`/email-drafts/${preview.id}/send`,{method:"POST",body:{mailboxId,approvalId:approval.approvalId}});
      setMessage(data.sentEmail.status==="sent_mock"?"模拟发送完成，没有向客户发出邮件。":"SMTP已接受邮件，请结合发件箱核对投递状态。");
      setPreview(null);setApproval(null);await load();
    }catch(e){failure(e);setApproval(null);await load().catch(()=>{});}finally{setBusy(false);}
  }
  const today=new Date().toLocaleDateString("en-CA");
  const count=sent.filter(s=>new Date(s.sent_at).toLocaleDateString("en-CA")===today).length;
  const mailbox=mailboxes.find(m=>m.id===mailboxId);
  if(!can)return <section className="emptyState"><h2>邮件发送</h2><p>需要转化版授权。体验账号不连接真实邮箱发送。</p></section>;
  return <section className="view"><div className="viewHeading"><div><h2>邮件发送</h2><p>核对公开商务邮箱和草稿正文后，再确认发送。</p></div><a className="secondaryButton adminAction" href="#profile"><Settings size={16}/>邮箱配置</a></div>
    <div className="usageStrip"><span className="usageChip">今日发送 <b>{count} / {plan?.quotas?.dailySendLimit} 封</b></span></div>
    {error&&!preview&&<p className="formError" role="alert">{error}</p>}{message&&<p className="saveToast" role="status">{message}</p>}
    <section className="modulePanel"><div className="panelBody"><label className="mailboxPick">发件邮箱<select aria-label="发件邮箱" value={mailboxId} onChange={e=>setMailboxId(e.target.value)}><option value="">请选择邮箱</option>{mailboxes.map(m=><option key={m.id} value={m.id} disabled={m.status==="disabled"}>{m.email} · {m.status==="connected"?"真实SMTP":m.status==="disabled"?"已停用":"仅模拟"}</option>)}</select></label>
      {!mailboxes.length&&<p>尚未配置邮箱，请先进入邮箱配置。</p>}
      {drafts.filter(d=>d.status!=="sent_locked").map(d=><article className="wbCustomer" key={d.id}><div><strong>{d.company}</strong><span>{d.subject}</span>{d.productionReview==="pending"&&<p>待开发信生产台审核</p>}{["sending","send_uncertain"].includes(d.status)&&<p className="formError">发送处理中或结果待人工核对，已锁定以防重复发送。</p>}</div><button className="secondaryButton adminAction" disabled={!mailboxId||d.status!=="draft"||d.productionReview==="pending"} onClick={()=>{setPreview(d);setApproval(null);setConfirmed(false);setEvidence("");setError("");}}><Eye size={16}/>预览并确认</button></article>)}
      <h3>发送记录</h3><div className="adminDataScroll"><table className="adminDataTable"><thead><tr><th>时间</th><th>收件人</th><th>状态</th></tr></thead><tbody>{sent.map(s=><tr key={s.id}><td>{new Date(s.sent_at).toLocaleString("zh-CN")}</td><td>{s.recipient_email}</td><td>{s.status==="sent_mock"?"模拟，未实际发出":"SMTP已接受"}</td></tr>)}</tbody></table></div>
    </div></section>
    {preview&&createPortal(<div className="dialogBackdrop"><form className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="send-preview-title" onSubmit={approve}>
      <button type="button" className="dialogClose" aria-label="关闭发送预览" disabled={busy} onClick={()=>setPreview(null)}><X size={18}/></button><h3 id="send-preview-title">发送前预览</h3>
      <p>发件人：{mailbox?.email} · {mailbox?.status==="connected"?"真实发送":"模拟，不实际发出"}</p><p>收件人：<strong>{preview.contactEmail||"未填写，无法发送"}</strong></p>
      <label>主题<input value={preview.subject} readOnly/></label><label>正文<textarea rows={9} value={preview.body} readOnly/></label>
      <label>公开商务邮箱证据来源<input type="url" required value={evidence} disabled={busy||Boolean(approval)} onChange={e=>setEvidence(e.target.value)} placeholder="https://buyer-company.com/contact"/></label>
      <label className="adminCheck"><input type="checkbox" required checked={confirmed} disabled={busy||Boolean(approval)} onChange={e=>setConfirmed(e.target.checked)}/>我已核验公开商务邮箱，复核正文、价格、交期和承诺；收件人未退订。</label>
      {error&&<p className="formError" role="alert">{error}</p>}
      {approval?<><p>确认有效期10分钟。正文或收发件配置变化后需重新预览。</p><button type="button" className="primaryButton adminAction" disabled={busy} onClick={send}><Send size={16}/>{busy?"提交中":approval.mode==="mock"?"确认模拟发送":"再次确认并发送"}</button></>:<button className="primaryButton" disabled={busy||!preview.contactEmail}>{busy?"核对中":"确认当前草稿与收件人"}</button>}
    </form></div>,document.body)}
  </section>;
}
