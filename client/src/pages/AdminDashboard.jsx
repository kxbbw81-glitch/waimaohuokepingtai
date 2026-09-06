import { useEffect, useState } from "react";
import { request } from "../api.js";

const PLAN_OPTIONS = [
  { key: "explorer", name: "探客版 ¥299" },
  { key: "growth", name: "增长版 ¥599" },
  { key: "conversion", name: "转化版 ¥999" }
];

export function AdminDashboard({ onSelectTask, onUserChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [skillZipMessage, setSkillZipMessage] = useState("");
  const [skillZipError, setSkillZipError] = useState("");
  const [userPage, setUserPage] = useState(0);
  const USERS_PER_PAGE = 10;

  async function importSkillZip(file) {
    setSkillZipMessage(""); setSkillZipError("");
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
        reader.onerror = () => reject(reader.error || new Error("文件读取失败"));
        reader.readAsDataURL(file);
      });
      const data = await request("/acquisition-skills/import-zip", { method: "POST", body: { fileName: file.name, fileBase64: base64 } });
      setSkillZipMessage(data.message);
      load();
    } catch (err) {
      setSkillZipError(err.message);
    }
  }

  async function load() {
    setError("");
    try {
      const [overview, professional, skillData] = await Promise.all([
        request("/admin/overview"),
        request("/professional/overview"),
        request("/acquisition-skills")
      ]);
      setData({ ...overview, professional, acquisitionSkills: skillData.skills });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function changePlan(user, planKey) {
    setError("");
    try {
      await request(`/admin/users/${user.id}/plan`, { method: "PUT", body: { plan: planKey } });
      setMessage(`已将 ${user.experienceCode} 的套餐调整为 ${PLAN_OPTIONS.find((option) => option.key === planKey)?.name || planKey}。`);
      load();
      onUserChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  if (error && !data) {
    return <section className="emptyState"><strong>无法进入管理员后台</strong><p>{error}</p></section>;
  }
  if (!data) {
    return <section className="emptyState"><strong>正在读取后台数据</strong><p>请稍候。</p></section>;
  }

  const planCounts = data.stats.planCounts || {};
  const totalUserPages = Math.max(1, Math.ceil(data.users.length / USERS_PER_PAGE));
  const safeUserPage = Math.min(userPage, totalUserPages - 1);
  const pageUsers = data.users.slice(safeUserPage * USERS_PER_PAGE, (safeUserPage + 1) * USERS_PER_PAGE);

  return (
    <section className="adminView">
      <div className="viewHeading">
        <div>
          <p className="eyebrow">ADMIN OPERATIONS</p>
          <h2>管理员后台</h2>
          <p>集中管理用户套餐、任务执行状态、线索产出与平台配属。数据来自 SQLite 后端。</p>
        </div>
        <button className="secondaryButton" onClick={load} type="button">刷新数据</button>
      </div>

      <section className="adminStats">
        <article><span>用户总数</span><strong>{data.stats.totalUsers}</strong><small>含访客与管理员</small></article>
        <article><span>探客版</span><strong>{planCounts.explorer ?? 0}</strong><small>¥299 · 个人起步</small></article>
        <article><span>增长版</span><strong>{planCounts.growth ?? 0}</strong><small>¥599 · 主推档</small></article>
        <article><span>转化版</span><strong>{planCounts.conversion ?? 0}</strong><small>¥999 · 完整闭环</small></article>
        <article><span>开发任务 / 线索</span><strong>{data.stats.totalTasks} / {data.stats.totalLeads}</strong><small>{data.stats.completedTasks} 个任务已完成</small></article>
      </section>
      {message && <p className="saveToast">{message}</p>}
      {error && <p className="formError">{error}</p>}

      <section className="adminPanel professionalPanel">
        <div className="adminPanelHead">
          <h3>{data.professional.plan} · 当前账号配属</h3>
          <span>售后：{data.professional.supportDesc}</span>
        </div>
        <div className="proCounts">
          <span>产品 {data.professional.counts.products}</span>
          <span>项目 {data.professional.counts.projects}</span>
          <span>客户台账 {data.professional.counts.customers}</span>
          <span>跟进 {data.professional.counts.followups}</span>
          <span>邮箱 {data.professional.counts.mailboxes}</span>
          <span>开发信 {data.professional.counts.drafts}</span>
          <span>收件箱 {data.professional.counts.inbox}</span>
          <span>海关导入 {data.professional.counts.customsImports}</span>
        </div>
      </section>

      <section className="adminPanel professionalPanel">
        <div className="adminPanelHead">
          <h3>获客 skill 配置</h3>
          <span>{data.acquisitionSkills.length} 条路线</span>
        </div>
        <div className="skillAdminGrid">
          <div className="skillList">
            {data.acquisitionSkills.map((skill) => (
              <article key={skill.id}>
                <strong>{skill.name}</strong>
                <span>{skill.agentKey}{skill.minPlan && skill.minPlan !== "explorer" ? ` · ${skill.minPlan === "conversion" ? "转化版" : "增长版"}起` : ""}</span>
                <p>{skill.description}</p>
                {skill.sourcePath && <small>{skill.sourcePath}</small>}
              </article>
            ))}
          </div>
          <section className="skillFolderRule">
            <p className="eyebrow">LOCAL FOLDER ONLY</p>
            <h4>获客 skill 导入规则</h4>
            <p>方式一：把获客 skill 文件夹放进平台安装目录的 <code>acquisition-skills/</code>，SKILL.md 中用 <code>min_plan:</code> 标注所需套餐。</p>
            <p>方式二：上传 Skill 包 ZIP（内含多个 skill 文件夹），系统自动解压到 <code>acquisition-skills/</code> 并同步入库。</p>
            <pre>{`acquisition-skills/
  websearch-buyer-research/   explorer
  customs-importer-screening/ growth
  multilingual-buyer-search/  conversion
    SKILL.md`}</pre>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button className="secondaryButton" onClick={load} type="button">重新同步目录</button>
              <label className="secondaryButton" style={{ cursor: "pointer", textAlign: "center" }}>
                <input type="file" accept=".zip" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) importSkillZip(f); e.target.value = ""; }} />
                导入 Skill 包（ZIP）
              </label>
            </div>
            {skillZipMessage && <p className="saveToast" style={{ marginTop: 8 }}>{skillZipMessage}</p>}
            {skillZipError && <p className="formError" style={{ marginTop: 8 }}>{skillZipError}</p>}
          </section>
        </div>
      </section>

      <section className="adminGrid">
        <div className="adminPanel">
          <div className="adminPanelHead"><h3>用户与套餐</h3><span>{data.users.length} 条</span></div>
          <div className="adminTable" style={{ maxHeight: 480, overflowY: "auto" }}>
            <div className="adminTableRow isHead" style={{ position: "sticky", top: 0, zIndex: 2, background: "#fff" }}><span>角色</span><span>体验编号</span><span>套餐</span><span>创建时间</span></div>
            {pageUsers.map((user) => (
              <div className="adminTableRow" key={user.id}>
                <span className={`roleBadge role-${user.role}`}>{user.role === "admin" ? "管理员" : "用户"}</span>
                <span>{user.experienceCode}</span>
                <span>
                  {user.role === "admin" ? <b>全部能力</b> : (
                    <select value={user.plan.key} onChange={(event) => changePlan(user, event.target.value)}>
                      {PLAN_OPTIONS.map((option) => <option key={option.key} value={option.key}>{option.name}</option>)}
                    </select>
                  )}
                </span>
                <span>{new Date(user.createdAt).toLocaleString("zh-CN")}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderTop: "1px solid var(--line)" }}>
            <span style={{ color: "var(--muted)", fontSize: 11.5 }}>
              第 {userPage + 1} / {totalUserPages} 页 · 共 {data.users.length} 条
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="miniBtn" disabled={userPage === 0} onClick={() => setUserPage(userPage - 1)} type="button">← 上一页</button>
              <button className="miniBtn" disabled={userPage >= totalUserPages - 1} onClick={() => setUserPage(userPage + 1)} type="button">下一页 →</button>
            </div>
          </div>
        </div>

        <div className="adminPanel">
          <div className="adminPanelHead"><h3>任务审计</h3><span>{data.tasks.length} 条</span></div>
          <div className="adminTable">
            <div className="adminTableRow taskAuditHead isHead"><span>任务</span><span>用户</span><span>状态</span><span>线索</span><span>操作</span></div>
            {data.tasks.map((task) => (
              <div className="adminTableRow taskAuditRow" key={task.id}>
                <span><strong>{task.product}</strong><small>{task.market}</small></span>
                <span>{task.owner?.experienceCode || "—"}</span>
                <span className={`statusPill status-${task.status}`}>{task.statusText}</span>
                <span>{task.leadCount}/{task.targetCount || 20}</span>
                <button className="textButton" onClick={() => onSelectTask(task.id)} type="button">查看</button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </section>
  );
}
