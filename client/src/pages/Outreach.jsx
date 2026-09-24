import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Search,
  SkipForward,
  X,
} from "lucide-react";
import { request } from "../api.js";
import "./outreach.css";

const labels = {
  queued: "排队中",
  generating: "AI生成中",
  review: "待审核",
  approved: "已审核",
  needs_info: "待补充",
  failed: "生成失败",
  skipped: "已跳过",
  sent_locked: "已发送锁定",
  sending: "发送中",
  send_uncertain: "发送待核对",
};
const initialForm = {
  name: "",
  productId: "",
  seller: "",
  goal: "确认产品兴趣",
  language: "English",
  rules: "",
  confirmed: false,
};
function ToolButton({ icon: Icon, label, ...props }) {
  return (
    <button
      type="button"
      className="op-tool"
      title={label}
      aria-label={label}
      {...props}
    >
      <Icon size={17} />
    </button>
  );
}
function safeCsv(value) {
  const text = String(value ?? "");
  return `"${(/^[\s]*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
}
function editorFrom(item) {
  return { sourceId: item?.id, revision: item?.revision, subject: item?.subject || "", body: item?.body || "", baseSubject: item?.subject || "", baseBody: item?.body || "" };
}

// 生产台只负责首次开发与未回复跟进，不承接客户来信的沟通助手功能。
export function Outreach({ plan, onUpgrade, onNavigate, initialTaskId = "" }) {
  const [catalog, setCatalog] = useState({
    customers: [],
    products: [],
    tasks: [],
    maxBatchSize: 20,
  });
  const [batches, setBatches] = useState([]),
    [batchId, setBatchId] = useState("");
  const [detail, setDetail] = useState(null),
    [itemId, setItemId] = useState("");
  const [form, setForm] = useState(initialForm),
    [taskId, setTaskId] = useState(initialTaskId),
    [customerIds, setCustomerIds] = useState([]);
  const [creating, setCreating] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState("");
  const [editor, setEditor] = useState(editorFrom(null)),
    [rules, setRules] = useState(""),
    [day, setDay] = useState(3);
  const dialogRef = useRef(null);
  const items = detail?.items || [],
    selected = items.find((i) => i.id === itemId);
  const dirty = Boolean(
    selected?.draft_id &&
      (editor.subject !== editor.baseSubject || editor.body !== editor.baseBody),
  );
  const stale = Boolean(selected?.draft_id && editor.revision !== selected.revision);
  const canSend = plan?.isAdmin || plan?.features?.email_send;
  const editable =
    selected?.draft_status === "draft" &&
    !["queued", "generating"].includes(selected?.status);
  const visibleCustomers = catalog.customers.filter(
    (c) => !taskId || c.taskIds.includes(taskId),
  );
  const visibleItems = items.filter(
    (i) =>
      (filter === "all" || i.status === filter) &&
      `${i.company} ${i.country}`.toLowerCase().includes(search.toLowerCase()),
  );
  const pending = items.filter((i) =>
    ["queued", "generating"].includes(i.status),
  ).length;
  function failure(e) {
    setError(e.message);
    if (e.upgrade) onUpgrade("ai_outreach");
  }
  useEffect(() => {
    let live = true;
    Promise.all([request("/outreach/catalog"), request("/outreach/batches")])
      .then(([c, b]) => {
        if (!live) return;
        setCatalog(c);
        setBatches(b.batches);
        setBatchId(b.batches[0]?.id || "");
        if (initialTaskId) setCreating(true);
      })
      .catch((e) => live && failure(e))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);
  // 轮询只更新服务端数据，同一版本的刷新不覆盖用户正在编辑的内容。
  useEffect(() => {
    if (!batchId) return;
    let live = true,
      timer;
    async function poll() {
      try {
        const data = await request(`/outreach/batches/${batchId}`);
        if (!live) return;
        setDetail(data);
        setItemId((id) =>
          data.items.some((i) => i.id === id) ? id : data.items[0]?.id || "",
        );
      } catch (e) {
        if (live) failure(e);
      }
      if (live) timer = setTimeout(poll, 2000);
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [batchId]);
  useEffect(() => {
    setEditor(current => current.sourceId !== selected?.id || (current.subject === current.baseSubject && current.body === current.baseBody) ? editorFrom(selected) : current);
  }, [selected?.id, selected?.revision]);
  useEffect(() => {
    setRules(detail?.settings.rules || "");
  }, [detail?.id]);
  useEffect(() => {
    if (creating && !dialogRef.current?.open) dialogRef.current?.showModal();
    if (!creating && dialogRef.current?.open) dialogRef.current.close();
  }, [creating]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function perform(action, success) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await action();
      if (data?.items) setDetail(data);
      if (success) setMessage(success);
    } catch (e) {
      failure(e);
    } finally {
      setBusy(false);
    }
  }
  function changeSelection(action) {
    if (busy) return;
    if (!dirty || window.confirm("当前修改尚未保存，是否放弃修改？")) action();
  }
  function openComposer() {
    changeSelection(() => {
      const last = detail?.settings || batches[0]?.settings || {};
      setForm({ ...initialForm, ...last, name: "", confirmed: false });
      setError("");
      setCreating(true);
    });
  }
  async function create(event) {
    event.preventDefault();
    await perform(async () => {
      const data = await request("/outreach/batches", {
        method: "POST",
        body: { ...form, customerIds },
      });
      setBatchId(data.id);
      setItemId(data.items[0]?.id || "");
      setCreating(false);
      setForm(initialForm);
      setCustomerIds([]);
      const list = await request("/outreach/batches");
      setBatches(list.batches);
      return data;
    }, "批次已提交，等待服务器生成草稿");
  }
  function review(action) {
    perform(
      () =>
        request(`/outreach/items/${selected.id}/review`, {
          method: "POST",
          body: { action, revision: selected.revision || undefined },
        }),
      action === "approve" ? "当前版本已审核，尚未发送" : "已跳过此客户",
    );
  }
  function exportCsv() {
    const rows = items
      .filter((i) => i.draft_id)
      .map((i) => [
        i.company,
        i.country,
        labels[i.status],
        i.subject,
        i.body,
        i.evidence.join("\n"),
      ]);
    const csv = [
      ["客户", "市场", "审核状态", "主题", "正文", "证据来源"],
      ...rows,
    ]
      .map((r) => r.map(safeCsv).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "开发信生产台.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const pick = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  return (
    <section className="view outreach-production">
      <header className="op-heading">
        <div>
          <p className="eyebrow">OUTREACH STUDIO</p>
          <h2>开发信生产台</h2>
        </div>
        <div className="op-actions">
          <ToolButton
            icon={Download}
            label="导出本批草稿"
            disabled={!items.some((i) => i.draft_id)}
            onClick={exportCsv}
          />
          <button
            className="primaryButton"
            onClick={openComposer}
          >
            <Plus size={16} />
            准备新批次
          </button>
        </div>
      </header>
      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="op-notice" role="status">
          {message}
        </p>
      )}
      <div className="op-toolbar">
        <label>
          开发批次
          <select
            aria-label="开发批次"
            value={batchId}
            onChange={(e) =>
              changeSelection(() => {
                setDetail(null);
                setItemId("");
                setBatchId(e.target.value);
              })
            }
          >
            <option value="" disabled>
              选择批次
            </option>
            {batches.map((b) => (
              <option value={b.id} key={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <span>
          已处理{" "}
          <b>
            {items.length - pending}/{items.length}
          </b>
        </span>
        <progress
          aria-label="批次准备进度"
          max={items.length || 1}
          value={items.length - pending}
        />
        <span>
          待审核 <b>{items.filter((i) => i.status === "review").length}</b>
        </span>
        <span>
          已审核 <b>{items.filter((i) => i.status === "approved").length}</b>
        </span>
      </div>
      {loading ? (
        <div className="emptyState" role="status">
          正在加载开发信工作区…
        </div>
      ) : !batchId ? (
        <div className="op-empty">
          <Mail size={40} />
          <h3>尚未准备开发信批次</h3>
          <button className="primaryButton" onClick={openComposer}>
            选择客户与产品
          </button>
        </div>
      ) : (
        <>
          <div className="op-workspace">
            <aside className="op-queue">
              <div className="op-queue-tools">
                <label className="op-search">
                  <Search size={16} />
                  <input
                    aria-label="搜索批次客户"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索客户或市场"
                  />
                </label>
                <select
                  aria-label="审核状态筛选"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">全部客户 · {items.length}</option>
                  {Object.entries(labels).map(([value, text]) => (
                    <option key={value} value={value}>
                      {text}
                    </option>
                  ))}
                </select>
              </div>
              <div className="op-queue-list">
                {visibleItems.map((i) => (
                  <button
                    type="button"
                    className={`op-customer ${selected?.id === i.id ? "is-selected" : ""}`}
                    key={i.id}
                    onClick={() => changeSelection(() => setItemId(i.id))}
                  >
                    <strong>{i.company}</strong>
                    <span>
                      {i.country} ·{" "}
                      {i.day_offset ? `第${i.day_offset}天跟进` : "首次开发"}
                    </span>
                    <span className={`op-status op-${i.status}`}>
                      {labels[i.status] || i.status}
                    </span>
                  </button>
                ))}
                {!visibleItems.length && (
                  <p className="op-muted">没有符合条件的客户</p>
                )}
              </div>
            </aside>
            <main className="op-editor">
              {selected ? (
                <>
                  <header>
                    <div>
                      <h3>{selected.company}</h3>
                      <p>{selected.contact_email || "待补充公开商务邮箱"}</p>
                    </div>
                    <span className={`op-status op-${selected.status}`}>
                      {labels[selected.status]}
                    </span>
                  </header>
                  {selected.draft_id ? (
                    <>
                      <label>
                        邮件主题
                        <input
                          aria-label="邮件主题"
                          maxLength={220}
                          value={editor.subject}
                          readOnly={!editable || busy}
                          onChange={(e) =>
                            setEditor({ ...editor, subject: e.target.value })
                          }
                        />
                      </label>
                      <label className="op-body-label">
                        邮件正文
                        <textarea
                          aria-label="邮件正文"
                          maxLength={6000}
                          value={editor.body}
                          readOnly={!editable || busy}
                          onChange={(e) =>
                            setEditor({ ...editor, body: e.target.value })
                          }
                        />
                      </label>
                      <div className="op-editor-footer">
                        <span className="op-muted">
                          {dirty
                            ? "有未保存修改"
                            : `版本 ${selected.revision} · ${editor.body.length} 字符`}
                        </span>
                        <div className="op-actions">
                          <ToolButton
                            icon={Copy}
                            label="复制正文"
                            onClick={() =>
                              perform(
                                () =>
                                  navigator.clipboard.writeText(editor.body),
                                "正文已复制",
                              )
                            }
                          />
                          <ToolButton
                            icon={Save}
                            label="保存草稿"
                            disabled={
                              !editable ||
                              !dirty || stale ||
                              busy ||
                              editor.subject.trim().length < 2 ||
                              editor.body.trim().length < 10
                            }
                            onClick={() =>
                              perform(
                                async () => {
                                  const data = await request(`/outreach/items/${selected.id}`, {
                                    method: "PUT",
                                    body: {
                                      subject: editor.subject, body: editor.body,
                                      revision: editor.revision,
                                    },
                                  });
                                  setEditor(editorFrom(data.items.find(i => i.id === selected.id)));
                                  return data;
                                },
                                "草稿已保存，需要重新审核",
                              )
                            }
                          />
                        </div>
                      </div>
                      {stale && <div className="op-safety" role="alert">服务器草稿已更新，本地修改已保留。<button type="button" className="secondaryButton" onClick={() => changeSelection(() => setEditor(editorFrom(selected)))}>载入服务器版本</button></div>}
                      <div className="op-review-actions">
                        <button
                          className="secondaryButton"
                          disabled={!editable || dirty || busy}
                          onClick={() => review("skip")}
                        >
                          <SkipForward size={16} />
                          跳过
                        </button>
                        <button
                          className="primaryButton"
                          disabled={
                            !editable ||
                            dirty ||
                            busy ||
                            selected.status === "approved"
                          }
                          onClick={() => review("approve")}
                        >
                          <Check size={16} />
                          审核通过
                        </button>
                        <button
                          className="secondaryButton"
                          disabled={
                            selected.status !== "approved" || dirty || busy
                          }
                          onClick={() =>
                            canSend
                              ? onNavigate("send")
                              : onUpgrade("email_send")
                          }
                        >
                          确认发送{!canSend && " · 升级"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="op-empty">
                      <Mail size={32} />
                      <h3>{labels[selected.status]}</h3>
                      <p>{selected.reason || "等待服务器处理"}</p>
                      {selected.status === "needs_info" && (
                        <button
                          className="secondaryButton"
                          onClick={() => onNavigate("ledger")}
                        >
                          完善客户台账
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="op-empty">正在读取客户队列…</div>
              )}
            </main>
            <aside className="op-evidence">
              <h3>开发依据</h3>
              <dl>
                <dt>本次产品</dt>
                <dd>
                  {catalog.products.find(
                    (p) => p.id === detail?.settings.productId,
                  )?.name || "产品已删除或停用"}
                </dd>
                <dt>开发目标</dt>
                <dd>{detail?.settings.goal}</dd>
                <dt>写作理由 / 待处理项</dt>
                <dd>{selected?.reason || "尚未生成"}</dd>
              </dl>
              <h4>客户证据</h4>
              <ul>
                {selected?.evidenceFacts?.map(({ url, quote }, index) => (
                  <li key={url + index}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      来源 {index + 1}
                      <ExternalLink size={13} />
                    </a>
                    <small>{new URL(url).hostname}</small>
                    {quote && <blockquote>{quote}</blockquote>}
                  </li>
                ))}
              </ul>
              {!selected?.evidence?.length && (
                <p className="op-muted">尚无证据链接</p>
              )}
              <p className="op-safety">
                AI草稿待人工核对；公开链接不代表采购意向已确认。
              </p>
              <h4>未回复跟进</h4>
              <select
                aria-label="跟进天数"
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {[3, 7, 14].map((d) => (
                  <option key={d} value={d}>
                    首次发送后第 {d} 天
                  </option>
                ))}
              </select>
              <button
                className="secondaryButton"
                disabled={
                  busy ||
                  dirty ||
                  !selected ||
                  selected.day_offset !== 0 ||
                  !["approved", "sent_locked"].includes(selected.status)
                }
                onClick={() =>
                  perform(
                    () =>
                      request(`/outreach/items/${selected.id}/followups`, {
                        method: "POST",
                        body: { day },
                      }),
                    "跟进草稿已加入队列，不会自动发送",
                  )
                }
              >
                准备跟进草稿
              </button>
              <p className="op-muted">
                客户已回复或退订时停止开发；跟进到期仍需人工确认。
              </p>
            </aside>
          </div>
          <div className="op-batch-rules">
            <label>
              本批补充要求
              <input
                aria-label="本批补充要求"
                maxLength={2000}
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                placeholder="例如：不提价格，先询问是否需要产品目录"
              />
            </label>
            <button
              className="secondaryButton"
              disabled={
                busy ||
                pending > 0 ||
                dirty ||
                !items.some(
                  (i) =>
                    ![
                      "approved",
                      "skipped",
                      "sent_locked",
                      "sending",
                      "send_uncertain",
                    ].includes(i.status),
                )
              }
              onClick={() => {
                if (
                  window.confirm(
                    "重新生成未审核草稿将消耗AI额度；已审核和已跳过的内容不变。继续？",
                  )
                )
                  perform(
                    () =>
                      request(`/outreach/batches/${batchId}/rewrite`, {
                        method: "POST",
                        body: { rules },
                      }),
                    "未审核草稿已重新排队",
                  );
              }}
            >
              <RefreshCw size={16} />
              重试 / 重写未审核草稿
            </button>
          </div>
        </>
      )}
      <dialog
        ref={dialogRef}
        className="op-dialog"
        aria-labelledby="op-create-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setCreating(false);
        }}
      >
        <form onSubmit={create}>
          <header>
            <h3 id="op-create-title">准备开发信批次</h3>
            <ToolButton
              icon={X}
              label="关闭批次设置"
              disabled={busy}
              onClick={() => setCreating(false)}
            />
          </header>
          {error && (
            <p className="formError" role="alert">
              {error}
            </p>
          )}
          <div className="op-form-grid">
            <label>
              批次名称
              <input
                aria-label="批次名称"
                required
                maxLength={100}
                value={form.name}
                onChange={(e) => pick("name", e.target.value)}
              />
            </label>
            <label>
              产品
              <select
                aria-label="开发产品"
                required
                value={form.productId}
                onChange={(e) => pick("productId", e.target.value)}
              >
                <option value="">请选择产品</option>
                {catalog.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              目标
              <select
                value={form.goal}
                onChange={(e) => pick("goal", e.target.value)}
              >
                {[
                  "确认产品兴趣",
                  "发送产品目录",
                  "邀请样品评估",
                  "寻找采购负责人",
                ].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              语言
              <select
                value={form.language}
                onChange={(e) => pick("language", e.target.value)}
              >
                {["English", "Deutsch", "Español", "Français", "中文"].map(
                  (l) => (
                    <option key={l}>{l}</option>
                  ),
                )}
              </select>
            </label>
          </div>
          <label>
            已确认的企业与供应资料
            <textarea
              aria-label="已确认的企业与供应资料"
              required
              minLength={10}
              maxLength={4000}
              rows={3}
              value={form.seller}
              onChange={(e) => pick("seller", e.target.value)}
              placeholder="公司名称、签名、产品优势；仅填写可以核实的事实"
            />
          </label>
          <label>
            补充要求
            <textarea
              rows={2}
              maxLength={2000}
              value={form.rules}
              onChange={(e) => pick("rules", e.target.value)}
            />
          </label>
          <label>
            客户来源
            <select
              aria-label="客户来源"
              value={taskId}
              onChange={(e) => {
                setTaskId(e.target.value);
                setCustomerIds([]);
              }}
            >
              <option value="">全部客户台账</option>
              {catalog.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.product} · {t.market}
                </option>
              ))}
            </select>
          </label>
          <div className="op-picker-head">
            <label className="op-check">
              <input
                type="checkbox"
                aria-label="选择本组客户"
                checked={
                  visibleCustomers.length > 0 &&
                  visibleCustomers
                    .slice(0, catalog.maxBatchSize)
                    .every((c) => customerIds.includes(c.id))
                }
                onChange={(e) =>
                  setCustomerIds(
                    e.target.checked
                      ? visibleCustomers
                          .slice(0, catalog.maxBatchSize)
                          .map((c) => c.id)
                      : [],
                  )
                }
              />
              选择本组客户
            </label>
            <span>
              {customerIds.length}/{catalog.maxBatchSize}
            </span>
          </div>
          <div className="op-customer-picker">
            {visibleCustomers.map((c) => (
              <label className="op-check" key={c.id}>
                <input
                  type="checkbox"
                  aria-label={`选择 ${c.company}`}
                  checked={customerIds.includes(c.id)}
                  disabled={
                    !customerIds.includes(c.id) &&
                    customerIds.length >= catalog.maxBatchSize
                  }
                  onChange={(e) =>
                    setCustomerIds((ids) =>
                      e.target.checked
                        ? [...ids, c.id]
                        : ids.filter((id) => id !== c.id),
                    )
                  }
                />
                <span>
                  {c.company}
                  <small>
                    {c.country} · {c.contactEmail || "缺少商务邮箱"}
                  </small>
                </span>
              </label>
            ))}
            {!visibleCustomers.length && (
              <p>没有已进入台账的客户，请先核验并导入客户台账。</p>
            )}
          </div>
          <label className="op-check">
            <input
              type="checkbox"
              required
              checked={form.confirmed}
              onChange={(e) => pick("confirmed", e.target.checked)}
            />
            我确认卖方资料真实，并同意将所选客户证据与产品资料提交给已配置的AI服务。只生成草稿，不自动发送。
          </label>
          <footer>
            <button
              className="primaryButton"
              disabled={busy || !customerIds.length || !form.confirmed}
            >
              {busy ? "提交中…" : `准备 ${customerIds.length} 家客户草稿`}
            </button>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
