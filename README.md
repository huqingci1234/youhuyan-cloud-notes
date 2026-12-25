# 尤湖沿智能笔记

尤湖沿智能笔记是个人使用的网页收藏、内容提取与云端笔记项目。

- Android APP：接收系统分享的网页链接。
- 网页端：管理员收集、编辑和整理笔记；访客可浏览公开笔记。
- 后端：Cloudflare Workers + D1，提供 API 与云端持久化。
- 前端：GitHub Pages 免费托管。

当前开发分支：`feature/smart-notes-v2`。

## 项目状态

新一代链接笔记功能正在开发和部署验证中。代码校验和 Android 构建会通过 GitHub Actions 执行；Cloudflare 数据库和 Worker 仍需完成账号密钥与数据库 ID 配置后才能真正上线。当前版本还未完成 AI 摘要、附件存储、备份恢复和正式签名。

部署步骤、所需 GitHub Secrets/Variables、管理员初始化方法和未完成事项见 [cloud-docs/README.md](cloud-docs/README.md)。

## 安全

不要将管理员密码、Cloudflare API Token、初始化令牌或 Android 签名密钥提交到仓库。
