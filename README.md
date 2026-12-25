# 尤湖沿智能笔记

尤湖沿智能笔记是个人使用的网页收藏、内容提取与云端笔记项目。

- Android APP：接收系统分享的网页链接。
- 网页端：管理员收集、编辑和整理笔记；访客可浏览公开笔记。
- 后端与网页托管：Neon Functions。
- 云端持久化：Neon PostgreSQL，启用行级安全策略（RLS）。
- 开发分支：`feature/smart-notes-v2`。

## 当前部署

开发版网页与 API 共用 Neon Function：

`https://br-cold-dust-bogwe8nf-yhyapi.compute.c-11.us-east-2.aws.neon.tech/`

数据库项目：`youhuyan-smart-notes`；数据库：`youhuyan_notes`。

## 项目状态

Neon 数据库、Data API、函数后端和网页静态资源已部署；Android APK 正在通过 GitHub Actions 构建。后端接口与真机端到端验收仍需完成。AI 摘要、附件对象存储、自动备份恢复和正式签名版仍是后续工作。

详细架构、安全和剩余事项见 [cloud-docs/README.md](cloud-docs/README.md)。

## 安全

不要将管理员密码、Neon JWT、数据库连接串或 Android 签名密钥提交到公开仓库。
