# AI 外贸客户开发工作台 V5

面向外贸企业、SOHO 和业务员，将客户开发、公开证据核验、客户台账、开发信、报价、邮件收发和持续跟进整合到同一套工作台。重点不是堆积公司名单，而是优先处理有证据、匹配度高、值得进一步联系的买家。

项目正式域名：[shaoyuai.cn](https://shaoyuai.cn) · 备案号：粤ICP备2026140047号-1

> 更新日期：2026-09-29。本文按《AI外贸工作台 V5 系统全景文档》（2026-09-07，`8c098db`）的结构重写，并对照仓库业务基线 `55c6c5c` 更新。已纳入正式客户登录、离线授权和开发信生产台；旧全景文档中的页面数、路由数、表数、测试数量及线上版本不直接沿用。本文不是本次线上部署或真实服务验收证明。

## 目录

- [系统定位与业务边界](#系统定位与业务边界)
- [核心业务流程](#核心业务流程)
- [页面与功能](#页面与功能)
- [套餐角色与授权](#套餐角色与授权)
- [技术架构与目录](#技术架构与目录)
- [快速开始](#快速开始)
- [真实服务接入](#真实服务接入)
- [接口与数据](#接口与数据)
- [测试与验收](#测试与验收)
- [部署与客户交付](#部署与客户交付)
- [安全与已知限制](#安全与已知限制)
- [维护入口与文档](#维护入口与文档)

## 系统定位与业务边界

系统采用前后端代码分离、运行时可单体部署的架构：开发时 React/Vite 与 Express 分别运行；生产可由 Express 同时提供 API 和前端静态文件。SQLite 保存业务数据与主要配置。

- 不承诺每次找到指定数量的有效客户。证据不足时显示缺口或部分完成，不用样例补数。
- 匹配度、可信度和背调结论包含 AI 辅助判断，不等于已确认采购意向、信用或交易结果。
- 产品认证、价格、交期、产能及合同承诺必须有真实依据并经人工确认。
- 草稿生成和审核通过均不自动发送；真实邮件必须经过发送前预览、证据核对与再次确认。
- SMTP 接受不等于最终送达；网络结果不确定时锁定草稿，禁止盲目重发。
- 自动收信只读 INBOX，不修改已读状态、不移动或删除邮件、不自动回复。
- 云端体验数据保存在部署服务器；客户本机安装的数据才保存在客户电脑。第三方 AI 会接收调用所需资料，不能把“本地部署”解释成所有数据都不出机。
- 公开体验默认按20家客户名额计量，不是20次操作。正式套餐总量、单批上限、并发、服务商额度与限速是不同约束。

本项目用于技术学习、个人研究和自有业务交付。参考站只用于理解业务与交互，不包含其专有素材、真实客户数据库或私有后端逻辑。

## 核心业务流程

```text
准备企业与产品资料
  → 选择产品、目标市场、客户类型、获客 Skill 与手动条件
  → 后台搜索及公开证据核验 / 导入客户自有海关数据
  → 按证据、匹配度与风险筛选客户，进入台账
  → 批次准备开发信，逐封编辑和审核
  → 选择邮箱、核对收件人与来源、再次确认发送
  → 只读同步回复、人工分析并持续跟进
```

### 客户开发与核验

手动输入的产品、市场、排除条件优先于 Skill 默认规则。任务按每20家分组推进，服务端保存任务状态、组内进度和实际结果。搜索可使用内置 Tavily + AI，也可接入受信任的外置 Research Agent；后端校验结构并再次核对公开来源中的证据原文。

没有可执行的获客服务时明确报错，不创建虚假任务、不扣开发名额。失败或部分完成按实际处理规则结算；历史演示数据不冒充真实客户。任务结果与客户台账按用户归属隔离。

### 开发信生产台

选择一批已进入台账的客户，指定产品、语言和开发目标，确认卖方资料后由后台逐项生成草稿。页面采用“客户队列 / 正文编辑 / 证据与写作理由”三栏结构，支持搜索、状态筛选、编辑、审核、跳过和CSV导出。

- 正文复用 `email_drafts`，生产台与邮件发送页使用同一份草稿。
- 审核绑定 `revision`；正文修改后撤销审核，旧版本不能覆盖新版本。
- 批量重写仅处理未审核项，保留已审核、已跳过和发送锁定内容。
- 缺少必要资料时显示待补充；AI失败不会悄悄替换成模板并宣称成功。
- 支持第3、7、14天未回复跟进草稿，不自动发信；首封真实发送到期后仍需人工确认。
- 客户已回复或退订时停止开发流程。回复后的理解、报价协商与项目推进仍属于原有沟通助手，不与生产台合并。
- 服务重启后中断项等待人工重试，不擅自重复消耗模型额度。

### 客户台账、海关与导出

客户阶段为：新线索 → 已筛选 → 待开发 → 已联系 → 已回复 → 已报价 → 已成交。台账支持客户编码带入、手工维护、沟通日志和跟进动作。

海关文件先形成导入批次，经过字段识别、日期等校验与筛选后再进入业务使用，不把全部交易记录自动当作有效线索。仓库业务基线支持 CSV、TSV、XLS、XLSX；具体上传约束以接口与当前版本解析器为准。平台不附带全球海关数据库。

导出按套餐区分 CSV、专业 Excel 和飞书 Bitable。专业 Excel 使用区间权限，仅增长版具备，转化版对应高级出口为飞书同步；平台管理员拥有全部功能。

## 页面与功能

前端使用 Hash 路由。导航、页面和动作级权限共同提供提示，真正限制由后端执行。

| 分组 | 页面 / Hash | 功能与边界 |
| --- | --- | --- |
| 获客 | 工作台 `#dashboard` | 任务、有效客户、高匹配、待跟进和草稿聚合 |
| 获客 | 客户开发 `#tasks` | Skill选择、条件验证、创建、分组进度、取消、结果 |
| 获客 | 客户线索 `#leads` | 证据、评分、风险、筛选及客户导出 |
| 获客 | 深度背调 `#research` | 轻量/深度辅助研究；具体能力与配额按套餐 |
| 获客 | 海关数据 `#customs` | 模板、上传解析、筛选、历史批次与删除 |
| 经营 | 开发信 `#outreach` | 批次生成、证据摘录、编辑审核、未回复跟进 |
| 经营 | 跟进日程 `#followups` | 到期动作、完成/跳过状态及记录 |
| 经营 | 客户台账 `#ledger` | 客户CRUD、编码、阶段和沟通日志 |
| 经营 | AI收件箱 `#inbox` | 手工导入、IMAP同步、翻译和回复分析 |
| 转化 | 外贸报价 `#quote` | 报价及条款辅助，价格和承诺人工核对 |
| 转化 | 邮件发送 `#send` | 发件邮箱、完整预览、二次确认和发送审计 |
| 独立服务 | 沟通助手 `#assistant` | 免费能力与独立付费服务展示，不等于套餐自动包含付费服务 |
| 产品 | 产品库 `#products` | 产品资料、标准模板和批量导入 |
| 产品 | 产品知识库 `#knowledge` | RAG-lite关键词检索，不等于已部署独立向量平台 |
| 工具 | 导出中心 `#exports` | CSV、Excel、飞书分档导出 |
| 工具 | 企业与AI设置 `#profile` | AI、搜索、邮箱、飞书及本机桥接配置 |
| 账户 | 套餐与公开体验 `#trial` | 套餐和数据使用说明 |
| 平台管理 | 管理员后台 `#admin` | 用户、套餐、体验名额、收款、审计和商业授权 |
| 客户本机 | 账号与授权 `#license` | 授权安装/续期、状态和客户密码管理 |

## 套餐角色与授权

套餐单源：[planService.js](server/src/services/planService.js)。三档共用同一套前端和后端，不维护三份项目。

| 项目 | 探客版 ¥299 | 增长版 ¥599 | 转化版 ¥999 |
| --- | --- | --- | --- |
| 套餐键 | `explorer` | `growth` | `conversion` |
| 单任务目标上限 | 20 | 100 | 500 |
| 并发任务 | 1 | 3 | 10 |
| 客户台账容量 | 500 | 5000 | 不限 |
| 获客Skill配置数 | 1 | 3 | 6 |
| 轻量背调/月 | 90 | 900 | 不限 |
| 海关记录/月 | 不含 | 3000 | 不限 |
| CSV / 开发信基础能力 | 有 | 有 | 有 |
| 专业Excel | 不含 | 有 | 飞书作为对应高级出口 |
| 飞书 / 深度背调 | 不含 | 不含 | 有 |
| SMTP邮箱 / 每日发信上限 | 不含 | 不含 | 5个 / 100封 |
| AI收件箱 | 不含 | 不含 | 有 |

“不限开发总量”仍受真实搜索、模型额度和服务商限制影响，不承诺固定单客户成本。团队成员展示配额不表示多人邀请与子账号管理已实现。

权限有四个不同层次：

1. 前端展示全部功能，按套餐提供直接进入、页面内升级或模块锁定。
2. 后端 `requireCapability` 校验能力，无权返回 `403 + UPGRADE_REQUIRED`。
3. 按用户验证任务、客户、邮箱、草稿等资源归属，不能只靠资源ID访问。
4. 客户安装模式验证签名授权文件，不能仅修改数据库 `plan` 获取正式能力。

| 运行模式 | 使用者 | 权限与数据 |
| --- | --- | --- |
| `cloud` | 平台方管理员、公开体验访客 | 平台管理员管理体验、财务及签发；访客不能真实收发邮件 |
| `customer` | 客户本机管理员 | 独立账号密码、独立数据与签名授权；关闭公开访客及平台管理API |

套餐、体验名额、正式授权和收款记录分别管理。升档、加量或授权不自动产生财务收入。沟通助手独立收费也不是修改平台套餐字段即可开通的支付系统。

## 技术架构与目录

```text
浏览器：React / Hash路由 / JWT / 服务端进度轮询
    ↓ /api
Express：鉴权 → 授权与套餐门禁 → Controller参数校验
    ↓
Service：任务、配额、AI、证据、邮件、安全发送、商业交付
    ↓
Repository → SQLite（按用户隔离）
    ↔ AI兼容接口、Tavily、外置Agent、SMTP、IMAP、飞书
    ↔ 显式启用的本机Codex文本桥接
```

### 依赖基线

下表对应已提交业务基线 `55c6c5c`，不是建议忽略安全更新。安装应使用相应提交的锁文件；未提交的依赖升级不属于本次README同步范围。

| 层 | 主要依赖与版本 |
| --- | --- |
| 前端 | React / React DOM 18.3.1、Vite 5.4.11、lucide-react 0.468.0 |
| 后端 | Node.js原生 `node:sqlite`、Express 4.21.2 |
| 鉴权和校验 | jsonwebtoken 9.0.2、bcryptjs 2.4.3、Zod 3.24.1 |
| 收发邮件 | Nodemailer 6.9.16、ImapFlow 1.7.8、MailParser 3.9.22 |
| 表格 | ExcelJS 4.4.0、xlsx 0.18.5 |
| 接口文档 | swagger-jsdoc 6.2.8、swagger-ui-express 5.0.1 |
| 其他 | adm-zip，解析版本见后端锁文件；Node Test Runner及Playwright检查脚本 |

```text
client/src/
  App.jsx                 登录恢复、全局状态、Hash页面装配与轮询
  api.js                  JWT请求与统一业务错误处理
  data/mock.js            导航和展示配置，不是实时获客数据源
  components/             导航、任务表单、登录、升级、连接与管理组件
  pages/                  各业务页面，含开发信生产台及账号授权
server/
  src/index.js            数据库初始化、发送恢复与后台Worker启动
  src/routes.js           REST路由及权限入口
  src/controllers/        Zod参数校验、HTTP响应
  src/services/           业务、事务、外部连接及交付规则
  src/repositories/       SQLite读写与归属约束
  src/middleware/         登录、套餐、授权、安全及错误处理
  src/docs/               已补充的OpenAPI描述
  db/schema.sql           建表结构，配合src/db.js兼容迁移
  tests/                  隔离后端测试
  tools/delivery.mjs      打包、安装、授权、备份、恢复及升级
acquisition-skills/       获客策略文件
scripts/                  浏览器回归与专项检查
docs/                     实现、交付、修复和历史报告
deploy/                   部署文档与模板
```

## 快速开始

### 环境准备

需要 Git、npm 和支持 `node:sqlite` 的Node版本。商业交付文档记录过 Node 24.19.0 与25.2.1的验证；更换版本应重新跑测试。先核查：

```sh
node --version
node --input-type=module -e "import { DatabaseSync } from 'node:sqlite'; console.log(typeof DatabaseSync)"
```

以下命令在项目根目录执行，默认用于本机开发的 `cloud` 模式，不是正式客户安装流程。

### Windows PowerShell

```powershell
# 使用锁文件安装，根依赖包含前后端并行启动工具
npm.cmd ci
npm.cmd --prefix server ci
npm.cmd --prefix client ci

# 仅在当前终端设置开发运行环境，不写真实密码到README或仓库
$env:DEPLOYMENT_MODE = 'cloud'
$env:HOST = '127.0.0.1'
$env:PORT = '4000'
$env:CORS_ORIGIN = 'http://localhost:5173'
$env:JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:ADMIN_EMAIL = Read-Host '本地开发管理员邮箱'
$env:ADMIN_PASSWORD = Read-Host '设置独立开发密码' -MaskInput
$env:CODEX_BRIDGE_ENABLED = '0'

npm.cmd run dev
```

首次启动自动初始化数据库；已有同邮箱管理员不会因修改环境变量而自动重置密码。正式环境的JWT密钥应稳定保存在受保护配置中，不要每次启动都重生成。根脚本内含 `npm.cmd`，适用于Windows。

### Linux / macOS

先在安全的运行环境中配置同名变量，尤其是 `JWT_SECRET`、`ADMIN_EMAIL`、`ADMIN_PASSWORD`、`HOST` 和 `CORS_ORIGIN`，不要直接用未配置的默认管理员暴露公网。

```sh
npm ci
npm --prefix server ci
npm --prefix client ci

# 终端一：确保此进程继承已配置的环境
npm --prefix server run dev

# 终端二
npm --prefix client run dev -- --host 127.0.0.1
```

启动后：前端 `http://localhost:5173`，API `http://localhost:4000/api`，健康检查 `/api/health`，Swagger UI `/api-docs/`。Vite默认代理4000，可用 `API_PROXY_TARGET` 指向另一个独立后端端口；端口冲突不要停止别的项目。

`.env.example` 是示例，单纯复制为 `.env` 不保证Node启动自动读取。必须使用受控启动器、进程环境或明确的环境文件加载方式。

### 常用命令

```powershell
npm.cmd --prefix server run init:db  # 显式初始化/兼容迁移
npm.cmd run build                   # 前端生产构建
npm.cmd --prefix server test        # 后端隔离回归
npm.cmd run start                  # 仅启动后端，不自动构建前端
```

让Express托管已构建前端时，设置 `CLIENT_DIST_DIR=../../client/dist`，其相对位置基于 `server/src`。后端读取环境后才生效。部署前确认数据库路径和环境，禁止拿客户生产库做测试。

## 真实服务接入

服务凭据主要由用户在设置页保存到部署端SQLite，不回显明文、不写入客户导出。本地界面显示“配置就绪”不等于第三方服务端到端验收成功。

| 服务 | 前提与处理边界 |
| --- | --- |
| AI兼容接口 | 配置provider、模型、baseURL及必要Key；支持兼容OpenAI的服务和Ollama。未配置、超时或结构不合格要明确失败/降级 |
| 内置获客 | 当前用户配置并启用Tavily搜索和可执行AI；未设置外置Agent并不意味着无法获客 |
| 外置Research Agent | 可选 `RESEARCH_AGENT_URL` / `RESEARCH_AGENT_TOKEN`；返回结果仍需结构与证据校验 |
| SMTP | 套餐含发信能力、正式授权/平台管理员、邮箱为 `connected`；`mock_connected`不真实发送，`disabled`不可发送 |
| IMAP | 独立配置收信密码并明确启用，只读TLS INBOX、增量游标和去重；失败退避，不自动回复 |
| 飞书Bitable | 配置应用/表格标识及访问凭据；未配置的mock/degraded返回不是实际同步 |
| 本机Codex | 默认关闭，只给本机指定授权用户使用；不共享或打包Codex登录态，不在公网多租户服务复用个人会话 |

IMAP基线首次扫描最近100个UID，后续每批最多500个，单封大于2MB跳过；不是完整历史迁移，不保存附件，也不渲染HTML-only正文。翻译与分析由用户操作触发。

Codex桥接要求本机监听与显式设置 `CODEX_BRIDGE_ENABLED`、`CODEX_CLI_PATH`、`CODEX_BRIDGE_OWNER_ID`，CLI参数、安全模式和实际登录额度需在交付电脑核对。详见[真实连接说明](docs/V5-真实连接修复-2026-09-07.md)。

## 接口与数据

统一成功响应：

```json
{ "code": 0, "message": "success", "data": {} }
```

登录后使用Bearer JWT；公开初始化、平台登录和客户登录受运行模式限制。接口总表与权限顺序以 [routes.js](server/src/routes.js) 为准，不能只凭导航判断权限。

| 接口分组（均带 `/api`） | 主要用途 |
| --- | --- |
| `/health`、`/auth/bootstrap`、`/session` | 健康、部署模式与会话恢复 |
| `/guest/init`、`/auth/admin/login`、`/auth/customer/login` | 访客、平台与正式客户入口 |
| `/plans`、`/plans/me`、`/workbench` | 套餐与工作台指标 |
| `/tasks`、`/tasks/:id`、`/tasks/:id/cancel`、`/tasks/:id/leads` | 任务创建、读取、取消及结果 |
| `/acquisition-skills`、`/acquisition-skills/import-zip` | 获客策略及管理员导入 |
| `/products`、`/projects`、`/customer-ledger`、`/followups` | 产品、项目、客户和跟进CRUD |
| `/research/*`、`/knowledge/*`、`/assistant/reply` | 背调、知识检索和沟通辅助 |
| `/outreach/catalog`、`/outreach/batches`、`/outreach/items/:id` | 生产台来源、批次、编辑与审核；具体子路径见路由 |
| `/email-drafts`、`/email-drafts/:id/approve`、`/email-drafts/:id/send` | 草稿CRUD、发送核准与真实/模拟发送 |
| `/mailboxes`、`/mailboxes/:id/imap`、`/mailboxes/:id/sync` | 发件配置、收信配置与同步 |
| `/inbox/messages`、`/customs/imports`、`/exports/*` | 收件、海关与数据出口 |
| `/ai-settings`、`/search-settings` | 当前账号服务配置 |
| `/admin/*` | 运营、财务、额度和商业授权签发 |
| `/license/status`、`/license/install`、`/license/logs` | 客户授权状态、安装和日志 |

Swagger已补充开发信生产台接口描述，但**并非全站每条接口都已有完整OpenAPI文档**。其他业务参数以控制器中的Zod Schema为准。

常见业务错误：`UPGRADE_REQUIRED`（升级）、`QUOTA_EXHAUSTED`（名额不足）、`LICENSE_*`（授权问题）、`AGENT_NOT_CONFIGURED`（无可执行获客服务）、`AI_UNAVAILABLE`（模型失败）、`SEND_UNCERTAIN`（发送结果待核对）。HTTP 409通常表示状态或版本冲突，不应盲目重试。

数据关系概览：

```text
users → tasks → leads
      → products / projects → customer_accounts → customer_logs / followups
      → outreach_batches → outreach_items → email_drafts
      → mailboxes → mailbox_sync_settings / imap_seen
      → email_drafts → send_approvals / sent_emails
      → inbox_messages
      → customs_imports → customs_records
      → AI / 搜索配置、功能用量、体验与财务审计
商业授权：客户记录、签发与审计 + 客户本机签名授权文件
```

完整结构见 [schema.sql](server/db/schema.sql)，兼容迁移见 [db.js](server/src/db.js)。大多数业务数据带 `user_id`，资源查询与写入必须验证所有权。SQLite外键与事务用于维护关联及发信防重，不应手工改状态绕过审核。

## 测试与验收

```powershell
npm.cmd --prefix server test
npm.cmd run build
node scripts/verify-full-flow-ui.mjs
node scripts/verify-real-connections-ui.mjs
node scripts/verify-outreach-ui.mjs
```

浏览器检查需要Playwright及对应浏览器；部分脚本沿用工作站运行时路径，请核对脚本开头的定位方式，支持时设置 `PLAYWRIGHT_MODULE` 指向本机已安装的package.json。

历史证据：9月7日全流程106项、连接页面8项；9月9日生产台11项及1920/768/375宽度验证；9月23日本地后端77/77及构建通过。这些记录对应当时版本，本次README同步没有重新执行或宣称真实服务联测。

发布至少检查：构建、后端及浏览器回归、三档和管理员权限、数据库副本迁移及完整性、旧客户/草稿保留、版本冲突、健康接口、备份和回退。测试使用隔离库与明确替身，不消耗客户服务额度，不发真实邮件。正式验收另用客户授权账号和自有测试邮箱执行。

## 部署与客户交付

### 平台方云端

使用独立目录、进程、端口和数据库；可由Express托管构建文件，再由现有网关提供HTTPS。仓库保留 [Docker部署说明](deploy/ALIYUN_DEPLOY.md) 和 [Compose配置](docker-compose.aliyun.yml)，但不能直接套用去覆盖已有systemd或其他网站。

基础变量包括 `PORT`、`HOST`、`JWT_SECRET`、`ADMIN_EMAIL`、`ADMIN_PASSWORD`、`CORS_ORIGIN`、`CLIENT_DIST_DIR`、`DATABASE_PATH`、`ACQUISITION_SKILLS_DIR`、`DEPLOYMENT_MODE`。真实配置值、签发私钥位置、服务器路径及回退命令不写入README。

### 客户独立安装

必须走 [商业交付与离线授权](docs/商业交付与离线授权.md) 中的交付工具流程，不能把云端数据库、默认管理员和配置复制给客户。

1. 平台方生成并妥善保存Ed25519签发私钥，客户包只带公钥。
2. 创建客户记录，打包白名单程序；客户现场创建独立数据目录与初始登录密码。
3. 获取客户机器码，签发对应客户、机器、套餐和有效期的授权文件。
4. 客户在本机登录、导入授权后，配置自己的产品、AI、搜索与邮箱。
5. 用真实小批次和指定测试邮箱验收，再交付备份、恢复、升级与排障说明。

客户模式保留单个本机客户管理员，关闭公开体验和平台运营API。授权到期时业务失败关闭，保留必要的登录、续期和改密入口。修改数据库角色不应获得平台管理员权限。

### 备份与升级

`server/tools/delivery.mjs` 提供安装、打包、加密备份、恢复、迁移和升级相关工具。备份采用一致性SQLite快照及加密封装，可能包含AI与邮箱凭据，必须使用独立强密码安全保管。

程序按版本分目录、数据目录固定。升级前备份，恢复前停止对应客户进程并确认目标目录；任何线上操作都不得覆盖同机其他网站。具体命令、机器绑定和换机步骤按交付文档执行。

## 安全与已知限制

- 未配置管理员与JWT时不可将开发实例公开；CORS应限制为明确来源，生产使用HTTPS。
- API Key、邮箱授权码保存在部署端数据库，基线尚无字段级加密；密钥不回显不等于磁盘加密。主机权限和加密备份仍不可省略。
- 不提交 `.env`、数据库、导入文件、备份、日志、签发私钥、SSH凭据或Codex登录缓存。
- 证据抓取有公网地址、DNS、大小、超时等限制，不能放宽为任意内网抓取。
- 本地客户拥有机器和代码控制权，离线授权不能保证绝对不可破解；强撤销与可信授时需要额外机制。
- SQLite和当前后台队列面向单实例；不应启动多个Worker共享同一数据库来实现高可用。
- 不包含完整团队邀请/子账号、在线支付网关、自动开票、完整邮箱迁移或OAuth邮箱接入。
- 知识检索、AI背调与报价是辅助，不代替真实海关授权、制裁筛查或人工商务判断。
- 依赖安全告警需要持续审计；本文列出基线版本不代表已无漏洞，未提交的依赖更新须另行回归和发布。
- 用户须遵守目标市场隐私、反垃圾邮件及电子营销规则，并对数据来源、内容和发送行为负责。

## 维护入口与文档

| 修改内容 | 主要入口 |
| --- | --- |
| 套餐、配额、功能归属 | `server/src/services/planService.js` |
| 导航与页面装配 | `client/src/data/mock.js`、`client/src/App.jsx` |
| 视觉与响应式 | `client/src/styles.css`、页面局部样式 |
| API与参数 | `server/src/routes.js`、`controllers/` |
| 获客及证据 | `taskService.js`、`researchAgentClient.js`、`acquisitionEngine.js`、`publicEvidence.js` |
| 开发信生产台 | `Outreach.jsx`、`outreachService.js`、`outreachRepository.js` |
| 发信与收信 | `mailSafetyService.js`、`smtpClient.js`、`imapService.js` |
| 海关、Excel和飞书 | `customsParser.js`、`excelExporter.js`、`feishuClient.js` |
| 本机授权与交付 | `licenseService.js`、`runtimeLock.js`、`server/tools/delivery.mjs` |
| 测试 | `server/tests/`、`scripts/verify-*.mjs` |

服务文件位于 `server/src/services/`，页面位于 `client/src/pages/`。新增能力应同时处理权限、归属、错误、测试和交付说明，不用假数据掩盖失败。

- [项目开发全过程总结](docs/项目开发全过程总结.md)：历史演变记录；其中“生产台未提交”是9月23日当时状态，现已随 `55c6c5c` 入库。
- [开发信生产台实现与交付说明](docs/outreach-production.md)：业务规则、接口和验证范围。
- [商业交付与离线授权](docs/商业交付与离线授权.md)：客户安装与签发的操作依据。
- [套餐V5综合方案](docs/套餐V5改造综合方案.md)：方案不是自动等同于已完成功能。
- [全流程问题修复](docs/V5-全流程问题修复-2026-09-07.md)及[真实连接修复](docs/V5-真实连接修复-2026-09-07.md)。
- [管理员体验授权与财务](docs/管理员体验授权与财务汇总.md)。
- [历史交付报告索引](docs/delivery/2026-09-07/README.md)。

历史报告中的版本、测试数量和部署状态只代表对应时间点。以当前提交的代码、锁文件和经核对的发布记录为准，不能用“已推送”代替“已部署”，也不能用“测试通过”代替“真实客户验收”。
