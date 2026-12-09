import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const site = JSON.parse(readFileSync("data/portfolio.json", "utf8"));
const {profile, topics} = site;
const articles = [...site.papers].sort((a, b) => Number(b.year) - Number(a.year));
const byTopic = id => articles.filter(p => p.topic === id);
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
const github = url(profile.github);
const orcid = "https://orcid.org/" + profile.orcid;
const nav = [["Home", "index.html"], ["Research", "research.html"], ["Publications", "publications.html"], ["Experience", "experience.html"]];
const authorNames = p => p.authors.split(",").map(a => a.trim());
const authorLine = p => authorNames(p).map(a => a === profile.name ? "<strong>" + html(a) + "</strong>" : html(a)).join(", ");
const citation = p => [p.journal, p.volume, p.pages, p.issueYear && p.issueYear !== p.year ? p.issueYear + " issue (Google Scholar: " + p.year + ")" : p.year].filter(Boolean).map(html).join(" · ");
const link = (href, label) => '<a href="' + html(href) + '">' + html(label) + '</a>';
const out = "public";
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
  const footer = [link("mailto:" + profile.email, "Email"), link(scholar, "Google Scholar"), link(orcid, "ORCID"), link(github, "GitHub")];
  footer.push(link(root + "manage.html", "Manage site"));
  if (analyticsUrl || collector) footer.push(link(root + "privacy.html", "Visit statistics"));
  const counter = collector ? '<script defer src="' + root + 'assets/visits.js" data-endpoint="' + html(collector) + '"></script>' : "";
  const markup = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="description" content="' + html(section === "Home" ? profile.intro : title) + '"><title>' + html(title) + ' | ' + html(profile.name) + '</title>' +
    '<link rel="stylesheet" href="' + root + 'assets/site.css"><link rel="stylesheet" href="' + root + 'assets/academic.css?v=' + themeVersion + '"><script defer src="' + root + 'assets/site.js"></script>' + metadata + analytics + counter + '</head><body>' +
    '<a class="skip" href="#main">Skip to content</a><header><div class="wrap bar"><a class="brand" href="' + root + 'index.html">' + html(profile.name) + '</a><nav aria-label="Main navigation">' + menu + '</nav></div></header>' +
    '<main class="wrap" id="main">' + content + '</main><footer><div class="wrap"><span>' + html(profile.name) + ' · ' + html(profile.affiliation) + '</span><nav aria-label="Contact and profiles">' + footer.join("") + '</nav></div></footer></body></html>';
  writeFileSync(join(out, file), markup);
}
function record(p) {
  return '<article class="record">' + thumbnail(p) + '<div><h3>' + link(work(p), p.title) + '</h3><p class="authors">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p></div></article>';
}
function figure(f, p, root) {
  const src = f.src.startsWith("/assets/") ? root + "figures/" + basename(f.src) : url(f.src);
  if (f.src.startsWith("/assets/") && !existsSync(join("figures",basename(f.src)))) throw new Error("Missing figure: " + f.src);
  const fullSize = f.original ? url(f.original) : src;
  return '<figure><a href="' + html(fullSize) + '"><img src="' + html(src) + '" alt="' + html(f.caption) + '" loading="lazy"></a><figcaption>' +
    html(f.caption) + '<small>' + html(f.credit) + '</small>' + link(publicUrl(p), "Publisher’s article") + '</figcaption></figure>';
}
const selected = articles.filter(p => authorNames(p)[0] === profile.name).slice(0, 3);
function thumbnail(p) {
  const f = p.figures[0];
  if (!f) return "";
  const src = f.src.startsWith("/assets/") ? "figures/" + basename(f.src) : url(f.src);
  return '<a class="thumb" href="' + work(p) + '" aria-label="' + html(p.title) + '"><img loading="lazy" src="' + html(src) + '" alt="' + html(f.caption) + '"></a>';
}
const homeFigures = ["composite-wick", "pub-1", "pub-10"].map(id => articles.find(p => p.id === id)).filter(Boolean);
const featured = [...new Set([...homeFigures, ...selected])].slice(0, 3);
const fieldLines = '<div class="field-lines" aria-hidden="true">' + '<i></i>'.repeat(9) + '</div>';
page("index.html", "Home", "Academic homepage",
  '<section class="lab-hero">'+fieldLines+'<div class="lab-copy"><p class="lab-discipline">Heat transfer <span>/</span> Fluid mechanics</p>'+
  '<h1>'+html(profile.name)+' <small lang="zh">陈科</small></h1><p class="lab-role">'+html(profile.role)+' · '+html(profile.affiliation)+'</p>'+
  '<p class="lab-intro">'+html(profile.intro)+'</p><nav aria-label="Academic profiles">'+[link("mailto:"+profile.email,"Email"),link(scholar,"Google Scholar"),link(orcid,"ORCID"),link(github,"GitHub")].join("")+'</nav></div>'+
  '<figure class="lab-portrait"><img src="assets/portrait.png" width="271" height="355" alt="Portrait of '+html(profile.name)+'"><figcaption>'+html(profile.affiliation)+' · '+html(profile.location)+'</figcaption></figure></section>'+
  '<section class="lab-topics" aria-label="Research interests">'+topics.map(t=>'<a href="research.html#'+html(t.id)+'"><h2>'+html(t.name)+'</h2><p>'+html(t.description)+'</p></a>').join("")+'</section>'+
  '<section class="lab-works"><div class="lab-heading"><h2>Selected publications</h2>'+link("publications.html","All "+articles.length+" publications →")+'</div><div class="lab-papers">'+
  featured.map(p=>'<article>'+thumbnail(p)+'<div><p class="lab-journal">'+html(p.journal)+' <span>· '+html(p.year)+'</span></p><h3>'+link(work(p),p.title)+'</h3><p class="authors">'+authorLine(p)+'</p></div></article>').join("")+
  '</div></section><section class="lab-about"><h2>Academic background</h2><div><p>'+html(profile.background)+'</p>'+link("experience.html#education","Education and experience →")+'</div></section>',
  '<link rel="stylesheet" href="assets/home.css?v='+createHash("sha256").update(readFileSync("theme/home.css")).digest("hex").slice(0,10)+'">');

