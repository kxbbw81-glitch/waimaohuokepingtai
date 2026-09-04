import { useEffect, useState } from "react";
import { request } from "../api.js";

export function AdminDashboard({ onSelectTask }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const [overview, professional] = await Promise.all([
        request("/admin/overview"),
        request("/professional/overview")
      ]);
      setData({ ...overview, professional });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (error) {
    return <section className="emptyState"><strong>无法进入管理员后台</strong><p>{error}</p></section>;
  }
  if (!data) {
    return <section className="emptyState"><strong>正在读取后台数据</strong><p>请稍候。</p></section>;
  }

  return (
    <section className="adminView">
      <div className="viewHeading">
        <div>
          <p className="eyebrow">ADMIN OPERATIONS</p>
          <h2>管理员后台</h2>
          <p>集中查看访客账号、体验额度、任务执行状态、线索产出和 699 专业版全功能后端配属。这里的数据来自 SQLite 后端。</p>
        </div>
        <button className="secondaryButton" onClick={load} type="button">刷新数据</button>
      </div>

      <section className="adminStats">
        <article><span>用户总数</span><strong>{data.stats.totalUsers}</strong><small>含访客与管理员</small></article>
        <article><span>访客账号</span><strong>{data.stats.guests}</strong><small>自动创建体验编号</small></article>
        <article><span>开发任务</span><strong>{data.stats.totalTasks}</strong><small>{data.stats.completedTasks} 个已完成</small></article>
        <article><span>客户线索</span><strong>{data.stats.totalLeads}</strong><small>已写入数据库</small></article>
      </section>

      <section className="adminPanel professionalPanel">
        <div className="adminPanelHead">
          <h3>{data.professional.plan}功能配属</h3>
          <span>{data.professional.unlockedFeatures.length} 项已解锁</span>
        </div>
        <div className="featureMatrix">
          {data.professional.unlockedFeatures.map((feature) => <span key={feature}>{feature}</span>)}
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

      <section className="adminGrid">
        <div className="adminPanel">
          <div className="adminPanelHead"><h3>用户与额度</h3><span>{data.users.length} 条</span></div>
          <div className="adminTable">
            <div className="adminTableRow isHead"><span>角色</span><span>体验编号</span><span>额度</span><span>创建时间</span></div>
            {data.users.map((user) => (
              <div className="adminTableRow" key={user.id}>
                <span className={`roleBadge role-${user.role}`}>{user.role === "admin" ? "管理员" : "访客"}</span>
                <span>{user.experienceCode}</span>
                <span>{user.allowance.used}/{user.allowance.total}</span>
                <span>{new Date(user.createdAt).toLocaleString("zh-CN")}</span>
              </div>
            ))}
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
                <span>{task.leadCount}/20</span>
                <button className="textButton" onClick={() => onSelectTask(task.id)} type="button">查看</button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </section>
  );
}
