# Ke Chen · Academic homepage

公开主页：https://cauchychen-ht.github.io/  
仓库：https://github.com/CauchyChen-HT/cauchychen-ht.github.io

仓库根目录的 HTML 为可直接托管的站点。原站的 Markdown、样式及许可证保留在仓库内。个人头像沿用作者原主页照片。新增的 3 张配图保存在 `figures/`，图注注明结构示意或重绘数据的来源。

直接用浏览器打开 `public/index.html` 即可预览。正文和导航支持离线浏览。带出版社署名的论文插图由出版社提供，需要联网。

## 发布到 GitHub Pages

在自己的 GitHub 账号下创建名为 `用户名.github.io` 的公开仓库。将本目录的内容放在仓库根目录，包含 `.github/workflows/pages.yml`。在 Settings → Pages → Build and deployment 中选择 GitHub Actions。在 Actions 中运行 Publish academic homepage，或向 main 推送一次更新。部署完成后，Pages 设置中会显示实际网址。普通项目仓库也可使用，页面链接支持项目子路径。

## 内容管理

登录 GitHub 后编辑 `data/portfolio.json` 即可更新个人信息、研究方向和论文。网站页脚的 Edit website 链接会在 GitHub 构建时指向该仓库的编辑页。提交修改后会自动发布。论文中的 `id` 用于永久链接，应保持稳定。用 `topic` 关联研究分类，`source` 或 `doi` 关联出版社文章。在 `figures` 数组填写图片地址、图注和来源。如使用你自己的图，可将文件放入项目根目录的 `figures/`，并在 JSON 的 `src` 中填写 `/assets/文件名`。没有原图的论文仍显示已核实的书目信息。

本地构建使用 Node.js 20 或以上版本，无需安装任何 npm 依赖。在项目根目录运行 `node build.mjs` 即可重新生成 `public/`。也可以把该目录的内容部署到学校提供的静态服务器。

## 访问统计

接入自己的 Matomo 实例后，可在其管理员后台查看页面浏览量与访客记录。进入仓库 Settings → Secrets and variables → Actions → Variables，新增 `MATOMO_URL`（HTTPS 服务根地址）与 `MATOMO_SITE_ID`（正整数站点 ID），然后重新运行发布工作流。两个值都留空时，页面不会加载统计脚本。在 Matomo 后台配置 IP 匿名化和保留时长，关闭公开查看权限。网站按无 Cookie 模式统计并尊重浏览器的 Do Not Track。请勿将管理员密码或 API 令牌写入仓库。
