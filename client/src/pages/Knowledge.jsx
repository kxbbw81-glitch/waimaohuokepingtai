import { useEffect, useState } from "react";
import { request } from "../api.js";

// 产品知识库（增长版模块）：产品库 1:1 生成知识条目，RAG-lite 关键词加权检索。
export function Knowledge({ plan, onError }) {
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  async function loadStats() {
    try {
      setStats(await request("/knowledge/stats"));
    } catch (err) {
      onError?.(err);
    }
  }

  useEffect(() => { loadStats(); }, []);

  async function search(event) {
    event?.preventDefault();
    setError("");
    try {
      const data = await request(`/knowledge/search?q=${encodeURIComponent(query)}`);
      setResults(data);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">PRODUCT KNOWLEDGE BASE · 增长版模块</p><h2>产品知识库</h2><p>把产品库的参数、卖点、特点与认证整理成可检索的知识条目，供 AI 智能沟通、回复生成与报价引用。</p></div>
        {stats && <span className="panelStatus">{stats.products} 个产品 · {stats.chunks} 条知识</span>}
      </div>

      <div className="usageStrip">
        <span className="usageChip">知识来源 <b>产品库（1:1 生成）</b></span>
        <span className="usageChip">检索方式 <b>关键词加权 RAG-lite（零额外额度）</b></span>
        <span className="usageChip">使用方 <b>AI 智能沟通 / 回复生成 / 报价</b></span>
      </div>

      <section className="modulePanel">
        <div className="panelHead"><div><p className="eyebrow">RAG SEARCH</p><h2>知识检索</h2></div></div>
        <div className="panelBody">
          <form className="ledgerFormV2" onSubmit={search} style={{ gridTemplateColumns: "1fr auto" }}>
            <input placeholder="输入查询词，例如：foot massager CE 折叠 静音" value={query} onChange={(e) => setQuery(e.target.value)} style={{ minHeight: 40 }} />
            <button className="primaryButton" type="submit">检索知识库 →</button>
          </form>
          {error && <p className="formError">{error}</p>}
          {results && (
            <div className="leadCards" style={{ marginTop: 14 }}>
              {results.results.length ? results.results.map(({ product, chunk, score }) => (
                <article className="leadCard" key={product.id}>
                  <header className="lcHead">
                    <span className="lcNum">{product.productCode || "—"}</span>
                    <div className="lcTitle">
                      <span className="lcLoc">{product.country || product.category || "产品"}</span>
                      <h3>{product.name}</h3>
                      <p className="lcIntro">{product.applications}</p>
                    </div>
                    <span className="scoreBadge">相关度 <b>{score}</b></span>
                  </header>
                  <div className="lcBody" style={{ gridTemplateColumns: "1fr" }}>
                    <section className="lcCell">
                      <h4>知识条目（进入 AI 上下文的内容）</h4>
                      <p style={{ fontSize: 12, lineHeight: 1.8 }}>{chunk}</p>
                    </section>
                  </div>
                </article>
              )) : <p className="mutedCopy">没有命中知识条目。换个查询词，或先在产品库补充产品资料。</p>}
            </div>
          )}
        </div>
      </section>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelBody">
          <div className="gateRow unlocked">
            <span><b>与 AI 智能沟通的关系</b>：沟通助手生成回复时，会自动检索本知识库，把命中的产品参数与卖点作为上下文——这就是"结合你的产品资料生成回复"的实现。</span>
          </div>
        </div>
      </section>
    </section>
  );
}
