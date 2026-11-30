# 尤湖沿云文档（网页版）

这是独立的网页版在线文档应用，和仓库根目录原有的“云笔记”页面分开，入口为 `/cloud-docs/`。

## 已实现的网页功能
- 邮箱注册、登录、退出
- 登录用户创建文档、编辑标题和正文
- 自动保存到 Supabase 云数据库
- 固定分享链接，分享后同一链接始终显示最新内容
- 分享页面只读；匿名访客不能写入
- 手机与电脑自适应布局

## 首次启用云端服务（必须完成）
本项目是静态网页，账号与云端数据由 Supabase 提供。GitHub Pages 本身不能提供账号系统或数据库。

1. 在 https://supabase.com 创建一个项目。
2. 打开项目的 SQL Editor，执行本目录 `supabase/schema.sql` 全部 SQL。
3. 打开 Project Settings -> API，复制 Project URL 和 anon/public key。
4. 将 `config.js` 中的 `YOUR_SUPABASE_PROJECT_URL` 和 `YOUR_SUPABASE_ANON_PUBLIC_KEY` 替换成真实值。
5. 在 Supabase Authentication -> URL Configuration 中，将 Site URL 设置为 GitHub Pages 网站地址，并将该地址加入 Redirect URLs。
6. 在 Authentication -> Providers -> Email 中按需要设置邮箱验证。

## 发布
将仓库部署到 GitHub Pages 后访问 `https://<账号>.github.io/youhuyan-cloud-notes/cloud-docs/`。

## 安全说明
- 前端只使用 Supabase anon/public key；绝不能将 service_role key 放入网页。
- 数据库启用了 RLS：所有者可管理自己的文档，访客只能读取已开启分享的文档。
- 分享链接使用随机 UUID。链接是访问凭据，请勿公开转发不希望被他人看到的内容。
- 目前编辑器为纯文本编辑，自动保存约 0.7 秒防抖；分享页面约每 8 秒刷新一次内容。
- 生产使用前建议在 Supabase 配置邮件验证、密码策略和备份。
