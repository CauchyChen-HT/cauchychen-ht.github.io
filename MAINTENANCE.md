# Ke Chen 学术主页

公开站点 https://cauchychen-ht.github.io/ 。主页、研究方向、论文、经历和专利均由静态 HTML 提供。肖像取自作者简历 PDF，论文配图来自各期刊原文，详情页保留图源。

## 从任何设备登录管理台

在浏览器打开 https://cauchychen-ht.github.io/manage.html ，进入自己的 GitHub Codespace，使用 CauchyChen-HT 登录 GitHub 并输入管理员密码。4181 是管理端口，保持 Private。运行环境、管理程序和发布凭据由 GitHub 提供。进入后选择栏目、编辑内容，再按“保存并发布”。手机和电脑共用同一份仓库数据。

密码的加盐校验值存放在此账号的 Codespaces secret HOMEPAGE_ADMIN_VERIFIER 中，仅授权主页仓库。GitHub 在运行时提供 GITHUB_TOKEN，后台核验账号身份和仓库权限。工作区休眠后可从相同入口恢复。若删除工作区，已发布的内容和密码配置仍在 GitHub，工作区内的统计数据库会随之删除。


## 访问统计

云端管理台与统计服务一同启动。公开主页尚未启用统计。独立的 4182 端口仅接收 POST /visit，默认只监听 127.0.0.1。需要记录公网访问时，在持续在线的机器上运行服务，将 HTTPS 域名的 /visit 反向代理到 127.0.0.1:4182/visit，然后在管理台“统计设置”填写完整 HTTPS 地址并发布。暂未设置地址时，公开主页不会发送统计请求。代理应关闭访问日志，以避免额外记录来源地址。

管理台按 UTC 日期和网页汇总最近 30 天浏览量；同一人多次打开会重复计数。不会记录 IP、个人身份、查询参数或 Cookie。浏览器开启 Do Not Track 或 Global Privacy Control 时跳过。云端统计数据库位于工作区的 Git 私有元数据目录，不会提交到 GitHub。可通过 STATS_DIR 更改数据库目录，COLLECTOR_PORT 更改采集端口。要查看所收集的数据，请在保存该数据库的机器上打开管理台。

## 网站源码

data/portfolio.json 保存基本资料、研究方向和论文；data/experience.json 保存履历与奖项；data/patents.json 保存公开专利申请。论文按 Google Scholar 年份归类，卷期年份不同时加注。theme/ 保存样式、脚本和肖像，figures/ 保存本地期刊原图。运行 node build.mjs 可在 public/ 生成全站。GitHub Pages 工作流位于 .github/workflows/pages.yml。已部署静态页也保留在仓库根目录，便于从 main 发布。