page("research.html", "Research", "Research", '<div class="interior"><h1>Research</h1><nav class="contents" aria-label="Research topics">' + topics.map(t => link("#" + t.id,t.name)).join("") + '</nav>' +
  topics.map(t => {
    const papers = byTopic(t.id);
    const featured = papers.find(p => p.figures.length);
    return '<section class="research" id="' + html(t.id) + '"><h2>' + html(t.name) + '</h2><p>' + html(t.description) + '</p><div class="topic-grid"><div><h3>Publications</h3><ul class="related">' +
      papers.map(p => '<li>' + link(work(p), p.title) + '<span>' + html(p.year) + '</span></li>').join("") + '</ul></div>' +
      (featured ? figure(featured.figures[0], featured, "") : "") + '</div></section>';
  }).join("") + '</div>');

const years = [...new Set(articles.map(p => p.year))];
const experience = JSON.parse(readFileSync("data/experience.json", "utf8"));
const patents = JSON.parse(readFileSync("data/patents.json", "utf8"));
const sectionId = heading => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const cvSections = [...experience.slice(0, 2), {heading:"Patents", items:patents}, ...experience.slice(2)];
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
  '<section class="page-mast"><h1>Experience</h1><p>Education, academic appointments and research at KAIST and Jiangsu University.</p></section><div class="cv-layout"><nav class="cv-nav" aria-label="Experience sections">'+
  cvSections.map(s=>link("#"+sectionId(s.heading),s.heading)).join("")+'</nav><div>'+cvSections.map(s=>'<section class="cv-section" id="'+sectionId(s.heading)+'"><h2>'+html(s.heading)+'</h2><div class="'+(s.heading==="Awards"?"award-grid":"cv-list")+'">'+
    s.items.map(s.heading==="Patents"?patentItem:cvItem).join("")+'</div></section>').join("")+'</div></div>');
