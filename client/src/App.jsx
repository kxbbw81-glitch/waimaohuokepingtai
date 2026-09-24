import { useEffect, useMemo, useRef, useState } from "react";
import { request, setToken } from "./api.js";
import { Sidebar } from "./components/Sidebar.jsx";
import { TopBar } from "./components/TopBar.jsx";
import { LockDialog } from "./components/LockDialog.jsx";
import { AuthDialog } from "./components/AuthDialog.jsx";
import { Dashboard } from "./pages/Dashboard.jsx";
import { Leads } from "./pages/Leads.jsx";
import { Tasks } from "./pages/Tasks.jsx";
import { Outreach } from "./pages/Outreach.jsx";
import { AdminDashboard } from "./pages/AdminDashboard.jsx";
import { License } from "./pages/License.jsx";
import { Followups } from "./pages/Followups.jsx";
import { Inbox } from "./pages/Inbox.jsx";
import { Customs } from "./pages/Customs.jsx";
import { PublicTrial } from "./pages/PublicTrial.jsx";
import { CompanyProfile } from "./pages/CompanyProfile.jsx";
import { Ledger } from "./pages/Ledger.jsx";
import { Research } from "./pages/Research.jsx";
import { Quote } from "./pages/Quote.jsx";
import { SendMail } from "./pages/SendMail.jsx";
import { Exports } from "./pages/Exports.jsx";
import { Products } from "./pages/Products.jsx";
import { Knowledge } from "./pages/Knowledge.jsx";
import { Assistant } from "./pages/Assistant.jsx";
import { QuotaExhaustedModal } from "./components/QuotaExhaustedModal.jsx";
import { getDeviceHash } from "./utils/fingerprint.js";
import { MODULE_PLAN_LABEL, navItems } from "./data/mock.js";

