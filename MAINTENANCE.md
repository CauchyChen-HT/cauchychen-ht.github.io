# Ke Chen 学术主页

[公开主页](https://cauchychen-ht.github.io/) · [中文管理入口及图文说明](https://cauchychen-ht.github.io/manage.html)

## 自己更新内容

1. 在「Manage site」打开云端管理台，用指定的 Google 账号登录。
2. 在「首页设置」编辑中英文姓名、身份、单位、学科、所在地、研究简介和个人介绍。右侧为简略预览，手机上向下滑动查看。默认头像是作者 [Google Scholar](https://scholar.google.com/citations?user=SvKGi4IAAAAJ&hl=en) 的魔法猫咪。可从手机或电脑选择不超过 12 MB 的 JPG、PNG、WebP，浏览器会居中裁成正方形并压缩。也可填公开 HTTPS 地址。「恢复魔法猫咪」会撤下自定义头像。保存后头像和资料均公开，更换头像不会清除 Git 历史。
3. 「首页设置」顶部的「自动播放热扩散模型」默认开启。关闭后可由访客手动播放。系统启用「减少动态效果」时默认静止。「播放速度」可选 0.5×、0.75×、1×、1.25×、1.5×、2×，默认 1×，自动和手动播放都受此设置控制。
   - 「自动旋转」默认开启，可在「旋转速度」选择每圈 120、90、60、45 或 30 秒，默认 90 秒。秒数越小，旋转越快。转速与播放速度互不影响。暂停播放或启用系统「减少动态效果」时不自动旋转。
   - 拖动可手动旋转，滚轮缩放，双击恢复视角。拖动期间热扩散照常播放，松开 3 秒后从当前视角继续自动旋转。缩放、键盘转动和恢复视角后也会停留 3 秒。键盘聚焦模型后，可用 W/A/S/D 旋转、加减键缩放、Home 键恢复视角。鼠标悬停可查看相对温度，点击或轻触可固定测点，方向键可移动测点，Esc 可取消固定。
4. 「首页设置」下方可自动展示按年份排序的前三篇第一作者论文，也可手动选择、调序。全部留空可隐藏此栏。「个人资料」可改联系方式与学术链接。
5. 「研究方向」可调整顺序、更改首页插图、简介和研究页配图。首页是否展示可以单独设置，研究页会保留全部方向。论文的分类决定研究页的关联列表。删除方向会将原属该方向的论文移到「待归类」。
6. 「论文」可编辑记录。先发布其他未保存的修改，再点击「同步 Google Scholar 并发布」，或从自己的 Scholar 资料页导出 CSV 后上传或粘贴。同步和导入按钮会直接发布。列表按 Scholar 年份分组，引用和 BibTeX 优先使用卷期年份。
7. 「经历与获奖」「专利」可增删和调整顺序。可跨栏目编辑，最后统一点「保存并发布」。收到提交编号后等待 Pages 完成构建，再打开公开站核对。「放弃修改」会重新读取最新版本，丢弃全部未发布的修改。若提示版本冲突，请先备份草稿，再重新加载最新资料。

## 发布与维护

- 公开内容存放在 `data/portfolio.json`、`data/experience.json`、`data/patents.json`。网页模板在 `build.mjs`，样式、脚本和插图在 `theme/`，期刊原图在 `figures/`。首页的温度场是高斯温度分布的二维扩散演示，三张研究插图是示意图。
- 运行 `node build.mjs` 后由 `node preview.mjs` 预览 `public/`。GitHub Pages 使用 `.github/workflows/pages.yml` 发布该目录，请勿改回从 main 根目录直接发布。仓库根目录的旧 HTML 是历史副本。
- 修改管理程序后运行 `node --test cloud-admin/worker.test.mjs admin/scholar.test.mjs collector/worker.test.mjs`，再从 GitHub Actions 的 Deploy Cloudflare admin 工作流手动部署 main。日常编辑资料无需重部署 Worker。部署会更新会话签名密钥，需重新登录。
- 统计采集 Worker 和原 D1 数据库独立运行。管理台只读查询最近 7 或 30 天的数据，按 UTC 分组。数据范围见[访问说明](https://cauchychen-ht.github.io/privacy.html)。旧 Codespaces SQLite 记录不在 D1 统计中。