page("publications.html", "Publications", "Publications", '<div class="interior"><h1>Publications</h1><nav class="contents" aria-label="Publication years">' + years.map(y => link("#y" + y,y)).join("") +
  '</nav><div class="filter" hidden><label for="query">Find a publication</label><input type="search" id="query" placeholder="Title, author, journal or year"><p role="status" id="matches"></p></div>' +
  years.map(y => '<section class="year-group" id="y' + html(y) + '"><h2>' + html(y) + '</h2><div>' + articles.filter(p => p.year === y).map(record).join("") + '</div></section>').join("") + '</div>');

for (const p of articles) {
  const t = topics.find(t => t.id === p.topic);
  const metas = [["citation_title",p.title], ...authorNames(p).map(a => ["citation_author",a]), ["citation_journal_title",p.journal], ["citation_publication_date",p.year], ["citation_volume", p.volume], ["citation_doi",p.doi]];
  page(work(p),"Publications",p.title,'<article class="detail"><p class="crumb">' + link("../publications.html","Publications") + (t ? ' / ' + link("../research.html#" + t.id,t.name) : '') + '</p><h1>' + html(p.title) + '</h1><p class="byline">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p><p>' + link(publicUrl(p),p.doi ? "DOI · " + p.doi : new URL(publicUrl(p)).hostname === "scholar.google.com" ? "Google Scholar record" : "Read the published article") + '</p>' +
    p.figures.map(f => figure(f,p,"../")).join("") + '</article>', metas.filter(([,v])=>v).map(([k,v])=>'<meta name="' + k + '" content="' + html(v) + '">').join(""));
}
if (analyticsUrl) page("privacy.html","","Visit statistics",'<div class="detail"><h1>Visit statistics</h1><p>This site uses Matomo to count page views. The tracker runs without analytics cookies. Your browser sends page and connection information to ' + html(new URL(analyticsUrl).host) + '.</p><p>' + link("mailto:" + profile.email,profile.email) + '</p></div>');
console.log("Built homepage, research, publications and " + articles.length + " article pages.");
if (collector) page("privacy.html", "", "Visit statistics", '<div class="detail"><h1>Visit statistics</h1><p>This site counts page views by day and page for 30 days. The counter sends the page path to ' + html(new URL(collector).host) + '. It stores no IP addresses, visitor identifiers or cookies and respects Do Not Track.</p>' + (analyticsUrl ? '<p>Matomo is also enabled on this site.</p>' : '') + '</div>');

// Only a GitHub-verified owner session can register the active private editor.
const space = site.adminWorkspace || "";
if (space && !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(space)) throw new Error("Invalid workspace name");
const createEditor = "https://codespaces.new/CauchyChen-HT/cauchychen-ht.github.io";
const editorBase = space ? "https://"+space+"-4181.app.github.dev/" : "";
const wakeEditor = space ? "https://"+space+".github.dev/" : createEditor;
page("manage.html", "", "主页管理",
  '<section class="owner-gate" lang="zh-CN"><img src="assets/portrait.png" width="74" height="96" alt=""><p class="gate-name">'+html(profile.name)+' · '+html(profile.affiliation)+'</p>'+
  '<h1>个人主页管理台</h1><p>登录后可以编辑个人资料、同步 Google Scholar 论文和查看访问趋势。</p>'+
  (space ? '<a class="gate-primary" href="'+editorBase+'">登录管理台 →</a><details><summary>管理台打不开？</summary><p>点击下方按钮唤醒工作区，启动后回到此页登录。</p>'+link(wakeEditor,"唤醒我的管理台")+'</details>'
    : '<a class="gate-primary" href="'+createEditor+'">启用新版管理台 →</a><p class="gate-hint">首次使用请以 CauchyChen-HT 登录 GitHub，点击 Create codespace。管理台会自动启动，登录时勾选「设为我的常用管理台」，系统会自动连接。之后在任何设备打开本页均可直接登录。</p><details><summary>已在使用之前的管理台？</summary><p><a href="https://cuddly-meme-4jrgrqqqxq7g27695-4181.app.github.dev/">打开原管理台</a> · <a href="https://cuddly-meme-4jrgrqqqxq7g27695.github.dev/">唤醒原工作区</a></p><p>已有访问记录保存在原工作区。</p></details>')+
  '</section>', '<link rel="stylesheet" href="assets/owner.css">');
