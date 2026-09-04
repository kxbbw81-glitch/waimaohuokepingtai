import { useEffect, useMemo, useState } from "react";
import { request, setToken } from "./api.js";
import { Sidebar } from "./components/Sidebar.jsx";
import { TopBar } from "./components/TopBar.jsx";
import { LockDialog } from "./components/LockDialog.jsx";
import { AuthDialog } from "./components/AuthDialog.jsx";
import { Dashboard } from "./pages/Dashboard.jsx";
import { Leads } from "./pages/Leads.jsx";
import { Tasks } from "./pages/Tasks.jsx";
import { Outreach } from "./pages/Outreach.jsx";
import { LockedPage } from "./pages/LockedPage.jsx";
import { AdminDashboard } from "./pages/AdminDashboard.jsx";
import { Followups } from "./pages/Followups.jsx";
import { Replies } from "./pages/Replies.jsx";
import { Customs } from "./pages/Customs.jsx";
import { PublicTrial } from "./pages/PublicTrial.jsx";
import { CompanyProfile } from "./pages/CompanyProfile.jsx";

export function App() {
  const [activeView, setActiveView] = useState(location.hash.replace("#", "") || "dashboard");
  const [session, setSession] = useState(null);
  const [task, setTask] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [user, setUser] = useState(null);
  const [lockedFeature, setLockedFeature] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  const leads = task?.leads || [];
  const counts = useMemo(() => ({ leads: leads.length, outreach: leads.filter((lead) => lead.outreachBody).length }), [leads]);
  const isAdmin = user?.role === "admin";

  async function loadSession() {
    const data = await request("/session");
    setSession(data.session);
    setUser(data.user);
    setTasks(data.tasks);
    if (data.currentTask) setTask(data.currentTask);
  }

  async function loginGuest() {
    const data = await request("/auth/guest", { method: "POST", body: {} });
    setToken(data.token);
    setUser(data.user);
    setAuthOpen(false);
    await loadSession();
  }

  async function loginAdmin(values) {
    const data = await request("/auth/admin/login", { method: "POST", body: values });
    setToken(data.token);
    setUser(data.user);
    await loadSession();
    navigate("admin");
  }

  async function createTask(values) {
    const data = await request("/tasks", { method: "POST", body: values });
    setTask(data.task);
    await loadSession();
  }

  async function cancelTask(id) {
    const data = await request(`/tasks/${id}/cancel`, { method: "POST", body: {} });
    setTask(data.task);
    await loadSession();
  }

  async function selectTask(id) {
    const data = await request(`/tasks/${id}`);
    setTask(data.task);
    navigate("leads");
  }

  function navigate(view, locked = null) {
    setActiveView(view);
    history.replaceState(null, "", `#${view}`);
    if (locked) setLockedFeature(locked);
  }

  function lockedAction(feature) {
    if (user?.role === "admin") return;
    setLockedFeature(feature);
  }

  function logout() {
    setToken("");
    setUser(null);
    setSession(null);
    setTask(null);
    setTasks([]);
    setAuthOpen(true);
  }

  useEffect(() => {
    loadSession().catch(() => setAuthOpen(true));
  }, []);

  useEffect(() => {
    const timer = setInterval(() => loadSession().catch(() => null), 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="appShell">
      <Sidebar activeView={activeView} onNavigate={navigate} counts={counts} user={user} />
      <main className="mainShell">
        <TopBar activeView={activeView} session={session} user={user} onQuota={() => setLockedFeature("公开体验额度")} onAdminLogin={() => user?.role === "admin" ? navigate("admin") : setAuthOpen(true)} onLogout={logout} />
        <div className="workspaceContent">
          {activeView === "dashboard" && <Dashboard session={session} task={task} onCreateTask={createTask} onCancelTask={cancelTask} />}
          {activeView === "leads" && <Leads leads={leads} />}
          {activeView === "tasks" && <Tasks tasks={tasks} onSelect={selectTask} />}
          {activeView === "outreach" && <Outreach leads={leads} onLocked={lockedAction} />}
          {activeView === "followups" && (isAdmin ? <Followups leads={leads} /> : <LockedPage title="跟进日程" kicker="04 · FOLLOW-UP CALENDAR" copy="演示人员可查看客户开发流程，但不能写入客户阶段、下次动作和提醒日程。管理员登录后解锁。" onLocked={lockedAction} />)}
          {activeView === "replies" && (isAdmin ? <Replies leads={leads} /> : <LockedPage title="回复分析" kicker="06 · REPLY INTELLIGENCE" copy="演示人员不连接真实收件箱，也不导入回复内容。管理员登录后可整理回复状态并识别值得继续跟进的客户。" onLocked={lockedAction} />)}
          {activeView === "customs" && (isAdmin ? <Customs /> : <LockedPage title="海关数据" kicker="07 · CUSTOMS DATA" copy="演示人员不导入 CSV、TSV 或 Excel 海关数据。管理员登录后可进行字段识别、聚合筛选和优先买家判断。" onLocked={lockedAction} />)}
          {activeView === "trial" && <PublicTrial />}
          {activeView === "profile" && (isAdmin ? <CompanyProfile /> : <LockedPage title="公司资料与 AI/provider 设置" kicker="COMPANY & AI SETTINGS" copy="演示人员只能查看公开体验流程。管理员登录后可配置企业资料、产品资料、AI 服务和邮箱边界。" onLocked={lockedAction} />)}
          {activeView === "admin" && <AdminDashboard onSelectTask={selectTask} />}
        </div>
      </main>
      <LockDialog feature={lockedFeature} session={session} onClose={() => setLockedFeature("")} />
      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} onGuest={loginGuest} onAdmin={loginAdmin} />}
    </div>
  );
}
