import { useState } from "react";

const TIERS = [
  { name: "免费共享 Skill", price: 0, tagline: "适合先体验回复助手，了解基本效果。", items: ["询盘、报价、跟进等常用回复模板", "覆盖中文与基础英文回复场景", "复制客户消息后，手动生成并整理回复", "内置多种逼单跟进客户话术"] },
  { name: "99 元基础版", price: 99, tagline: "适合产品固定、询盘稳定，需要更个性化回复的外贸业务员。", items: ["结合你的产品资料、客户背景与目标市场生成回复", "内置多种升级逼单话术与销售思路指引", "支持询盘回复、报价说明、交期沟通与跟进提醒", "支持中英文及常用多语言回复", "可保存常用产品资料与个人回复模板"] },
  { name: "299 元专业版", price: 299, tagline: "适合询盘高频、产品复杂、希望统一团队回复标准的用户。", items: ["按你的产品、客户类型与业务流程定制回复逻辑", "覆盖客户消息分析、回复生成与下一步跟进建议", "优化现有开发信、报价说明与售后沟通模板", "适配更复杂的多语言与多场景回复需求", "提供一次使用调试和优化建议"] }
];

const SKILL_MD = `---
name: 外贸智能回复助手（免费共享版）
description: 处理 LinkedIn/Facebook/Instagram/WhatsApp/TikTok 等渠道的询盘、评论转私信、报价咨询、跟进、异议与可疑消息筛查；仅生成可编辑草稿，不自动发送。
---

# 外贸智能回复助手

## 适用范围
询盘、报价咨询、跟进、异议处理与可疑消息筛查；覆盖 LinkedIn、Facebook、Instagram、WhatsApp、TikTok 等渠道。

## 工作方式
1. 判断客户所处阶段：新询盘 / 有效需求 / 比价 / 样品 / 谈判 / 沉默 / 可疑消息。
2. 指出信息缺口：规格、数量、目的地、用途、预算、采购时间。
3. 给出推进策略与下一步动作（先问一个关键问题，或给两个可选方案）。
4. 生成一版可人工修改的回复草稿（默认英文，可指定语言）。

## 风险规则
- 免费样品、异常付款方式、索要敏感资料、过度压价：先提示人工核查，再生成回复。
- 不编造认证、产能、客户案例；不确定时写"待确认"。

## 输出结构
客户判断 → 信息缺口 → 推进策略 → 回复草稿 → 风险提醒 → 下一步。

## 边界
仅生成草稿；不自动发送任何消息；价格、交期、认证、付款与合同由人工最终确认。
`;

const SALES_CASES = [
  { title: "场景一：客户说价格太高", judge: "属于价格异议，但数量、规格与对标价格均未知。", action: "先确认规格与数量，再提供标准版与升级版两个选项，不直接承诺最低价。" },
  { title: "场景二：要求先发样品、后付款", judge: "客户可能在测试供应商，同时存在无成本索样风险。", action: "确认样品数量、运费承担、测试标准与后续订单计划后，再定样品政策；涉及付款与寄送必须人工确认。" },
  { title: "场景三：已读不回", judge: "不宜连续催问同一句话。", action: "补充一条有价值的信息（交期窗口/替代规格/简短案例），并抛给客户一个容易回答的二选一问题。" }
];

const HOWTO_STEPS = [
  "下载上方 SKILL.md 文件。",
  "把文件发给你的 Agent，并指示它：读取该 Skill，安装到当前 Agent 的 skills 目录。",
  "让 Agent 回报安装位置、适用范围与调用方式；若支持重新加载，则执行一次。",
  "用一条虚拟询盘测试，不要拿真实客户消息直接自动发送。"
];
const INSTALL_COMMAND = "请安装我提供的 SKILL.md：先读取并总结其适用范围，再放入当前 Agent 的 skills 目录；安装后用一条虚拟外贸询盘测试，仅生成可编辑草稿，不要自动发送消息。";

