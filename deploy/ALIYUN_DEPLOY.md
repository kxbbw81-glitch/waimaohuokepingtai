# 阿里云 ECS 单独部署说明

## 1. 服务器要求

- Ubuntu 22.04 LTS 或 Alibaba Cloud Linux 3
- 2 vCPU / 2GB RAM 起步
- 安全组开放 `80` 端口；如需 HTTPS，额外开放 `443`
- 已安装 Docker 与 Docker Compose v2

## 2. 上传项目

在本机项目目录打包后上传到服务器：

```bash
tar --exclude=node_modules --exclude=client/dist --exclude=server/db/app.sqlite -czf ai-trade-workbench.tar.gz useailiu-trial-clone
scp ai-trade-workbench.tar.gz root@YOUR_SERVER_IP:/opt/
```

在服务器解压：

```bash
cd /opt
tar -xzf ai-trade-workbench.tar.gz
cd useailiu-trial-clone
```

## 3. 配置环境变量

```bash
cp deploy/env.aliyun.example .env
nano .env
```

必须修改：

- `CORS_ORIGIN`：填写 `http://服务器IP` 或正式域名
- `JWT_SECRET`：至少 32 位随机字符串
- `ADMIN_EMAIL`：管理员邮箱
- `ADMIN_PASSWORD`：强密码

## 4. 启动

```bash
docker compose -f docker-compose.aliyun.yml --env-file .env up -d --build
```

## 5. 验证

```bash
docker compose -f docker-compose.aliyun.yml ps
curl http://127.0.0.1/api/health
```

浏览器访问：

- 前端：`http://服务器IP/`
- 接口文档：`http://服务器IP/api-docs/`

## 6. 数据位置

SQLite 数据保存在服务器项目目录：

```bash
./data/sqlite/app.sqlite
```

备份这个文件即可备份客户台账、任务、AI 配置状态、邮箱配置状态、海关导入记录和跟进记录。

## 7. 常用运维命令

```bash
docker compose -f docker-compose.aliyun.yml logs -f
docker compose -f docker-compose.aliyun.yml restart
docker compose -f docker-compose.aliyun.yml down
```
