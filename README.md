# 尤湖沿云笔记

个人写作空间，当前仓库用于网站与编辑器基础框架。

## 当前阶段
- 响应式手机/电脑网页工作台
- 本机草稿自动保存
- 基础离线应用外壳
- GitHub Actions 自动部署 GitHub Pages

## 重要说明
目前编辑器仅将草稿保存在当前设备浏览器的本地存储中。跨设备云同步、公开文章固定链接、账号授权与 Android APK 尚未接入。正式接入前必须采用安全授权方式，不能把 GitHub Personal Access Token 写进公开前端代码。

## 部署
仓库推送到 main 后，GitHub Actions 会自动部署 Pages。首次使用需在仓库 Settings → Pages 中将 Build and deployment 来源设为 GitHub Actions。