export function Assistant({ plan, onError, onNavigate }) {
  const [form, setForm] = useState({ customerMessage: "", goal: "推进询盘", language: "英文", tone: "专业友好" });
  const [reply, setReply] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [skillMessage, setSkillMessage] = useState("");
  const [tab, setTab] = useState("assistant");
  const [orderForm, setOrderForm] = useState({ tier: "99 元基础版", company: "", name: "", contact: "", notes: "" });
  const [orderSaved, setOrderSaved] = useState(false);

  function downloadSkill() {
    const blob = new Blob([SKILL_MD], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SKILL.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSkillMessage("SKILL.md 已下载。按下方安装教程交给你的 Agent 安装即可。");
  }

  async function generate() {
    setError("");
    if (!form.customerMessage.trim()) { setError("请先粘贴客户原话。"); return; }
    setRunning(true);
    try {
      const data = await request("/assistant/reply", { method: "POST", body: form });
      setReply(data);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    } finally {
      setRunning(false);
    }
  }

  async function submitOrder(event) {
    event.preventDefault();
    setOrderSaved(true);
    window.setTimeout(() => setOrderSaved(false), 4000);
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">AI COMMUNICATION ASSISTANT</p><h2>AI 智能沟通</h2><p>外贸智能回复助手：把客户询盘、报价咨询和跟进消息，快速整理成清晰、专业、贴合你产品情况的回复。生成后必须人工确认再发送。</p></div>
        <span className="panelStatus">全套餐可用 · 生成消耗自配 AI 额度</span>
      </div>

      {/* 页签条 */}
      <div className="assistantTabs">
        {[
          { key: "assistant", label: "回复助手", desc: "在线生成回复草稿" },
          { key: "plans", label: "价格与功能", desc: "免费 / 99 / 299 三档方案" },
          { key: "buy", label: "购买与联系客服", desc: "下单预留" }
        ].map((item) => (
          <button
            key={item.key}
            className={`assistantTab ${tab === item.key ? "isActive" : ""}`}
            onClick={() => setTab(item.key)}
            type="button"
          >
            <strong>{item.label}</strong>
            <small>{item.desc}</small>
          </button>
        ))}
      </div>

      {/* ======== Tab 1: 回复助手 ======== */}
      {tab === "assistant" && (
        <section className="modulePanel" style={{ marginTop: 14 }}>
          <div className="panelHead">
            <div><p className="eyebrow">WORKSPACE</p><h2>回复助手</h2></div>
            <span className="panelStatus">{reply ? (reply.degraded ? "内置策略模板生成（可编辑）" : "已用自配 AI 生成") : "基于产品知识库上下文"}</span>
          </div>
          <div className="panelBody">
            <form className="ledgerFormV2" style={{ gridTemplateColumns: "1fr 1fr 1fr" }} onSubmit={(e) => { e.preventDefault(); generate(); }}>
              <label><span>本次目标</span>
                <select value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })}>
                  <option>推进询盘</option><option>推进样品</option><option>确认报价</option><option>重新唤醒客户</option><option>处理价格异议</option>
                </select>
              </label>
              <label><span>回复语言</span>
                <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                  <option>英文</option><option>中文</option><option>西班牙文</option><option>阿拉伯文</option><option>俄文</option>
                </select>
              </label>
              <label><span>语气</span>
                <select value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })}>
                  <option>专业友好</option><option>简洁直接</option><option>热情推进</option>
                </select>
              </label>
              <label style={{ gridColumn: "1 / -1" }}><span>客户原话 *（保留完整上下文，不要只截取最后一句）</span>
                <textarea rows={4} value={form.customerMessage} onChange={(e) => setForm({ ...form, customerMessage: e.target.value })} placeholder="粘贴客户的完整消息…" />
              </label>
              <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center" }}>
                <button className="primaryButton" type="submit" disabled={running}>{running ? "生成中…" : "生成回复草稿 →"}</button>
                <span className="ghostLink">产品信息自动从产品知识库带入；也可<u style={{ cursor: "pointer" }} onClick={() => onNavigate("knowledge")}>查看知识库 →</u></span>
              </div>
            </form>
            {error && <p className="formError">{error}</p>}

            {reply && (
              <div className="quoteDraft">
                <h3>回复草稿（可编辑后复制）</h3>
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 12.5, lineHeight: 1.9, margin: "8px 0 10px" }}>{reply.text}</pre>
                {reply.degraded && reply.reason ? <p className="qcTagline">降级说明：{reply.reason}</p> : null}
                <button className="secondaryButton" type="button" onClick={() => navigator.clipboard?.writeText(reply.text)}>复制草稿</button>
                <span className="ghostLink" style={{ marginLeft: 10 }}>确认无误后再粘贴到邮箱 / WhatsApp 发送。</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ======== Tab 2: 价格与功能 ======== */}
      {tab === "plans" && (
        <div style={{ display: "grid", gap: 18, marginTop: 14 }}>
          <section className="modulePanel">
            <div className="panelHead"><div><p className="eyebrow">FREE SKILL · 免费共享版</p><h2>免费版 Skill 下载</h2></div></div>
            <div className="panelBody">
              <p className="moduleCopy">免费版提供一套可直接放进 Agent 的回复 Skill：覆盖 LinkedIn、Facebook、Instagram、WhatsApp、TikTok 等渠道的询盘、评论转私信、报价咨询、跟进、异议及可疑消息筛查。</p>
              <div style={{ display: "flex", gap: 10, margin: "10px 0" }}>
                <button className="primaryButton" onClick={downloadSkill} type="button">下载 SKILL.md</button>
                <button className="secondaryButton" onClick={() => navigator.clipboard?.writeText(INSTALL_COMMAND)} type="button">复制安装指令</button>
              </div>
              {skillMessage && <p className="saveToast">{skillMessage}</p>}
              <div className="gateRow unlocked" style={{ marginTop: 12 }}>
                <span><b>安装方式</b>：① 下载 SKILL.md → ② 发给你的 Agent 并指示安装到 skills 目录 → ③ 让 Agent 回报安装位置与调用方式 → ④ 用一条虚拟询盘测试（不要拿真实客户消息自动发送）。</span>
              </div>
            </div>
          </section>

          <section className="modulePanel">
            <div className="panelHead"><div><p className="eyebrow">PLANS · 回复助手服务费</p><h2>三档方案</h2></div><span className="panelStatus">以上价格为回复助手服务费，与平台套餐相互独立</span></div>
            <div className="panelBody">
              <div className="pricingGrid">
                {TIERS.map((tier) => (
                  <article key={tier.name} className={`priceCard ${tier.price === 99 ? "reco" : ""}`}>
                    {tier.price === 99 && <span className="ribbon">主推 · 个性化回复</span>}
                    <div className="pName"><strong>{tier.name}</strong></div>
                    <div className="pPrice">{tier.price === 0 ? "免费" : `¥${tier.price}`}<small> {tier.price === 0 ? "" : "· 一次性服务费"}</small></div>
                    <p className="pTag">{tier.tagline}</p>
                    <ul>{tier.items.map((item) => <li key={item}><b>✓</b>{item}</li>)}</ul>
                  </article>
                ))}
              </div>
              <div className="gateRow unlocked">
                <span><b>怎么选择</b>：想先试用 → 免费版；想结合自己的产品使用 → 99 元基础版；想做成自己的专属回复流程 → 299 元专业版。咨询时请发：你的产品、主要市场、常见客户问题，以及希望助手解决的具体场景。</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ======== Tab 3: 购买与联系客服 ======== */}
      {tab === "buy" && (
        <div style={{ display: "grid", gap: 18, marginTop: 14 }}>
          <section className="modulePanel">
            <div className="panelHead"><div><p className="eyebrow">ORDER · 下单与联系客服（前端预留，后端待接入）</p><h2>购买与联系客服</h2></div></div>
            <div className="panelBody">
              <div className="exportGrid">
                <div className="exportCard">
                  <strong>联系客服</strong>
                  <small>工作日 9:00–18:00；咨询时请发：你的产品、主要市场、常见客户问题，以及希望助手解决的具体场景。</small>
                  <span className="usageChip">微信：<b>dream938382</b></span>
                  <span className="usageChip">邮箱：<b>kxbbw@foxmail.com</b></span>
                  <span className="usageChip">电话：<b>+86 130-1875-6615</b></span>
                </div>
                <div className="exportCard">
                  <strong>下单购买</strong>
                  <small>选择档位并留下联系方式，客服会确认交付内容（根据产品、语言、场景与资料完整度）。</small>
                  <div style={{ display: "grid", gap: 8 }}>
                    <select value={orderForm.tier} onChange={(e) => setOrderForm({ ...orderForm, tier: e.target.value })}>
                      <option>免费共享 Skill</option>
                      <option>99 元基础版</option>
                      <option>299 元专业版</option>
                    </select>
                    <input placeholder="公司名称" value={orderForm.company} onChange={(e) => setOrderForm({ ...orderForm, company: e.target.value })} />
                    <input placeholder="姓名" value={orderForm.name} onChange={(e) => setOrderForm({ ...orderForm, name: e.target.value })} />
                    <input placeholder="联系方式（微信/WhatsApp/邮箱）" value={orderForm.contact} onChange={(e) => setOrderForm({ ...orderForm, contact: e.target.value })} />
                    <textarea rows={2} placeholder="需求留言：产品、语言、常见场景…" value={orderForm.notes} onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })} />
                    <button className="go" onClick={submitOrder} type="button">提交购买意向</button>
                    {orderSaved && <span className="usageChip">已暂存（后端待接入）：客服将与你确认交付内容。</span>}
                  </div>
                </div>
              </div>
              <div className="gateRow unlocked">
                <span><b>说明</b>：以上价格为回复助手服务费，与平台套餐相互独立；涉及报价、合同和客户承诺的内容，发送前必须人工复核。本页为前端预留，下单接口后端单独接入。</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 销售思路（所有页签共用，放底部） */}
      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelHead"><div><p className="eyebrow">SALES LOGIC · 销售思路</p><h2>助手的工作方式与示例</h2></div></div>
        <div className="panelBody">
          <p className="moduleCopy">它不是简单中译英：先判断客户所处阶段，再给出信息缺口、风险与下一步动作，最后生成可人工修改的回复。</p>
          <div className="exportGrid" style={{ marginTop: 10 }}>
            {SALES_CASES.map((item) => (
              <div className="exportCard" key={item.title}>
                <strong>{item.title}</strong>
                <small><b>助手判断：</b>{item.judge}<br /><b>建议动作：</b>{item.action}</small>
              </div>
            ))}
          </div>
          <div className="gateRow unlocked" style={{ marginTop: 12 }}>
            <span><b>使用边界</b>：助手只负责分析与生成草稿；价格、交期、认证、付款、合同与发送动作均由你最终确认。涉及报价、合同和客户承诺的内容，发送前必须人工复核。</span>
          </div>
        </div>
      </section>
    </section>
  );
}
