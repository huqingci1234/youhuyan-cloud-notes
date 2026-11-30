# 尤湖沿云文档

本项目使用 Cloudflare Workers + D1，不依赖 Supabase。

## 功能
- 邮箱注册、登录和退出（密码使用 PBKDF2-SHA256 哈希，登录令牌只以 SHA-256 哈希形式存入数据库）
- 用户只能读取和编辑自己的文档
- 自动保存；固定分享 token 对应同一文档，更新后分享页自动显示最新内容
- 分享页匿名只读
- 手机、电脑自适应页面

## 部署到 Cloudflare

1. 在 Cloudflare Dashboard 创建 D1 数据库，名称填写 `youhuyan-cloud-docs`。
2. 打开 D1 数据库的 Console，执行 `cloud-docs/schema.sql` 中全部 SQL。
3. 在仓库根目录的 `wrangler.toml` 中，把 `database_id` 的占位文字替换成刚创建的 D1 数据库 ID。
4. 将 GitHub 仓库连接到 Cloudflare Workers Builds（或在本地安装 Wrangler 后从仓库根目录执行 `npx wrangler deploy`）。部署时 Wrangler 会发布 `cloud-docs/` 静态资源和 Worker API。
5. 部署成功后，访问 Cloudflare 给出的 `*.workers.dev` 地址。先访问 `/api/health`，应返回 `ok: true`。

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
