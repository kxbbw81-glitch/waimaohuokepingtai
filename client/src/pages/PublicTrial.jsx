export function PublicTrial() {
  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">08 · PUBLIC TRIAL</p><h2>公开体验</h2><p>用于体验外贸客户开发完整流程。试用状态下不连接真实邮箱、不直接发送邮件，关键客户判断与邮件发送由人工确认。</p></div>
      </div>
      <section className="pricingGrid">
        <article><span>¥299 轻量版</span><strong>无限开发客户</strong><p>远程安装部署一次、单人授权、每次最多 20 家、WebSearch 搜索、公开证据核验、匹配度评分、AI 个性化开发信、CSV 基础导出、3 天安装排障支持。</p></article>
        <article><span>¥499 标准版</span><strong>专业客户台账</strong><p>增加专业客户台账、海关数据和完整跟进能力，适合需要持续沉淀客户资产的用户。</p></article>
        <article><span>¥699 专业版</span><strong>回复闭环</strong><p>增加邮箱发送、AI 收件箱和客户回复闭环。首发体验价包含本地安装、基础配置、运行测试和操作教学。</p></article>
      </section>
      <section className="trialSummaryGrid" aria-label="公开体验能力边界">
        <article><strong>证据优先</strong><span>保留公开来源链接，结论与风险分开标记。</span></article>
        <article><strong>人工确认</strong><span>开发信生成后可编辑、复制，发送前必须确认。</span></article>
        <article><strong>本地数据</strong><span>客户台账、邮箱配置和运行设置保存在本地部署环境。</span></article>
      </section>
      <section className="modulePanel">
        <h3>本地部署与数据说明</h3>
        <p className="moduleCopy">客户台账、邮箱配置及主要设置保存在用户自己的电脑中。海关文件的识别、筛选和整理在本机运行。AI 功能可连接 OpenAI、DeepSeek、通义、Ollama 等兼容接口；本地部署后无数量限制，仅消耗客户自行配置的模型与搜索服务额度。DeepSeek v4 预估平均成本为 200 家客户数据约 0.3 元，实际以服务商计费为准。</p>
        <div className="trialCtas"><button className="primaryButton" type="button">预约安装演示</button><button className="secondaryButton" type="button">查看功能清单</button></div>
      </section>
    </section>
  );
}
