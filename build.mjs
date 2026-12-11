import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const site = JSON.parse(readFileSync("data/portfolio.json", "utf8"));
const {profile, topics} = site;
const firstAuthorTopics = topics.filter(t => t.group !== "collaborative");
const collaborativeTopics = topics.filter(t => t.group === "collaborative");
const articles = [...site.papers].sort((a, b) => Number(b.year) - Number(a.year));
const html = text => String(text ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const publicUrl = p => p.source || "https://doi.org/" + p.doi;
const work = p => "papers/" + p.id + ".html";
const url = (value, protocols = ["https:"]) => {
  const parsed = new URL(value);
  if (!protocols.includes(parsed.protocol)) throw new Error("Unsupported URL: " + value);
  return parsed.href;
};
const ids = new Set();
for (const p of articles) {
  if (!/^[a-z0-9-]+$/.test(p.id) || ids.has(p.id) || (p.topic !== "unassigned" && !topics.some(t => t.id === p.topic))) throw new Error("Invalid publication ID or category: " + p.id);
  ids.add(p.id);
  url(publicUrl(p));
}
const scholar = url(profile.scholar);
const orcid = "https://orcid.org/" + profile.orcid;
const nav = [["Home", "index.html"], ["Research", "research.html"], ["Publications", "publications.html"], ["Experience", "experience.html"]];
const authorNames = p => p.authors.split(",").map(a => a.trim());
const authorLine = p => authorNames(p).map(a => a === profile.name ? "<strong>" + html(a) + "</strong>" : html(a)).join(", ");
const citation = p => [p.journal, p.volume, p.pages, p.issueYear && p.issueYear !== p.year ? p.issueYear + " issue (Google Scholar: " + p.year + ")" : p.year].filter(Boolean).map(html).join(" · ");
const link = (href, label) => '<a href="' + html(href) + '">' + html(label) + '</a>';
const out = "public";
const baseStyleVersion = createHash("sha256").update(readFileSync("theme/site.css")).digest("hex").slice(0,12);
const themeVersion = createHash("sha256").update(readFileSync("theme/academic.css")).digest("hex").slice(0, 12);
mkdirSync(join(out, "papers"), {recursive:true});
for (const name of readdirSync(join(out, "papers"))) {
  if (/^[a-z0-9-]+\.html$/.test(name) && !ids.has(name.slice(0, -5))) unlinkSync(join(out, "papers", name));
}
cpSync("theme", join(out, "assets"), {recursive:true});
if (existsSync("figures")) cpSync("figures", join(out, "figures"), {recursive:true});
writeFileSync(join(out, ".nojekyll"), "");

const analyticsBase = process.env.MATOMO_URL?.trim() || "";
const analyticsId = process.env.MATOMO_SITE_ID?.trim() || "";
if (Boolean(analyticsBase) !== Boolean(analyticsId) || (analyticsId && !/^[1-9]\d*$/.test(analyticsId))) throw new Error("Set MATOMO_URL and a positive MATOMO_SITE_ID together.");
const analyticsUrl = analyticsBase ? url(analyticsBase).replace(/\/?$/, "/") : "";
const collector = site.collectorUrl ? url(site.collectorUrl) : "";
if (!analyticsUrl && existsSync(join(out, "privacy.html"))) unlinkSync(join(out, "privacy.html"));

function page(file, section, title, content, metadata = "") {
  const root = file.startsWith("papers/") ? "../" : "";
  const menu = nav.map(([name, path]) => '<a href="' + root + path + '"' + (section === name ? ' aria-current="page"' : '') + '>' + name + '</a>').join("");
  const analytics = analyticsUrl ? '<script defer src="' + root + 'assets/analytics.js" data-base="' + html(analyticsUrl) + '" data-id="' + html(analyticsId) + '"></script>' : "";
  const footer = [link("mailto:" + profile.email, "Email"), link(scholar, "Google Scholar"), link(orcid, "ORCID")];
  footer.push(link(root + "manage.html", "Manage site"));
  const counter = collector ? '<script defer src="' + root + 'assets/visits.js" data-endpoint="' + html(collector) + '"></script>' : "";
  const markup = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="description" content="' + html(section === "Home" ? profile.intro : title) + '"><title>' + html(title) + ' | ' + html(profile.name) + '</title>' +
    '<link rel="stylesheet" href="' + root + 'assets/site.css?v=' + baseStyleVersion + '"><link rel="stylesheet" href="' + root + 'assets/academic.css?v=' + themeVersion + '"><script defer src="' + root + 'assets/site.js"></script>' + metadata + analytics + counter + '</head><body>' +
    '<a class="skip" href="#main">Skip to content</a><header><div class="wrap bar"><a class="brand" href="' + root + 'index.html">' + html(profile.name) + '</a><nav aria-label="Main navigation">' + menu + '</nav></div></header>' +
    '<main class="wrap" id="main">' + content + '</main><footer><div class="wrap"><span>' + html(profile.name) + ' · ' + html(profile.affiliation) + '</span><nav aria-label="Contact and profiles">' + footer.join("") + '</nav></div></footer></body></html>';
  writeFileSync(join(out, file), markup);
}
function record(p) {
  return '<article class="record">' + thumbnail(p) + '<div><h4>' + link(work(p), p.title) + '</h4><p class="authors">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p></div></article>';
}
function figureSource(f, root = "") {
  if (f.src.startsWith("/assets/") && !existsSync(join("figures",basename(f.src)))) throw new Error("Missing figure: " + f.src);
  return f.src.startsWith("/assets/") ? root + "figures/" + basename(f.src) : url(f.src);
}
function figure(f, p, root) {
  const src = figureSource(f, root);
  const fullSize = f.original ? url(f.original) : src;
  return '<figure><a href="' + html(fullSize) + '"><img src="' + html(src) + '" alt="' + html(f.caption) + '" loading="lazy"></a><figcaption>' +
    html(f.caption) + '<small>' + html(f.credit) + '</small>' + link(publicUrl(p), "Publisher’s article") + '</figcaption></figure>';
}
function thumbnail(p) {
  const f = p.figures[0];
  if (!f) return "";
  const src = figureSource(f);
  return '<a class="thumb" href="' + work(p) + '" aria-label="' + html(p.title) + '"><img loading="lazy" src="' + html(src) + '" alt="' + html(f.caption) + '"></a>';
}
const homeCssVersion = createHash("sha256").update(readFileSync("theme/home.css")).digest("hex").slice(0, 12);
page("index.html", "Home", "Academic homepage",
  '<section class="estuary-hero" aria-labelledby="home-name"><div class="shore-width">'+
  '<p class="discipline">Heat transfer <span>&amp;</span> fluid mechanics</p>'+
  '<h1 id="home-name">'+html(profile.name)+' <span lang="zh-Hans">陈科</span></h1>'+
  '<div class="identity-line"><img src="assets/portrait.png" alt="Portrait of '+html(profile.name)+'" width="271" height="355"><div><p>'+html(profile.role)+'</p><span>'+html(profile.affiliation)+' · '+html(profile.location)+'</span></div></div>'+
  '<p class="intro-text">'+html(profile.intro)+'</p><nav class="profile-links" aria-label="Academic profiles">'+[link("mailto:"+profile.email,"Email"),link(scholar,"Google Scholar"),link(orcid,"ORCID")].join("")+'</nav></div></section>'+
  '<section class="research-reach"><div class="shore-width"><h2>Research interests</h2><div class="research-stream">'+firstAuthorTopics.map(t=>'<a href="research.html#'+html(t.id)+'"><h3>'+html(t.name)+'</h3><p>'+html(t.description)+'</p></a>').join("")+'</div></div></section>'+
  '<section class="background-reach"><div class="shore-width"><h2>Academic background</h2><div><p>'+html(profile.background)+'</p>'+link("experience.html#education","Education and experience →")+'</div></div></section>',
  '<link rel="stylesheet" href="assets/home.css?v='+homeCssVersion+'">');

function researchFigure(f) {
  const src = html(figureSource(f));
  return '<figure><a href="'+src+'"><img src="'+src+'" loading="lazy" alt="'+html(f.caption)+'"></a>'+
    (f.caption ? '<figcaption>'+html(f.caption)+'</figcaption>' : '')+'</figure>';
}
const researchGroups = [
  {id: "first-author", title: "First-author research", directions: firstAuthorTopics},
  {id: "collaborative", title: "Collaborative research", directions: collaborativeTopics}
].filter(group => group.directions.length);

function researchDirection(t) {
  return '<article class="research research-direction" id="'+html(t.id)+'">'+
    '<div class="direction-intro"><div><p class="direction-field">'+html(t.name)+'</p>'+
    '<h3>'+html(t.focus || t.name)+'</h3></div><p>'+html(t.overview || t.description)+'</p></div>'+
    '<div class="direction-gallery">'+(t.figures || []).map(researchFigure).join("")+'</div></article>';
}

function researchGroup(group) {
  return '<section class="research-group" id="'+group.id+'"><div class="research-group-head">'+
    '<h2>'+html(group.title)+'</h2><nav aria-label="'+html(group.title)+' directions">'+
    group.directions.map(t => link("#"+t.id,t.name)).join("")+'</nav></div>'+
    group.directions.map(researchDirection).join("")+'</section>';
}

const researchCssVersion = createHash("sha256").update(readFileSync("theme/research-overview.css")).digest("hex").slice(0,12);
page("research.html", "Research", "Research", '<div class="interior research-overview"><h1>Research</h1>'+
  '<nav class="contents" aria-label="Research sections">'+researchGroups.map(g => link("#"+g.id,g.title)).join("")+'</nav>'+
  researchGroups.map(researchGroup).join("")+'</div>', '<link rel="stylesheet" href="assets/research-overview.css?v='+researchCssVersion+'">');

const years = [...new Set(articles.map(p => p.year))];
const experience = JSON.parse(readFileSync("data/experience.json", "utf8"));
const patents = JSON.parse(readFileSync("data/patents.json", "utf8"));
const sectionId = heading => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const categoryScript = '<script defer src="assets/publication-categories.js"></script>';
function cvItem(item) {
  return '<article class="cv-entry"><div>' + (item.period ? '<p class="cv-date">'+html(item.period)+'</p>' : '') +
    '<h3>'+html(item.title)+'</h3>'+(item.detail?'<p>'+html(item.detail)+'</p>':'')+'</div></article>';
}
function patentItem(p) {
  return '<article class="patent-entry"><p class="cv-date">'+html(p.publication)+' · '+html(p.status)+'</p><h3>'+link(url(p.url),p.title)+'</h3><p lang="zh">'+html(p.chinese)+'</p><p class="authors">'+
    authorLine({authors:p.inventors},profile.name)+'</p><dl class="patent-meta"><div><dt>Applicant</dt><dd>'+html(p.applicant)+'</dd></div><div><dt>Application</dt><dd>'+html(p.application)+'</dd></div><div><dt>Filed</dt><dd>'+
    html(p.filed)+'</dd></div><div><dt>Published</dt><dd>'+html(p.published)+'</dd></div></dl></article>';
}
page("experience.html","Experience","Experience",
  '<section class="page-mast"><h1>Experience</h1></section><div class="cv-layout"><nav class="cv-nav" aria-label="Experience sections">'+
  experience.map(s=>link("#"+sectionId(s.heading),s.heading)).join("")+'</nav><div>'+experience.map(s=>'<section class="cv-section" id="'+sectionId(s.heading)+'"><h2>'+html(s.heading)+'</h2><div class="'+(s.heading==="Awards"?"award-grid":"cv-list")+'">'+
    s.items.map(cvItem).join("")+'</div></section>').join("")+'</div></div>', categoryScript);
page("publications.html", "Publications", "Publications", '<div class="interior"><h1>Publications</h1>'+
  '<nav class="publication-categories" aria-label="Publication types">'+link("#articles","Articles ("+articles.length+")")+link("#patents","Patents ("+patents.length+")")+'</nav>'+
  '<section id="articles" class="publication-type" aria-labelledby="article-heading"><h2 id="article-heading">Articles</h2>'+
  '<nav class="contents" aria-label="Article years">' + years.map(y => link("#y" + y,y)).join("") +
  '</nav><div class="filter" hidden><label for="query">Find an article</label><input type="search" id="query" placeholder="Title, author, journal or year"><p role="status" id="matches"></p></div>' +
  years.map(y => '<section class="year-group" id="y' + html(y) + '"><h3>' + html(y) + '</h3><div>' + articles.filter(p => p.year === y).map(record).join("") + '</div></section>').join("") +
  '</section><section id="patents" class="publication-type" aria-labelledby="patent-heading"><h2 id="patent-heading">Patents</h2>'+
  patents.map(patentItem).join("")+'</section></div>', '<link rel="stylesheet" href="assets/publication-categories.css">'+categoryScript);

for (const p of articles) {
  const t = topics.find(t => t.id === p.topic);
  const metas = [["citation_title",p.title], ...authorNames(p).map(a => ["citation_author",a]), ["citation_journal_title",p.journal], ["citation_publication_date",p.year], ["citation_volume", p.volume], ["citation_doi",p.doi]];
  page(work(p),"Publications",p.title,'<article class="detail"><p class="crumb">' + link("../publications.html","Publications") + (t ? ' / ' + link("../research.html#" + t.id,t.name) : '') + '</p><h1>' + html(p.title) + '</h1><p class="byline">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p><p>' + link(publicUrl(p),p.doi ? "DOI · " + p.doi : new URL(publicUrl(p)).hostname === "scholar.google.com" ? "Google Scholar record" : "Read the published article") + '</p>' +
    p.figures.map(f => figure(f,p,"../")).join("") + '</article>', metas.filter(([,v])=>v).map(([k,v])=>'<meta name="' + k + '" content="' + html(v) + '">').join(""));
}
if (analyticsUrl) page("privacy.html","","Visit statistics",'<div class="detail"><h1>Visit statistics</h1><p>This site uses Matomo to count page views. The tracker runs without analytics cookies. Your browser sends page and connection information to ' + html(new URL(analyticsUrl).host) + '.</p><p>' + link("mailto:" + profile.email,profile.email) + '</p></div>');
console.log("Built homepage, research, publications and " + articles.length + " article pages.");
if (collector) page("privacy.html", "", "Visit statistics", '<div class="detail"><h1>Visit statistics</h1><p>This site records page views for up to 30 days. The page path is sent to ' + html(new URL(collector).host) + '. ' + (new URL(collector).hostname.endsWith(".workers.dev") ? 'The collector stores the network IP address and the approximate country and region supplied by Cloudflare when available.' : 'The private dashboard uses the network IP address, when available, to estimate the country and province or state with an offline DB-IP database.') + ' The counter sets no cookies and honors Do Not Track and Global Privacy Control.</p>' + (analyticsUrl ? '<p>Matomo is also enabled on this site.</p>' : '') + '</div>');

// Commit the activation marker separately after completing the production acceptance checks.
let cloudAdmin="";
if(existsSync("data/admin-service.json")){
  const configured=JSON.parse(readFileSync("data/admin-service.json","utf8")).url;
  cloudAdmin=url(configured);
  if(cloudAdmin!=="https://ke-chen-admin-3d9141e8e106.chencauchy0.workers.dev/")throw new Error("Unexpected cloud administration service");
}
// Keep the legacy workspace available until cloud activation succeeds.
const space = site.adminWorkspace || "";
if (space && !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(space)) throw new Error("Invalid workspace name");
const createEditor = "https://codespaces.new/CauchyChen-HT/cauchychen-ht.github.io";
const editorBase = space ? "https://"+space+"-4181.app.github.dev/" : "";
const wakeEditor = space ? "https://github.com/codespaces/"+space : createEditor;
const adminHealth = editorBase + "api/ready";
const adminEntryVersion = createHash("sha256").update(readFileSync("theme/admin-entry.js")).digest("hex").slice(0,12);
const ownerGuide = '<section id="guide" class="owner-guide" lang="zh-CN"><h2>管理台使用指南</h2>'+
  '<nav aria-label="指南目录">'+link("#first-login","首次登录")+link("#edit","编辑主页")+link("#stats","查看访问数据")+link("#papers-guide","同步论文")+'</nav>'+
  (cloudAdmin ? '<section id="first-login"><h3>登录云端管理台</h3><p>点击本页顶部的「进入云端管理台」，通过 Cloudflare Access 验证指定管理员邮箱。验证成功后可直接编辑主页、同步论文和查看原有 D1 访问数据。</p><p>管理台无需唤醒 Codespaces；退出时请点击管理台右上角的“退出”。</p></section>' : space ? '<section id="first-login"><h3>登录私有管理台</h3><p>点击本页顶部的「进入私有管理台」，输入管理员密码。进入工作台后，可直接选择「编辑个人主页」或「查看访问数据」。</p><p>换设备时，请先在同一浏览器登录 GitHub 账号 CauchyChen-HT。</p></section>'+
    '<section id="port-401"><h3>恢复 404 或休眠连接</h3><p>平时直接进入管理台。401/403 或 GitHub 登录提示不代表休眠，请确认已登录工作区所有者账号。404/502/503 表示私有端口未能正常打开，可能是工作区休眠、端口转发异常或认证失效。点击顶部恢复入口打开原工作区，若显示 Restart codespace，请点击一次。连接完成后在 Ports（端口）面板打开 4181；如果列表没有 4181，可使用 Forward a Port 添加 4181，保持 Private 可见性。如果服务未启动，在工作区终端运行 <code>bash .devcontainer/start-admin.sh</code>，再从端口面板打开管理台。无需新建工作区。</p></section>' :
    '<section id="first-login"><h3>首次配置</h3><p>使用仓库所有者账号创建工作区，待服务启动后从「端口」打开 4181。登录时勾选「设为我的常用管理台」，即可绑定此入口。</p></section>')+
  '<section id="edit"><h3>修改个人介绍并发布</h3><ol>'+
  '<li>登录后在「工作台」点 <strong>编辑个人主页</strong>，进入「个人资料」。</li>'+
  '<li>修改「研究简介」可更新首页姓名下方的研究描述。修改「个人介绍」可更新首页底部的 Academic background。单位、邮箱和个人链接也在本页。</li>'+
  '<li>点右上角 <strong>保存并发布</strong>。看到「已提交」后，等待 GitHub Pages 部署，再点顶部「查看公开主页」并刷新核对。文案提交前请保持管理页打开。</li></ol>'+
  '<p>改获奖请点「更新经历与获奖」→ 展开奖项栏目和具体条目。改专利请点「管理专利」，发布后可在 '+link("publications.html#patents","Publications → Patents")+' 查看。修改后都使用同一个「保存并发布」按钮。</p></section>'+
  (cloudAdmin ? '<section id="stats"><h3>查看现有访问统计</h3><p>打开「查看访问数据」并选择最近 7 天或 30 天。每日浏览量按 UTC 日期汇总，热门页面按浏览次数排序。采集服务独立运行，管理台从现有 D1 读取数据。</p><p>原 Codespaces 的本地 SQLite 历史不在此统计内。</p></section>' : '<section id="stats"><h3>启用统计并看懂图表</h3><ol>'+
  '<li>在「工作台」点 <strong>查看访问数据</strong>。已有数据时，用「时间范围」切换最近 7 天或 30 天。「每日浏览量」按 UTC 日期汇总，「热门页面」按页面浏览次数排序。</li>'+
  '<li>在管理台打开 <strong>统计设置 → 连接 Cloudflare 并启用后台采集</strong>。按提示填写账户信息，点 <strong>连接、验证并发布</strong>。</li>'+
  '<li>显示读写验证通过后，等 GitHub Pages 发布完成。此后可关闭管理台，访客打开主页时会直接向 Cloudflare 发送记录。</li>'+
  '<li>配置部署后，在普通浏览窗口打开个人主页，再点开一篇论文。回到工作台重新点「查看访问数据」即可刷新。如果浏览器启用了 Do Not Track 或全局隐私控制，该次访问会被跳过。</li></ol>'+
  '<p>这里统计页面浏览次数，同一人打开两页可以计两次。启用前的访问无法补录。'+(collector && new URL(collector).hostname.endsWith(".workers.dev")?'Cloudflare 在管理台休眠时仍可接收访问，保留最近 30 天的记录。':'当前采集依赖工作区运行。管理台「统计设置」可以连接 Cloudflare，启用休眠期间的后台采集。')+'</p></section>')+
  '<section id="papers-guide"><h3>从 Google Scholar 更新论文</h3><ol>'+
  '<li>在「工作台」点 <strong>同步与管理论文</strong>，再点 <strong>同步 Google Scholar 并发布</strong>。页面会显示匹配、新增、更新篇数。</li>'+
  '<li>如遇 Google 人工验证，点击「打开我的 Google Scholar 主页」，选择要导出的论文并导出 CSV。回到管理台展开「Google 要求验证？从 Scholar CSV 导入」，选择文件并点「导入 CSV 并发布」。</li>'+
  '<li>如需手动修改单篇论文，在搜索框输入标题或作者，展开对应条目编辑，再点「保存并发布」。</li></ol></section></section>';
page("manage.html", "", "主页管理",
  '<section class="owner-gate" lang="zh-CN"><img src="assets/portrait.png" width="74" height="96" alt=""><p class="gate-name">'+html(profile.name)+' · '+html(profile.affiliation)+'</p>'+
  '<h1>个人主页管理台</h1><p>登录后可以编辑个人资料、同步 Google Scholar 论文和查看访问趋势。</p>'+
  (cloudAdmin ? '<a class="gate-primary" href="'+cloudAdmin+'">进入云端管理台 →</a><p class="gate-hint">使用 Cloudflare Access 验证管理员邮箱，无需唤醒工作区。退出请使用管理台右上角的“退出”。</p>' : space ? '<a id="admin-entry" class="gate-primary" href="'+editorBase+'" target="_blank" rel="noopener" data-health="'+adminHealth+'">进入私有管理台 →</a><p id="admin-status" class="gate-hint" role="status">正在检查管理服务。若直接登录出现 404，请返回本页恢复连接。</p><a id="admin-wake" href="'+wakeEditor+'" target="_blank" rel="noopener">遇到 404 或工作区休眠？恢复连接 ↗</a>'
    : '<a class="gate-primary" href="'+createEditor+'">启用新版管理台 →</a><p class="gate-hint">首次使用请以 CauchyChen-HT 登录 GitHub，点击 Create codespace。管理台会自动启动，登录时勾选「设为我的常用管理台」，系统会自动连接。之后在任何设备打开本页均可直接登录。</p><details><summary>已在使用之前的管理台？</summary><p><a href="https://cuddly-meme-4jrgrqqqxq7g27695-4181.app.github.dev/">打开原管理台</a> · <a href="https://cuddly-meme-4jrgrqqqxq7g27695.github.dev/">唤醒原工作区</a></p><p>已有访问记录保存在原工作区。</p></details>')+
  '<a class="guide-shortcut" href="#guide">查看图表和编辑操作说明 ↓</a></section>'+ownerGuide, '<link rel="stylesheet" href="assets/owner.css?v=guide2">'+(!cloudAdmin&&space ? '<script defer src="assets/admin-entry.js?v='+adminEntryVersion+'"></script>' : ''));
