# Ke Chen 学术主页

公开站点 https://cauchychen-ht.github.io/ 。主页、研究方向、论文、经历和专利均由静态 HTML 提供。肖像取自作者简历 PDF，论文配图来自各期刊原文，详情页保留图源。

## 在自己的电脑上管理

1. 下载 main 分支的 ZIP 并解压，安装 Node.js 24 LTS 或更新版本。Windows 双击 Start-Admin.cmd。其他系统在项目根目录运行 node admin/server.mjs。
2. 打开 http://127.0.0.1:4181/ 。在 GitHub 创建仅限本仓库的细粒度个人访问令牌，Contents 权限设为 Read and write。令牌只填在这个本机网页。服务检查 GitHub 账号 ID 和仓库写权限，只有 CauchyChen-HT 的账号可以进入。
3. 在侧栏选择个人资料、研究方向、论文、经历与获奖或专利。每条记录可展开编辑、增加或移除。论文图片可以填写出版商的 HTTPS 原图链接。点击“保存并发布”，管理台会生成静态页面并提交到 main；访问公开网站可查看部署结果。如果仓库已更新，请先复制未保存的改动，再重新加载。
4. 点击“退出”清除当前会话，或关闭运行服务的终端。令牌仅保存在管理进程内存中，会话最长四小时。可用 ADMIN_PORT 更换管理端口。请将管理端口保留在本机。

## 访问统计

管理台与统计服务一同启动。独立的 4182 端口仅接收 POST /visit，默认只监听 127.0.0.1。需要记录公网访问时，在持续在线的机器上运行服务，将 HTTPS 域名的 /visit 反向代理到 127.0.0.1:4182/visit，然后在管理台“统计设置”填写完整 HTTPS 地址并发布。暂未设置地址时，公开主页不会发送统计请求。代理应关闭访问日志，以避免额外记录来源地址。

管理台按 UTC 日期和网页汇总最近 30 天浏览量；同一人多次打开会重复计数。不会记录 IP、个人身份、查询参数或 Cookie。浏览器开启 Do Not Track 或 Global Privacy Control 时跳过。统计数据库位于运行服务的用户目录 .ke-chen-homepage/views.sqlite，不会提交到 GitHub。可通过 STATS_DIR 更改数据库目录，COLLECTOR_PORT 更改采集端口。要查看所收集的数据，请在保存该数据库的机器上打开管理台。

## 网站源码

data/portfolio.json 保存基本资料、研究方向和论文；data/experience.json 保存履历与奖项；data/patents.json 保存公开专利申请。论文按 Google Scholar 年份归类，卷期年份不同时加注。theme/ 保存样式、脚本和肖像，figures/ 保存本地期刊原图。运行 node build.mjs 可在 public/ 生成全站。GitHub Pages 工作流位于 .github/workflows/pages.yml。已部署静态页也保留在仓库根目录，便于从 main 发布。
