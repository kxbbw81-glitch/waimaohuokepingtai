import { useState } from "react";

// 常见目标市场（可下拉选择，也可手工输入任意国家/地区/区域组合）
export const MARKET_OPTIONS = [
  "阿联酋 UAE", "沙特阿拉伯 Saudi Arabia", "卡塔尔 Qatar", "土耳其 Turkey",
  "美国 USA", "加拿大 Canada", "墨西哥 Mexico", "巴西 Brazil",
  "德国 Germany", "英国 UK", "法国 France", "荷兰 Netherlands",
  "西班牙 Spain", "意大利 Italy", "波兰 Poland", "俄罗斯 Russia",
  "印度 India", "越南 Vietnam", "泰国 Thailand", "印度尼西亚 Indonesia",
  "马来西亚 Malaysia", "菲律宾 Philippines", "日本 Japan", "韩国 Korea",
  "澳大利亚 Australia", "新西兰 New Zealand", "南非 South Africa",
  "尼日利亚 Nigeria", "埃及 Egypt", "中东 Middle East", "东南亚 Southeast Asia", "欧洲欧盟 EU Europe"
];

// 创建开发任务表单：工作台（快捷）与「客户开发」页共用同一组件。
// 批量/并发上限由套餐决定（服务端 planQuotas 强制，前端只做提示与钳制）。
export function TaskComposer({ plan, guestQuota = null, acquisitionSkills = [], onCreateTask, onError, submitLabel = "开始开发 →" }) {
  const maxBatch = plan?.quotas?.maxBatchSize || 20;
  const [form, setForm] = useState({
    product: "",
    market: "",
    customerType: "进口商 / 分销商",
    targetCount: 20,
    researchMode: "standard",
    acquisitionSkillId: "",
    excludeConditions: "",
    website: "",
    notes: ""
  });
  const [error, setError] = useState("");
  const skillOptions = acquisitionSkills.length ? acquisitionSkills : [{ id: "", name: "WebSearch 买家搜索（默认）" }];

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.product.trim() || !form.market.trim() || !form.customerType.trim()) {
      setError("请填写产品关键词、目标国家或地区和客户类型。");
      return;
    }
    try {
      await onCreateTask({ ...form, targetCount: Math.min(Number(form.targetCount) || 20, maxBatch), acquisitionSkillId: form.acquisitionSkillId || skillOptions[0]?.id || "" });
      setForm({ ...form, product: "", targetCount: 20 });
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <form className="trialForm taskForm" onSubmit={submit}>
      <label><span>产品关键词 *</span><input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} placeholder="例如：industrial parts / packaging materials / consumer electronics" /></label>
      <label><span>目标国家或地区 *（下拉选择或手工输入）</span>
        <input
          list="marketOptions"
          value={form.market}
          onChange={(e) => setForm({ ...form, market: e.target.value })}
          placeholder="例如：阿联酋 UAE / 东南亚 Southeast Asia，或直接输入"
        />
        <datalist id="marketOptions">
          {MARKET_OPTIONS.map((market) => <option key={market} value={market} />)}
        </datalist>
      </label>
      <label><span>客户类型 *</span><input value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value })} placeholder="进口商 / 分销商 / 批发商 / 渠道客户" /></label>
      <label><span>目标客户数量 *（单次默认 20 · 套餐上限 {maxBatch} 家/次）</span>
        <input type="number" min="1" max={maxBatch} value={form.targetCount} onChange={(e) => setForm({ ...form, targetCount: e.target.value })} />
      </label>
      <label>
        <span>研究模式 *</span>
        <select value={form.researchMode} onChange={(e) => setForm({ ...form, researchMode: e.target.value })}>
          <option value="fast">快速模式：优先查找企业官网和产品匹配信息</option>
          <option value="standard">标准模式：核验官网、业务证据和公开联系方式</option>
          <option value="deep">深度模式：进一步查找负责人并进行交叉核验</option>
        </select>
      </label>
      <label>
        <span>获客 skill *（当前可用 {skillOptions.length} 套）</span>
        <select value={form.acquisitionSkillId} onChange={(e) => setForm({ ...form, acquisitionSkillId: e.target.value })}>
          {skillOptions.map((skill) => <option key={skill.id || skill.name} value={skill.id}>{skill.name}</option>)}
        </select>
      </label>
      <label><span>公司官网（选填）</span><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://your-company.com" /></label>
      <label><span>排除条件和补充要求</span><textarea value={form.excludeConditions} onChange={(e) => setForm({ ...form, excludeConditions: e.target.value })} placeholder="排除零售商、排除无官网公司、优先找进口商等" /></label>
      <label><span>企业资料补充（选填）</span><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="主营产品、应用领域、认证标准、可验证供应优势" /></label>
      <p className="browserNote">{guestQuota !== null
        ? `体验剩余 ${guestQuota} 家客户名额，单次默认开发 20 家；任务创建成功即占用目标数量的名额，取消不返还。开发信发送前必须人工确认。`
        : "平台不限制客户开发总量；实际运行受客户自行配置的 AI 模型、搜索服务额度及服务商限速影响。开发信发送前必须人工确认。"}</p>
      {error && <p className="formError">{error}</p>}
      <div className="formActions">
        <button className="primaryButton" type="submit">{submitLabel}</button>
        <span>任务可后台运行，并同时显示多组任务状态、核验进度和已完成客户数量。</span>
      </div>
    </form>
  );
}
