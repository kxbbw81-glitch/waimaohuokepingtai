import { useEffect, useState } from "react";
import { request } from "../api.js";

// 跟进日程：真数据源（/api/followups），与工作台"今日待跟进"同源。
// 基础记录全套餐可用；自动提醒（3/7/14/30 节奏生成）为增长版能力。
export function Followups({ plan, onNavigate, onError }) {
  const [followups, setFollowups] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const remindersOn = isAdmin || features.followup_reminders;

  const today = localDate();
  const pending = followups.filter((item) => item.status === "pending");
  const groups = {
    overdue: pending.filter((item) => item.dueDate < today),
    today: pending.filter((item) => item.dueDate === today),
    tomorrow: pending.filter((item) => item.dueDate === addDays(today, 1)),
    later: pending.filter((item) => item.dueDate > addDays(today, 1))
  };

  async function load() {
    try {
      const data = await request("/followups");
      setFollowups(data.followups || []);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => { load(); }, []);

  async function complete(item) {
    setError("");
    try {
      const data = await request(`/followups/${item.id}`, { method: "PUT", body: { status: "done" } });
      setMessage(data.followup?.note?.includes("自动生成") ? "已完成，并按节奏生成下一条跟进。" : "已完成该跟进行动。");
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function postpone(item) {
    setError("");
    try {
      await request(`/followups/${item.id}`, { method: "PUT", body: { dueDate: addDays(item.dueDate, 1) } });
      setMessage(`${item.company} 已顺延一天。`);
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">FOLLOW-UP CALENDAR · 页面内升级</p><h2>跟进日程</h2><p>基础记录全套餐可用；{remindersOn ? "3/7/14/30 天节奏提醒已启用，完成一条自动生成下一条。" : "自动提醒（3/7/14/30 节奏）为增长版能力。"}</p></div>
        <span className="panelStatus">逾期 {groups.overdue.length} · 今天 {groups.today.length} · 明天 {groups.tomorrow.length}</span>
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          {!remindersOn && (
            <div className="gateRow">
              <span><b>自动提醒</b>：升级增长版后，完成跟进会按 3/7/14/30 天节奏自动生成下一条，工作台同步提醒。</span>
              <button className="upBtn" onClick={() => onNavigate?.("trial")} type="button">升级增长版 →</button>
            </div>
          )}
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
          {["overdue", "today", "tomorrow", "later"].map((bucket) => (
            groups[bucket].length ? (
              <div key={bucket} className="followupGroup">
                <h4>{bucketLabel(bucket)}</h4>
                {groups[bucket].map((item) => (
                  <article className="followupItem" key={item.id}>
                    <span className={`tag mono ${bucket === "overdue" ? "overdue" : bucket === "today" ? "today" : "tomorrow"}`}>{bucketLabel(bucket)}</span>
                    <div>
                      <strong>{item.company}</strong>
                      <span>{item.stage} · {item.dueDate}{item.note ? ` · ${item.note}` : ""}</span>
                      <p>{item.action}</p>
                    </div>
                    <div style={{ display: "grid", gap: 6 }}>
                      <button className="miniBtn" onClick={() => complete(item)} type="button">完成</button>
                      {bucket === "overdue" && <button className="miniBtn" onClick={() => postpone(item)} type="button">顺延一天</button>}
                    </div>
                  </article>
                ))}
              </div>
            ) : null
          ))}
          {!pending.length && <p className="mutedCopy">暂无待办跟进。任务完成核验后，首条跟进会自动生成在这里。</p>}
        </div>
      </section>
    </section>
  );
}

function bucketLabel(bucket) {
  return { overdue: "已逾期", today: "今天", tomorrow: "明天", later: "稍后" }[bucket];
}

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(dateStr, days) {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
}