export function App() {
  const [activeView, setActiveView] = useState(location.hash.replace("#", "") || "dashboard");
  const [outreachTaskId, setOutreachTaskId] = useState("");
  const [session, setSession] = useState(null);
  const [task, setTask] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [workbench, setWorkbench] = useState(null);
  const [acquisitionSkills, setAcquisitionSkills] = useState([]);
  const [user, setUser] = useState(null);
  const [upgrade, setUpgrade] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [deploymentMode, setDeploymentMode] = useState("cloud");
  const [guestId, setGuestId] = useState("");
  const [guestQuota, setGuestQuota] = useState(null);
  const [quotaModal, setQuotaModal] = useState(false);
  const selectedTaskId = useRef(null);

  const leads = task?.leads || [];
  const counts = useMemo(() => ({ leads: leads.length, outreach: workbench?.drafts?.count || 0 }), [leads, workbench]);
  const isAdmin = user?.role === "admin";
  const plan = user?.plan || null;

  // 余额归零或恢复零余额会话时立即提示；依赖值不变的轮询不会重复打扰。
  useEffect(() => {
    if (user?.accountType === "customer_admin") { setQuotaModal(false); return; }
    if (user?.role === "guest" && guestId && guestQuota === 0) {
      setQuotaModal(true);
    }
  }, [user?.role, user?.accountType, guestId, guestQuota]);

  async function loadSession() {
    const data = await request("/session");
    setSession(data.session);
    setUser(data.user);
    setTasks(data.tasks);
    setAcquisitionSkills(data.acquisitionSkills || []);
    setGuestId(data.guestTrial?.guest_id || "");
    setGuestQuota(data.guestTrial?.unlimited ? null : data.guestTrial?.remaining_quota ?? null);
    const selected = selectedTaskId.current;
    const current = selected && selected !== data.currentTask?.id
      ? (await request(`/tasks/${selected}`)).task : data.currentTask;
    if (selectedTaskId.current === selected) setTask(current || null);
  }

  async function loadWorkbench() {
    try {
      setWorkbench(await request("/workbench"));
    } catch {
      setWorkbench(null);
    }
  }

  // 后端 403 UPGRADE_REQUIRED 统一接管 → 升级引导弹窗。
  function handleActionError(error) {
    if (error?.code === "QUOTA_EXHAUSTED") {
      setGuestId(error.data?.guest_id || guestId);
      setGuestQuota(error.data?.remaining_quota ?? 0);
      setQuotaModal(true);
      return true;
    }
    if (error?.code === "UPGRADE_REQUIRED") {
      setUpgrade({
        featureLabel: error.upgrade?.feature || "",
        requiredPlan: error.upgrade?.requiredPlan,
        requiredPlanName: error.upgrade?.requiredPlanName,
        message: error.message
      });
      return true;
    }
    return false;
  }

  async function initGuestTrial() {
    const deviceHash = await getDeviceHash();
    const res = await fetch("/api/guest/init", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_hash: deviceHash })
    });
    const payload = await res.json();
    if (!res.ok || payload.code !== 0) {
      throw Object.assign(new Error(payload.message || "初始化失败"), { code: payload.code, data: payload.data });
    }
    setToken(payload.data.token);
    setGuestId(payload.data.guest_id);
    setGuestQuota(payload.data.remaining_quota);
    await loadSession();
    await loadWorkbench();
  }

  async function loginGuest() {
    await initGuestTrial();
    setAuthOpen(false);
  }

  async function loginAdmin(values) {
    const data = await request("/auth/admin/login", { method: "POST", body: values });
    setToken(data.token);
    setUser(data.user);
    await loadSession();
    await loadWorkbench();
    navigate("admin");
  }

  async function loginCustomer(values) {
    const data = await request("/auth/customer/login", { method: "POST", body: values });
    selectedTaskId.current = null;
    setToken(data.token);
    await loadSession();
    navigate(data.user.licenseStatus === "valid" ? "dashboard" : "license");
    if (data.user.licenseStatus === "valid") await loadWorkbench();
  }

  async function createTask(values) {
    try {
      const data = await request("/tasks", { method: "POST", body: values });
      selectedTaskId.current = data.task.id;
      setTask(data.task);
      await loadSession();
    } catch (error) {
      handleActionError(error);
      throw error;
    }
  }

  async function cancelTask(id) {
    const data = await request(`/tasks/${id}/cancel`, { method: "POST", body: {} });
    setTask(data.task);
    await loadSession();
  }

  async function selectTask(id) {
    selectedTaskId.current = id;
    const data = await request(`/tasks/${id}`);
    setTask(data.task);
    navigate("leads");
  }

  function navigate(view) {
    setActiveView(view);
    history.replaceState(null, "", `#${view}`);
  }

  // 导航锁定升级入口（Sidebar / 页内 gateRow 共用）。
  function openUpgradeForModule(featureKey, label) {
    if (featureKey && typeof featureKey === "object") featureKey = featureKey.feature;
    const itemLabel = label || navItems.find((item) => item.module === featureKey)?.label || "套餐能力";
    setUpgrade({
      featureLabel: itemLabel,
      requiredPlan: MODULE_PLAN_LABEL[featureKey] === "增长版" ? "growth" : (plan?.key === "explorer" && !featureKey ? "growth" : "conversion"),
      requiredPlanName: MODULE_PLAN_LABEL[featureKey] || (plan?.key === "explorer" ? "增长版" : "转化版"),
      message: `「${itemLabel}」不包含在当前套餐内，请联系管理员确认授权。`
    });
  }

  function logout() {
    selectedTaskId.current = null;
    setToken("");
    setUser(null);
    setSession(null);
    setTask(null);
    setTasks([]);
    setAcquisitionSkills([]);
    setWorkbench(null);
    setGuestId("");
    setGuestQuota(null);
    setQuotaModal(false);
    setAuthOpen(true);
  }

  useEffect(() => {
    (async () => {
      let mode;
      try { mode = (await request("/auth/bootstrap")).deploymentMode; setDeploymentMode(mode); }
      catch { setAuthOpen(true); return; }
      // 有 token → 直接恢复（管理员或已初始化的访客）
      const token = localStorage.getItem("trial_token");
      if (token) {
        try {
          await loadSession();
          await loadWorkbench();
          return;
        } catch { setToken(""); }
      }
      if (mode === "customer") { setAuthOpen(true); return; }
      // 无 token → 尝试免密访客自动初始化（设备指纹绑定）
      try {
        await initGuestTrial();
      } catch {
        setAuthOpen(true);
      }
    })();
  }, []);

  useEffect(() => {
    const showLicense = () => navigate("license");
    window.addEventListener("license-required", showLicense);
    return () => window.removeEventListener("license-required", showLicense);
  }, []);

  // 路由守卫：直接输入 / 修改 URL hash 也能切换视图（后端仍是硬门禁）。
  useEffect(() => {
    const onHashChange = () => setActiveView(location.hash.replace("#", "") || "dashboard");
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => Promise.allSettled([loadSession(), loadWorkbench()]), 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="appShell">
      <Sidebar activeView={activeView} onNavigate={navigate} counts={counts} user={user} onUpgrade={openUpgradeForModule} />
      <main className="mainShell">
        <TopBar activeView={activeView} user={user} workbench={workbench} guestId={guestId} guestQuota={guestQuota} onLogout={logout} />
        <div className="workspaceContent">
          {activeView === "dashboard" && <Dashboard session={session} plan={plan} guestQuota={guestQuota} task={task} tasks={tasks} workbench={workbench} acquisitionSkills={acquisitionSkills} onCreateTask={createTask} onCancelTask={cancelTask} onSelectTask={selectTask} onNavigate={navigate} onError={handleActionError} />}
          {activeView === "leads" && <Leads leads={leads} plan={plan} onError={handleActionError} />}
          {activeView === "tasks" && <Tasks tasks={tasks} plan={plan} guestQuota={guestQuota} acquisitionSkills={acquisitionSkills} onCreateTask={createTask} onCancelTask={cancelTask} onSelect={selectTask} onPrepareOutreach={id => { setOutreachTaskId(id); navigate("outreach"); }} onError={handleActionError} />}
          {activeView === "research" && <Research leads={leads} plan={plan} onError={handleActionError} />}
          {activeView === "outreach" && <Outreach initialTaskId={outreachTaskId} plan={plan} onUpgrade={(feature) => openUpgradeForModule(feature)} onNavigate={view => { setOutreachTaskId(""); navigate(view); }} />}
          {activeView === "followups" && <Followups plan={plan} onNavigate={navigate} onError={handleActionError} />}
          {activeView === "ledger" && <Ledger plan={plan} onError={handleActionError} />}
          {activeView === "inbox" && <Inbox plan={plan} onError={handleActionError} />}
          {activeView === "customs" && <Customs plan={plan} onError={handleActionError} />}
          {activeView === "quote" && <Quote plan={plan} leads={leads} />}
          {activeView === "products" && <Products plan={plan} onError={handleActionError} />}
          {activeView === "knowledge" && <Knowledge plan={plan} onError={handleActionError} />}
          {activeView === "assistant" && <Assistant plan={plan} onError={handleActionError} onNavigate={navigate} />}
          {activeView === "send" && <SendMail plan={plan} onError={handleActionError} />}
          {activeView === "exports" && <Exports plan={plan} leads={leads} onError={handleActionError} />}
          {activeView === "trial" && <PublicTrial currentPlanKey={plan?.key} isAdmin={isAdmin} />}
          {activeView === "profile" && <CompanyProfile plan={plan} onError={handleActionError} />}
          {activeView === "admin" && isAdmin && <AdminDashboard onSelectTask={selectTask} onUserChanged={loadSession} />}
          {activeView === "license" && user?.accountType === "customer_admin" && <License onChanged={loadSession} onLogout={logout} />}
        </div>
      </main>
      <LockDialog upgrade={upgrade} onClose={() => setUpgrade(null)} />
      {quotaModal && <QuotaExhaustedModal guestId={guestId} remainingQuota={guestQuota} onClose={() => setQuotaModal(false)} />}
      {authOpen && <AuthDialog deploymentMode={deploymentMode} canClose={Boolean(user)} onClose={() => setAuthOpen(false)} onGuest={loginGuest} onAdmin={loginAdmin} onCustomer={loginCustomer} />}
    </div>
  );
}
