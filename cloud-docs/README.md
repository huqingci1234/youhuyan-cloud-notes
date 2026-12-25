# 尤湖沿智能笔记

个人使用的网页收藏与智能笔记系统。前端使用 GitHub Pages 免费地址，云端 API 与持久化数据库使用 Cloudflare Workers + D1。Android APP 通过 WebView 打开同一套页面，并接收 Android 系统分享的网页链接。

## 当前已实现的代码

- 管理员手机号 + 密码登录；不开放普通用户注册。
- D1 持久化结构：管理员、会话、网页笔记；旧文档表暂时保留用于迁移。
- 收集网页 URL，尝试提取网页标题、描述、Open Graph 图片和段落正文。
- 管理员编辑标题、描述、正文、个人摘要和标签；自动保存到云端。
- 管理员可选择公开笔记；访客免登录浏览、搜索公开笔记和打开原网页。
- 每条笔记可生成固定分享链接；内容更新后链接不变。
- Android 接收其他 APP 分享的 text/plain 网页链接，并转交给管理员登录后的收集流程。

## 目前还未完成

- Cloudflare D1 尚未创建或绑定，Worker 尚未成功部署。
- AI 摘要尚未接入；当前摘要栏是人工编辑字段。
- 图片目前只保存网页的远程预览地址；尚未下载到 R2，附件持久化和备份恢复尚未完成。
- 尚未完成真机端到端测试、正式签名 APK 和数据恢复测试。
- GitHub Pages 与 Cloudflare API 的最终地址需要在部署后配置。

因此，当前代码提交和 Android 构建成功都不等于云端服务已上线。

## GitHub Pages

仓库页面地址预计为：

`https://huqingci1234.github.io/youhuyan-cloud-notes/`

Pages 工作流从 `feature/smart-notes-v2` 分支的 `cloud-docs/` 目录发布前端。需要在仓库 Settings → Pages 中确认 Source 为 GitHub Actions，并在 Settings → Secrets and variables → Actions → Variables 中设置：

- `YHY_API_BASE`：部署成功后的 Worker 地址，例如 `https://youhuyan-smart-notes.<你的 workers.dev 子域>.workers.dev`。

该值是公开 API 地址，不是密钥。

## Cloudflare 后端首次部署

D1 数据库会由部署工作流自动创建或复用，无需手工填写 database ID。

另需设置 GitHub Actions Secrets：

- `CLOUDFLARE_API_TOKEN`：在 Cloudflare Dashboard → My Profile → API Tokens → Create Token → Custom Token 中创建专用 Token，账户范围只选你的 Cloudflare Account。权限至少选择 Account → D1 → Read、D1 → Edit（若界面显示 D1 Write，也一并选择）以及 Account → Workers Scripts → Edit。不要使用 Global API Key。Token 只显示一次。
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare Account ID。

随后向 `feature/smart-notes-v2` 推送后端代码，或在 Actions 中手动运行 “Deploy 尤湖沿智能笔记 cloud backend”。工作流会执行 `cloud-docs/schema.sql` 并部署 Worker。

部署完成后，打开 Worker Settings → Variables and Secrets，设置：

- Secret `ADMIN_PHONE`：已确认的管理员手机号。
- Secret `ADMIN_SETUP_TOKEN`：至少 32 位随机初始化令牌，只用于首次初始化。

然后把 Worker 的完整 `workers.dev` 地址填入 GitHub 仓库变量 `YHY_API_BASE`，重新运行 Pages 部署工作流。若 Pages 工作流在 runner 启动前就失败，请检查仓库 Settings → Pages 的 Source 是否为 GitHub Actions，并检查 Settings → Environments → `github-pages` 是否允许 `feature/smart-notes-v2` 分支部署。

## 初始化管理员

Worker 部署、D1 schema 应用和上述变量配置完成后，只能初始化一次管理员。向 `/api/admin/initialize` 发送 POST 请求，Header 使用 `x-admin-setup-token`，JSON body 只传入已确认的管理员密码。不要把密码或初始化令牌提交到仓库、网页代码或日志。初始化成功后，应从 Worker Secrets 中删除 `ADMIN_SETUP_TOKEN`，避免长期保留一次性初始化凭据。

健康检查：

```text
GET https://<Worker 地址>/api/health
```

应返回 `ok: true`。

## Android 构建

Android 工作流使用 Java 17 和 Gradle 8.9。默认加载 GitHub Pages 地址；如果将来 Pages 地址变化，可通过 GitHub Actions Secret `CLOUD_NOTES_URL` 覆盖。APK 当前为 Debug 构建；正式发布必须使用原有签名文件和安全保存的签名配置，不能生成新密钥替代。

## 安全与数据边界

- 不要将 Cloudflare API Token、管理员密码、初始化令牌或 Android 签名密钥提交到公开仓库。
- 网页抓取只接受公网 HTTP/HTTPS 地址，并限制 HTML 类型与大小；部分站点可能因登录、反爬、地区限制或 JavaScript 渲染而无法完整提取。
- 公开笔记可被任何访客读取；未公开笔记仅管理员可见，或通过持有固定分享链接的访客只读访问。
- 目前尚未实现 R2 附件存储、自动备份、AI 服务和恢复演练，不能把当前版本当作最终正式版。
