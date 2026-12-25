# 尤湖沿智能笔记

个人使用的网页收藏与智能笔记系统。网页前端使用 GitHub Pages 免费地址，云端数据库使用 Neon PostgreSQL。Android APP 通过 WebView 打开同一套页面，并接收 Android 系统分享的网页链接。

## 当前开发状态

- Neon 项目 `youhuyan-smart-notes` 已创建，PostgreSQL 17，区域为美国东部（俄亥俄）。
- 数据库 `youhuyan_notes` 已建立管理员、会话、笔记、旧文档数据表及索引。
- 管理员手机号 + 密码登录规则保留；不开放普通用户注册。
- 前端代码保留网页收集、标题/描述/正文提取、编辑、标签、公开只读、搜索和固定分享链接界面。
- Android 端保留 WebView 和系统分享入口。

## 尚未完成（不得视为已上线）

- Neon Functions API 已部署，前端配置已指向该 API；仍需通过实际 HTTP 请求完成健康、登录和笔记读写验收。
- 管理员账号已在 Neon 数据库初始化，密码以 PBKDF2 加盐哈希保存。
- GitHub Pages 最新版本尚需确认部署成功。
- AI 摘要尚未接入；当前摘要栏是人工编辑字段。
- 图片目前只保存网页的远程预览地址；尚未完成对象存储附件、自动备份和恢复测试。
- 尚未完成真机端到端测试、正式签名 APK 和数据恢复测试。

数据库创建成功不代表应用已经能正常云端保存。后端接口健康检查、管理员登录、笔记新增/修改/删除、访客读取和固定分享链接全部通过后，才可宣布开发版可用。

## GitHub Pages

预计网页地址：

`https://huqingci1234.github.io/youhuyan-cloud-notes/`

Pages 工作流从 `feature/smart-notes-v2` 分支的 `cloud-docs/` 目录发布前端。部署前端不需要 Cloudflare API Token。

## Neon 后端

Neon 项目：`youhuyan-smart-notes`

数据库：`youhuyan_notes`

分支：`main`

Neon Functions API 已部署，公开入口为：

`https://br-cold-dust-bogwe8nf-yhyapi.compute.c-11.us-east-2.aws.neon.tech`

数据库使用 Neon Data API；签名令牌仅保存在函数 Secret 中，前端只保存公开 API 地址。数据库启用了 RLS，`authenticated` 角色只能访问管理员自己的记录；访客读取公开笔记由后端接口过滤。Neon 项目 ID、数据库连接串、JWT 和任何密码不得写入公开仓库。

## 管理员初始化

管理员手机号和登录方式已由项目需求确认。管理员账号已创建，密码以 PBKDF2-SHA256 加盐哈希存储；不开放注册或短信验证码登录。

## Android 构建

Android 工作流使用 Java 17 和 Gradle 8.9。默认加载 GitHub Pages 地址。APK 当前构建流程仍需完成最终验证；Debug APK 不等于正式发布版。正式发布必须使用原有签名文件和安全保存的签名配置，不能生成新密钥替代。

## 安全与数据边界

- 不要将 Neon 数据库连接串、管理员密码、初始化令牌或 Android 签名密钥提交到公开仓库。
- 网页抓取只接受公网 HTTP/HTTPS 地址，并限制跳转与内容大小；部分站点可能因登录、反爬、地区限制或 JavaScript 渲染而无法完整提取。
- 公开笔记可被任何访客读取；未公开笔记仅管理员可见，固定分享链接仅供持有链接的人只读查看。
- 用户要求的数据必须保存在云端；不能以本地缓存或 WebView 本地数据冒充云端持久化。
