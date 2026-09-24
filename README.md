# AI 外贸客户开发平台

一套面向外贸企业、SOHO 和业务员的本地化客户开发工作台。平台把客户开发任务、公开证据核验、客户线索、开发信、报价、跟进、收件箱、导出和商业授权放在同一套前后端工程里，重点不是堆名单，而是帮助用户优先处理有证据、匹配度高、值得联系的买家。

正式访问域名：<https://shaoyuai.cn>

备案号：粤ICP备2026140047号-1

> 本项目用于技术学习、个人研究和自有业务交付。界面、文案、数据结构和后端逻辑均为重新设计实现，不包含目标网站专有素材、真实客户数据库或第三方平台私有逻辑。

## 当前版本能力

- 客户开发任务：按产品、目标市场、客户类型、目标数量、排除条件和获客 Skill 创建任务。
- 客户线索：集中管理候选买家，展示匹配度、可信度、证据来源、联系方式、阶段和风险。
- 任务进度：按每 20 家为一组推进，支持多组任务并行显示进度；不足数量不会用假客户补齐。
- AI 开发信：基于客户证据和企业资料生成首封信、跟进信、写作理由和风险提示，发送前人工确认。
- 深度背调：支持轻量背调和转化版深度背调，背调结果回写线索。
- 海关数据：支持 CSV、TSV、Excel 导入，兼容中英文表头，提供标准模板下载、行级校验和月配额控制。
- 专业导出：CSV 基础导出、增长版专业 Excel 工作簿、转化版飞书智能表格同步入口。
- 邮件发送：真实 SMTP 发信、多邮箱配置、发送前审核、重复发送保护、发送结果待核对状态。
- AI 收件箱：IMAP 只读收信、去重、同步记录、回复分析和翻译接口。
- 产品与知识库：产品资料、RAG 知识检索、沟通助手入口。
- 管理后台：访客体验、套餐变更、体验额度、授权客户、财务汇总、操作审计。
- 商业交付：正式客户账号密码登录、客户管理员与平台管理员分离、签名 `license.json`、机器绑定、备份、恢复、升级和迁移工具。

## 套餐与权限

套餐和功能权限集中在 `server/src/services/planService.js`，前端展示与后端门禁共用同一套配置。前端锁定只负责提示，真正限制在后端 `requireCapability` 中间件。

| 套餐 | 价格 | 适用场景 | 关键限制 |
| --- | --- | --- | --- |
| 探客版 | ¥299 | 个人起步，跑通找客户与开发信 | 单任务 20 家、并发 1 组、1 套 Skill、客户台账 500 条、轻量背调 90 次/月 |
| 增长版 | ¥599 | 稳定获客，把线索管成客户池 | 单任务 100 家、并发 3 组、3 套 Skill、客户台账 5000 条、海关 3000 条/月、专业 Excel |
| 转化版 | ¥999 | 团队或高客单，形成获客到成交闭环 | 单任务 500 家、并发 10 组、6 套 Skill、深度背调、SMTP 发信、AI 收件箱、飞书同步 |

“不限开发总量”指平台不限制客户开发总量；实际运行仍受客户自行配置的 AI 模型、搜索服务额度、邮箱服务商限制和目标市场公开信息质量影响。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18.3.1、Vite 5.4.11、lucide-react 0.468.0 |
| 后端 | Node.js、Express 4.21.2、SQLite `node:sqlite` |
| 鉴权 | JWT、bcryptjs、客户登录限流 |
| 文件处理 | xlsx、exceljs、adm-zip |
| 邮件 | nodemailer、imapflow、mailparser |
| 校验与文档 | zod、swagger-jsdoc、swagger-ui-express |
| 商业授权 | Ed25519 签名授权文件、机器码校验、客户运行态锁定 |

## 项目结构

