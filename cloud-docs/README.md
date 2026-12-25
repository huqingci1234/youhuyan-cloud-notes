# 尤湖沿资源发布中心

独立网站版资源发布系统，采用环球资源站式的深色渐变、光效卡片和响应式布局。无需 Android APK、无需签名密钥。

## 网站入口

- https://br-cold-dust-bogwe8nf-yhyapi.compute.c-11.us-east-2.aws.neon.tech/

## 当前结构

- 前端静态资源：`neon-function/site/`
- API：`neon-function/index.mjs`
- 云端数据库：Neon PostgreSQL，项目 `youhuyan-smart-notes`，数据库 `youhuyan_notes`
- 线上 Function：`yhyapi`
- 管理员：手机号 + 密码；不开放访客注册
- 访客：无需登录，只读浏览和搜索

## 发布内容只有三项

1. 标题
2. 支持端
3. 更新内容

后台支持粘贴原始文字或输入网页链接后自动识别：
- 识别标题并清理常见前缀；
- 根据关键词识别 Android、Android TV、Windows、macOS、iOS、Linux、Web 等平台；
- 优先提取更新日志段落并清理多余行；
- 发布后按更新时间倒序排列。

自动识别目前采用规则匹配与网页正文提取，不冒充大模型 AI；无法确定的平台会标记为“待确认”，管理员发布前可修改。

## 数据映射

为兼容现有 Neon API 和数据库结构，三项内容映射为：
- 标题 -> `notes.title`
- 支持端 -> `notes.tags_json`
- 更新内容 -> `notes.summary`（同时保留正文字段）

资源记录保存在 Neon PostgreSQL，不依赖浏览器本地缓存。访客公开列表只展示标题、支持端、更新内容；不显示其他元数据。

## 验证

GitHub Actions `.github/workflows/validate.yml` 会检查前端脚本语法、Neon Function 语法，并对线上首页、健康接口和公开列表执行冒烟测试。

## 安全注意

- 不要将管理员密码、数据库连接串、JWT 或其他密钥提交到公开仓库。
- 不开放普通用户注册。
- 网页提取只允许公网 HTTP/HTTPS 地址；受登录、反爬、地区限制或纯 JavaScript 渲染保护的网页可能无法完整提取。
- 网站和 API 当前由 Neon Function 同域提供；环球资源站现有页面未修改。
