# 尤湖沿云文档

本项目使用 Cloudflare Workers + D1，不依赖 Supabase。

## 功能
- 邮箱注册、登录和退出（密码使用 PBKDF2-SHA256 哈希，登录令牌只以 SHA-256 哈希形式存入数据库）
- 用户只能读取和编辑自己的文档
- 自动保存到 D1；固定分享 token 对应同一文档，更新后分享页自动显示最新内容
- 每次内容发生变化并成功保存时，自动保留修改前版本，最多保留最近 50 个版本，可预览和恢复
- 网络保存失败时，在当前设备暂存未同步内容；重新打开同一文档时可尝试恢复
- 可将个人文档导出为 JSON 备份文件，建议定期保存到独立设备或云盘
- 分享页匿名只读
- 手机、电脑自适应页面

## 部署到 Cloudflare

1. 在 Cloudflare Dashboard 创建 D1 数据库，名称填写 `youhuyan-cloud-docs`。
2. 打开 D1 数据库的 Console，执行 `cloud-docs/schema.sql` 中全部 SQL。
3. 在仓库根目录的 `wrangler.toml` 中，把 `database_id` 的占位文字替换成刚创建的 D1 数据库 ID。
4. 如果是已有数据库，先在 D1 Console 执行 `cloud-docs/migrations/0002_document_versions.sql`，为现有文档启用历史版本；该迁移使用 `IF NOT EXISTS`，不会删除原文档。新数据库则可直接执行更新后的 `cloud-docs/schema.sql`。
5. 部署 Worker 后，先检查 `/api/health`，再用测试账号创建文档、修改两次、打开历史版本并恢复，最后导出 JSON 备份。
6. 将 GitHub 仓库连接到 Cloudflare Workers Builds（或在本地安装 Wrangler 后从仓库根目录执行 `npx wrangler deploy`）。部署时 Wrangler 会发布 `cloud-docs/` 静态资源和 Worker API。
7. 部署成功后，访问 Cloudflare 给出的 `*.workers.dev` 地址。先访问 `/api/health`，应返回 `ok: true`。

## 本地部署命令
```bash
npx wrangler d1 create youhuyan-cloud-docs
# 将返回的 database_id 填入 wrangler.toml
npx wrangler d1 execute youhuyan-cloud-docs --remote --file=cloud-docs/schema.sql
npx wrangler deploy
```

## 安卓
Android 工作流从 `cloud-docs/` 复制同一套网页，避免打包仓库根目录的旧版页面。原生 APK 需要配置部署后的 API 域名；网页在 Cloudflare 同域部署时 API 使用相对路径。

## 安全提醒
- 不要把 Cloudflare API Token 或数据库凭据提交到 GitHub。
- Worker 不开放文档列表给匿名用户；只有持有分享链接 token 的访客可以只读访问对应文档。
- 上线前建议给注册、登录接口配置 Cloudflare Turnstile 或 Rate Limiting，减少撞库和滥用风险。
- JSON 导出是用户主动备份，不等于服务器端定时备份；要实现自动异地备份，还需配置独立 R2 存储桶和定时任务。
- 本机暂存只用于网络异常时的临时恢复，不是云端保存的替代品。看到“云端保存失败”时，请勿关闭页面，先重试或导出备份。