```text
.
├── client/                    # React + Vite 前端
│   └── src/
│       ├── components/        # 侧边栏、顶栏、登录框、升级弹窗、额度弹窗等
│       ├── pages/             # 工作台、任务、线索、开发信、海关、后台、授权等页面
│       ├── api.js             # 前端请求封装，全局处理 UPGRADE_REQUIRED / LICENSE_*
│       └── data/mock.js       # 导航和展示型配置
├── server/                    # Node + Express 后端
│   ├── db/schema.sql          # SQLite 表结构和初始化数据
│   ├── src/
│   │   ├── controllers/       # 控制层
│   │   ├── repositories/      # 数据访问层
│   │   ├── services/          # 业务服务、套餐、授权、AI、邮件、安全发送等
│   │   ├── middleware/        # 鉴权、能力门禁、错误处理、商业安全
│   │   ├── routes.js          # REST API 路由
│   │   └── index.js           # 服务入口
│   ├── tests/                 # Node test 测试
│   └── tools/delivery.mjs     # 客户安装、授权、备份、恢复、升级、迁移工具
├── acquisition-skills/        # 获客 Skill 模板
├── docs/                      # 方案、交付、真实连接、商业授权与历史报告
├── scripts/                   # 浏览器检查和专项验证脚本
└── package.json               # 根脚本
```

## 本地开发运行

当前根脚本面向 Windows PowerShell，使用 `npm.cmd`。

```powershell
npm.cmd run install:all
npm.cmd --prefix server run init:db
npm.cmd run dev
```

启动后访问：

- 前端开发地址：<http://localhost:5173>
- 后端接口地址：<http://localhost:4000/api>
- Swagger 文档：<http://localhost:4000/api-docs>
- 健康检查：<http://localhost:4000/api/health>

Linux / macOS 可分别进入 `client` 和 `server` 执行 `npm install`、`npm run build`、`npm run start`，或按部署脚本自行配置进程管理。

## 默认入口

- 访客体验：云端模式下可免注册进入，受客户数量额度限制。
- 平台管理员：仅用于平台方运营、套餐、体验额度、财务和授权签发。
- 正式客户：客户本机部署后使用邮箱和密码登录，通过签名授权文件确定套餐和有效期。

管理员账号、客户初始密码、授权签发和生产密钥只在内部交付流程中配置，不写入 README、不提交到仓库。

## 关键环境变量

README 只列通用配置类型，具体变量名、生产路径、密钥位置和客户安装参数见内部交付文档。

| 配置类型 | 用途 |
| --- | --- |
| 服务运行 | 端口、监听地址、跨域来源、前端构建目录 |
| 数据存储 | SQLite 数据库路径、获客 Skill 目录 |
| 账号安全 | JWT 密钥、管理员账号、客户初始密码 |
| 商业授权 | 运行模式、授权文件、公钥、平台方签发私钥 |
| 真实连接 | AI、搜索、SMTP、IMAP、飞书、外置 Agent |
| 本机桥接 | Codex 执行桥接，仅允许本机和指定用户显式启用 |

AI、搜索、SMTP、IMAP、飞书等真实服务配置主要由用户在系统设置页写入本地数据库；未配置时保持明确的未连接或降级状态，不用样例数据冒充真实结果。

## 常用命令

```powershell
# 安装前后端依赖
npm.cmd run install:all

# 初始化或迁移数据库
npm.cmd --prefix server run init:db

# 前后端开发模式
npm.cmd run dev

# 前端生产构建
npm.cmd run build

# 启动后端生产服务
npm.cmd run start

# 后端测试
npm.cmd --prefix server test
```

## 商业交付流程

平台方和客户本机是两种运行模式，不要把云端数据库或平台管理员账号复制给客户。

- 平台方生成并保管签名私钥，客户包只携带验签公钥。
- 平台管理员创建授权客户、选择套餐和有效期，并签发授权文件。
- 客户本机使用独立数据目录、独立登录密码和独立授权文件。
- 授权校验通过后，系统按签名文件中的套餐、有效期和机器码开放能力。
- 具体命令、目录规范和排障步骤见 `docs/商业交付与离线授权.md`，该文档按内部交付资料管理。

