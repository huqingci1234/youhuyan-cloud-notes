# 尤湖沿智能笔记

个人使用的网页收藏与智能笔记系统。开发版网页与 API 由 Neon Functions 提供，云端数据保存在 Neon PostgreSQL。Android APP 打开同一套网页，并接收 Android 系统分享的网页链接。

## 当前部署

- Neon 项目：`youhuyan-smart-notes`（PostgreSQL 17，美国东部俄亥俄）
- 数据库：`youhuyan_notes`
- 分支：`main`
- Neon Function：`yhyapi`
- 开发版入口：`https://br-cold-dust-bogwe8nf-yhyapi.compute.c-11.us-east-2.aws.neon.tech/`
- API 健康接口：`/api/health`

网页静态资源与 API 同域部署，不需要额外配置 GitHub Pages、Cloudflare Token 或自定义域名。

## 已完成

- Neon PostgreSQL 数据库及管理员、会话、笔记、旧文档表和索引。
- Neon Data API 外部 JWT 验证；签名令牌只保存在函数 Secret 中。
- 启用数据库 RLS：管理员只能访问自己的笔记与会话；未登录访客不能直接访问数据库。
- 管理员账号已初始化，密码以 PBKDF2-SHA256 加盐哈希存储。
- Neon Function 已部署，包含 API 与网页静态资源。
- 管理员手机号 + 密码登录；不开放普通用户注册。
- 网页 URL 提取、标题/描述/图片/正文解析，笔记新增、编辑、删除、自动保存、标签和搜索。
- 公开笔记只读浏览、搜索，以及固定分享链接。
- Android WebView 和系统分享入口已配置为打开 Neon 开发版入口。

## 尚待验收或完善

- 需要通过部署后的在线请求完成健康检查、管理员登录、笔记新增/编辑/删除、访客只读和固定分享链接的端到端验证。
- Android Debug APK 正在构建；尚未完成真机安装与分享菜单测试。
- AI 摘要尚未接入，当前摘要栏为人工编辑。
- 图片目前保留网页远程预览地址；附件对象存储、自动备份和恢复测试尚未完成。
- 正式签名 APK 必须使用原有签名文件和安全保存的签名配置，不得生成新密钥替代。

## 安全边界

- 不要将 Neon JWT、数据库连接串、管理员密码或 Android 签名密钥提交到公开仓库。
- 前端只包含公开的 Function URL；数据库签名 JWT 仅保存在 Neon Function Secret。
- 未公开笔记仅管理员可见；公开笔记可被访客读取；固定分享链接仅供持有链接的人只读查看。
- 云端数据库是持久化数据源，不得以 WebView 本地缓存冒充云端保存。
- 网页抓取只接受公网 HTTP/HTTPS 地址，并限制重定向和内容大小；部分站点可能因登录、反爬、地区限制或 JavaScript 渲染无法完整提取。
