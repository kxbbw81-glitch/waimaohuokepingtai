import { useEffect, useState } from "react";
import { COUNTRY_HOLIDAYS, DAILY_QUOTES, OUR_HOLIDAY } from "../data/mock.js";

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function daysUntil(dateStr) {
  return Math.round((new Date(`${dateStr}T00:00:00`) - new Date(`${localDate()}T00:00:00`)) / 86400000);
}

function greetingByHour(hour) {
  if (hour < 6) return "凌晨好";
  if (hour < 9) return "早上好";
  if (hour < 12) return "上午好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

export function TopBar({ activeView, user, workbench, guestId, guestQuota, onAdminEntry, onLogout }) {
  const [now, setNow] = useState(new Date());
  const [country, setCountry] = useState(COUNTRY_HOLIDAYS[0].key);
  const [advice, setAdvice] = useState("");
  const [focusMinutes, setFocusMinutes] = useState(45);
  const [restToast, setRestToast] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
      setFocusMinutes((minutes) => {
        const next = minutes + 1;
        if (next % 60 === 0) setRestToast(true);
        return next;
      });
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const isAdmin = user?.role === "admin";
  const displayName = isAdmin ? "平台管理员" : user?.accountType === "customer_admin" ? "客户管理员" : "刘经理";
  const holiday = COUNTRY_HOLIDAYS.find((item) => item.key === country) || COUNTRY_HOLIDAYS[0];
  const holidayDays = daysUntil(holiday.date);
  const urgent = holidayDays >= 0 && holidayDays <= 14;
  const ourDays = daysUntil(OUR_HOLIDAY.start);
  const serverHoliday = workbench?.holidayWindow || null;

  return (
    <>
      <header className="workspaceBar">
        <div className="barLeft">
          <p className="eyebrow">{viewKicker(activeView)}</p>
          <h1>{greetingByHour(now.getHours())}，{displayName} <span className="em">👋</span></h1>
        </div>

        <div className="moodInline" aria-label="氛围条">
          <span className="moodSeg"><span className="em">📅</span><span>今天 <b>{localDate(now)}</b> · {WEEKDAYS[now.getDay()]}</span></span>
          <span className="moodSeg clickable" onClick={() => setAdvice(advice === "our" ? "" : "our")}>
            <span className="em">🏖</span><span>我方放假 <b>{OUR_HOLIDAY.start.slice(5).replace("-", "/")}–{OUR_HOLIDAY.end.slice(5)}</b> · 倒计时 <b>{ourDays > 0 ? `${ourDays} 天` : ourDays === 0 ? "明天开始" : "进行中"}</b></span>
          </span>
          <span className={`moodSeg clickable ${urgent || (serverHoliday && serverHoliday.daysUntil <= 14) ? "hot" : ""}`} onClick={() => setAdvice(advice === "holiday" ? "" : "holiday")}>
            <span className="em">🌍</span><span className="k">客户假日</span>
            <select value={country} onClick={(event) => event.stopPropagation()} onChange={(event) => { setCountry(event.target.value); setAdvice(""); }}>
              {COUNTRY_HOLIDAYS.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
            </select>
            <b>{serverHoliday ? `${serverHoliday.name} · 还有 ${serverHoliday.daysUntil} 天${serverHoliday.daysUntil <= 14 ? " · 有待办" : ""}` : `${holiday.holiday} · ${holidayDays >= 0 ? `还有 ${holidayDays} 天` : "已过"}${urgent ? " · 有待办" : ""}`}</b>
          </span>
          <span className="moodSeg"><span className="em">⏰</span><span>已连续专注 <b>{focusMinutes} 分钟</b>{focusMinutes % 60 === 0 ? " · 建议休息" : ""}</span></span>
          <span className="moodQuote"><span className="marquee">{DAILY_QUOTES.join("　　✦　　")}　　✦　　</span></span>
        </div>

        <div className="barActions">
          {guestId && !isAdmin && (
          <span className="usageChip" style={{ marginLeft: 8 }}>
            体验编号 <b>{guestId}</b> · 剩余客户名额 <b>{guestQuota !== null ? guestQuota : "…"} 家</b>
          </span>
        )}
        <span className="liveChip"><i /> 证据优先 · 人工确认发送</span>
          {user && <button className="iconButton" title="退出登录" onClick={onLogout} type="button">⎋</button>}
        </div>
      </header>

      {advice === "our" && (
        <div className="moodAdvice open">
          <button className="close" onClick={() => setAdvice("")} type="button">收起 ×</button>
          <strong>🏖 我方放假提醒 · {OUR_HOLIDAY.name}（{OUR_HOLIDAY.start} ~ {OUR_HOLIDAY.end}）</strong>
          <ul>
            <li>放假前 1 周是出货与催款窗口：在途订单、待确认报价集中处理。</li>
            <li>放假期间邮箱设置自动回复，注明恢复日期与紧急联系人。</li>
            <li>平台与官网发布放假通知，避免客户流失。</li>
            <li>节后首个工作日集中处理询盘与样品安排。</li>
          </ul>
        </div>
      )}
      {advice === "holiday" && (
        <div className={`moodAdvice open ${urgent ? "urgent" : ""}`}>
          <button className="close" onClick={() => setAdvice("")} type="button">收起 ×</button>
          <strong>🌍 {holiday.name} · {holiday.holiday}{holidayDays >= 0 ? `（${holiday.date}，还有 ${holidayDays} 天）` : `（${holiday.date}，已过）`}</strong>
          <ul>{holiday.advice.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      )}

      {restToast && (
        <div className="restToast show">
          <b>休息提醒 · 已连续专注 {focusMinutes - (focusMinutes % 60)} 分钟</b><br />
          起身活动 5 分钟，喝杯水再回来。跟进行动不会丢，回来后从「今日待跟进」继续。
          <br /><button onClick={() => setRestToast(false)} type="button">好的，稍后休</button>
        </div>
      )}
    </>
  );
}

function viewKicker(activeView) {
  // 延迟 import 会破坏打包，直接用静态表副本保持轻量
  const map = {
    dashboard: "工作台 · AI SALES COMMAND CENTER",
    tasks: "客户开发 · DEVELOPMENT TASKS",
    leads: "客户线索 · VERIFIED PROSPECTS",
    research: "深度背调 · DEEP RESEARCH",
    customs: "海关数据 · CUSTOMS DATA",
    outreach: "开发信 · EVIDENCE-BASED OUTREACH",
    followups: "跟进日程 · FOLLOW-UP CALENDAR",
    ledger: "客户台账 · CUSTOMER LEDGER",
    inbox: "AI 收件箱 · REPLY INTELLIGENCE",
    products: "产品库 · PRODUCT LIBRARY",
    knowledge: "产品知识库 · DEEP RESEARCH",
    assistant: "AI 智能沟通 · COMMUNICATION ASSISTANT",
    quote: "外贸报价 · QUOTATION",
    send: "邮件发送 · EMAIL SENDING",
    exports: "导出中心 · EXPORT CENTER",
    profile: "企业与 AI 设置 · COMPANY & AI SETTINGS",
    trial: "套餐与公开体验 · PLANS & PUBLIC TRIAL",
    admin: "管理员后台 · ADMIN OPERATIONS"
  };
  return map[activeView] || map.dashboard;
}