## 备份、恢复与升级

备份文件可能包含 AI、邮箱等服务配置，应使用独立强密码并妥善保存。

- 备份采用加密文件形式，密码不写入脚本、聊天记录或仓库。
- 恢复前必须关闭客户本机服务，并确认数据目录。
- 升级采用“程序目录分版本、数据目录固定”的方式，新版本不覆盖旧程序。
- 升级前先做加密备份，再运行新版本迁移；失败时回退到旧版本和升级前备份。

完整命令和客户现场操作步骤见内部交付文档。

## 真实连接边界

- 搜索和 AI：平台支持 OpenAI 兼容接口、DeepSeek、通义、Ollama 等兼容服务；调用内容按客户选择的服务商规则处理。
- 外置获客 Agent：未配置 `RESEARCH_AGENT_URL` 时不创建假任务、不扣额度。
- 邮件发送：真实 SMTP 仅对 `connected` 邮箱发出；`mock_connected` 只做演示，不向客户发送邮件。
- 自动收信：IMAP 只读同步，不做完整邮箱迁移。
- Codex 桥接：必须显式启用、限定本机和指定用户，不默认开放远程执行。
- 飞书同步：未配置真实 Bitable 时保持 mock / degraded 标记。

所有邮件发送前都必须人工预览、审核和再次确认。SMTP 接受不等于最终送达，投递结果仍需结合邮箱服务商回执和发件箱记录核对。

## API 文档

本地启动后访问：

```text
http://localhost:4000/api-docs
```

常用接口入口：

- `GET /api/health`
- `GET /api/auth/bootstrap`
- `POST /api/guest/init`
- `POST /api/auth/admin/login`
- `POST /api/auth/customer/login`
- `GET /api/session`
- `GET /api/plans`
- `GET /api/workbench`
- `POST /api/tasks`
- `GET /api/tasks/:id`
- `GET /api/license/status`
- `POST /api/license/install`

所有接口统一使用：

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

常见业务错误包括 `UPGRADE_REQUIRED`、`QUOTA_EXHAUSTED`、`LICENSE_REQUIRED`、`LICENSE_EXPIRED`、`AGENT_NOT_CONFIGURED`、`AI_UNAVAILABLE`、`SEND_UNCERTAIN`。

## 部署说明

生产环境建议使用独立应用目录、独立进程服务、独立端口和独立数据库，通过 Nginx 或同类网关反向代理。服务器上已有其它网站时，必须保留其它站点配置、服务和静态目录，不得覆盖或移动。

推荐生产部署原则：

- 使用独立应用目录、独立进程服务和独立端口。
- 使用 HTTPS，证书自动续期。
- 使用独立数据库路径和 `.env`。
- 部署前备份当前 `client/dist`、数据库和 Nginx 配置。
- 不上传 `.env`、SQLite 生产库、签名私钥、SSH 密钥、邮箱授权码或客户备份。
- 真实服务器路径、端口、服务名和回退命令仅记录在内部部署报告中。

## 安全说明

签名授权文件可以防止直接修改 SQLite 套餐字段获取正式能力，但离线、本地、客户完全控制源代码和运行机器的软件无法做到绝对不可破解。若需要强撤销、防复制或可信授时，应增加在线授权校验或硬件信任机制。

平台代码和交付包不得包含：

- 授权签发私钥或私钥路径
- 生产 `.env`
- 客户数据库、备份、邮箱授权码、AI API Key
- SSH / 云服务器登录凭据
- 本机 Codex 登录状态和缓存

## 参考文档

- `docs/套餐V5改造综合方案.md`
- `docs/商业交付与离线授权.md`
- `docs/V5-全流程问题修复-2026-09-07.md`
- `docs/V5-真实连接修复-2026-09-07.md`
- `docs/管理员体验授权与财务汇总.md`
- `docs/项目开发全过程总结.md`
