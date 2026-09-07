import { useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { request } from "../api.js";
import { requestId } from "../utils/requestId.js";

export function AdminUsers({ users, plans, onChanged }) {
  const [query, setQuery] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [page, setPage] = useState(0);
  const [grant, setGrant] = useState(null);
  const [access, setAccess] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const filtered = users.filter((user) => (!planFilter || user.plan.key === planFilter) &&
    [user.trial?.guest_id, user.experienceCode, user.email, user.plan.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const current = Math.min(page, pages - 1);

  async function changePlan(user, plan) {
    setBusy(true); setError(""); setMessage("");
    try {
      await request(`/admin/users/${user.id}/plan`, { method: "PUT", body: { plan } });
      setMessage("套餐已变更；如已收到费用，请到财务汇总登记收款。");
      await onChanged();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function addQuota(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const result = await request(`/admin/users/${grant.user.id}/trial-quota`, {
        method: "POST", body: { groups: Number(grant.groups), requestId: grant.requestId }
      });
      setMessage(`已为 ${result.trial.guest_id} 增加 ${result.groupsAdded} 次体验（${result.customersAdded} 家），剩余 ${result.trial.remaining_quota} 家。`);
      setGrant(null);
      await onChanged();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function saveAccess(event) {
    event.preventDefault();setBusy(true);setError("");
    try {
      await request(`/admin/users/${access.user.id}/access`, {method:"PUT",body:{mode:access.mode,note:access.note,requestId:access.requestId}});
      setAccess(null);setMessage("授权状态已更新；收款仍需独立核对登记。");await onChanged();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }

  return <section className="adminSection" aria-label="用户与套餐">
    <div className="adminToolbar">
      <label className="adminSearch"><Search size={16} /><input aria-label="搜索用户" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder="体验编号、邮箱或套餐" /></label>
      <select aria-label="筛选套餐" value={planFilter} onChange={(e) => { setPlanFilter(e.target.value); setPage(0); }}><option value="">全部套餐</option>{plans.map((plan) => <option key={plan.key} value={plan.key}>{plan.name}</option>)}</select>
      <span className="mutedCopy">共 {filtered.length} 位 · 1 次体验 = 20 家客户</span>
    </div>
    {message && <p className="saveToast" role="status">{message}</p>}
    {error && !grant && !access && <p className="formError" role="alert">{error}</p>}
    <div className="adminDataScroll"><table className="adminDataTable"><thead><tr><th>用户 / 体验编号</th><th>角色</th><th>当前套餐</th><th>剩余体验名额</th><th>体验授权</th><th>创建时间</th></tr></thead>
      <tbody>{filtered.slice(current * 10, (current + 1) * 10).map((user) => <tr key={user.id}>
        <td><strong>{user.trial?.guest_id || user.experienceCode}</strong>{user.email && <small>{user.email}</small>}</td>
        <td>{user.role === "admin" ? "管理员" : <><strong>{user.accessMode === "licensed" ? "正式授权" : "体验用户"}</strong><button className="textButton" disabled={busy} onClick={()=>{setError("");setAccess({user,mode:user.accessMode === "licensed" ? "trial" : "licensed",note:"",requestId:requestId()});}}>变更授权</button></>}</td>
        <td>{user.role === "admin" ? "全部能力" : <select aria-label={`变更 ${user.trial?.guest_id || user.experienceCode} 套餐`} disabled={busy} value={user.plan.key} onChange={(e) => changePlan(user, e.target.value)}>{plans.map((plan) => <option key={plan.key} value={plan.key}>{plan.name} ¥{plan.price}</option>)}</select>}</td>
        <td>{user.accessMode === "licensed" ? "正式授权 · 开发总量不限" : user.trial ? <><strong className={user.trial.remaining_quota === 0 ? "quotaZero" : ""}>{user.trial.remaining_quota} 家</strong><small>可完整开发 {Math.floor(user.trial.remaining_quota / 20)} 次{user.trial.is_blocked ? " · 已限制" : ""}</small></> : "不受限制"}</td>
        <td>{user.trial && user.accessMode !== "licensed" && <button className="secondaryButton adminAction" disabled={busy} type="button" onClick={() => { setError(""); setGrant({ user, groups: 1, requestId: requestId() }); }}><Plus size={14} />增加体验</button>}</td>
        <td>{new Date(user.createdAt).toLocaleString("zh-CN")}</td>
      </tr>)}</tbody></table>{!filtered.length && <p className="mutedCopy">没有匹配用户。</p>}</div>
    <div className="adminPager"><span>第 {current + 1} / {pages} 页</span><button className="iconButton" aria-label="上一页用户" title="上一页" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button><button className="iconButton" aria-label="下一页用户" title="下一页" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button></div>
    {access && createPortal(<div className="dialogBackdrop"><form className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="access-title" onSubmit={saveAccess}><h3 id="access-title">变更客户授权</h3><p>{access.user.trial?.guest_id || access.user.experienceCode}</p><label>授权模式<select aria-label="授权模式" value={access.mode} disabled={busy} onChange={e=>setAccess({...access,mode:e.target.value,requestId:requestId()})}><option value="trial">体验：按客户名额限制</option><option value="licensed">正式授权：开发总量不限</option></select></label><p>套餐仍决定单次、并发及功能权限；正式授权不自动登记收入，也不解除停用限制。</p><label>授权依据<input required minLength={2} maxLength={500} value={access.note} disabled={busy} onChange={e=>setAccess({...access,note:e.target.value,requestId:requestId()})}/></label>{error&&<p className="formError">{error}</p>}<div className="adminToolbar"><button type="button" className="secondaryButton" disabled={busy} onClick={()=>setAccess(null)}>取消</button><button className="primaryButton" disabled={busy}>确认变更授权</button></div></form></div>,document.body)}
    {grant && createPortal(<div className="dialogBackdrop"><form className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="grant-title" onSubmit={addQuota}>
      <button className="dialogClose" aria-label="关闭体验授权" disabled={busy} onClick={() => setGrant(null)} type="button"><X size={18} /></button>
      <h3 id="grant-title">增加体验次数</h3><p>客户：<strong>{grant.user.trial.guest_id}</strong></p>
      <label>增加次数<input type="number" min="1" max="100" required disabled={busy} value={grant.groups} onChange={(e) => setGrant({ ...grant, groups: e.target.value, requestId: requestId() })} /></label>
      <p>本次增加 <strong>{Number(grant.groups || 0) * 20} 家</strong>客户名额（1 次 = 20 家）。{grant.user.trial.is_blocked && "该客户同时解除体验限制。"}</p>
      {error && <p className="formError" role="alert">{error}</p>}
      <button className="primaryButton" type="submit" disabled={busy}>{busy ? "正在授权…" : "确认增加"}</button>
    </form></div>, document.body)}
  </section>;
}
