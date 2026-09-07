# waimaohuoke

AI 外贸客户开发平台（UseAILiu Trial Clone）。

学习用途的全栈复刻项目，基于公开可访问页面 `https://useailiu.com/trial` 的布局和业务形态重新实现。

## 技术栈

- Frontend: React 18.3.1 + Vite 5.4.11
- Backend: Node.js 25 + Express 4.21.2
- Database: SQLite via `node:sqlite`
- Auth: JWT + bcryptjs
- API Docs: Swagger UI at `http://localhost:4000/api-docs`

## 一键运行

```bash
npm.cmd run install:all
npm.cmd run dev
```

打开 `http://localhost:5173`。

## 默认账号

- 访客入口：页面点击“访客体验”自动创建受限账号。
- 管理员入口：`admin@example.com` / `Admin@123456`

## 版权说明

本项目仅用于技术学习与个人研究。代码、文案和数据为重新设计的相似实现，不复制目标站专有素材、真实客户数据或后端逻辑。
