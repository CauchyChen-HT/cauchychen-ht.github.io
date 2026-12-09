import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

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
  if (!/^[a-z0-9-]+$/.test(p.id) || ids.has(p.id) || !topics.some(t => t.id === p.topic)) throw new Error("Invalid publication ID or category: " + p.id);
  ids.add(p.id);
  url(publicUrl(p));
}
const scholar = url(profile.scholar);
const github = url(profile.github);
const orcid = "https://orcid.org/" + profile.orcid;
const nav = [["Home", "index.html"], ["Research", "research.html"], ["Publications", "publications.html"], ["Experience", "experience.html"]];
const authorNames = p => p.authors.split(",").map(a => a.trim());
const authorLine = p => authorNames(p).map(a => a === profile.name ? "<strong>" + html(a) + "</strong>" : html(a)).join(", ");
const citation = p => [p.journal, p.volume, p.pages, p.year].filter(Boolean).map(html).join(" · ");
const link = (href, label) => '<a href="' + html(href) + '">' + html(label) + '</a>';
const out = "public";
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
if (!analyticsUrl && existsSync(join(out, "privacy.html"))) unlinkSync(join(out, "privacy.html"));
const repository = process.env.GITHUB_REPOSITORY || "";
const editUrl = /^[\w.-]+\/[\w.-]+$/.test(repository) ? "https://github.com/" + repository + "/edit/main/data/portfolio.json" : "";

function page(file, section, title, content, metadata = "") {
  const root = file.startsWith("papers/") ? "../" : "";
  const menu = nav.map(([name, path]) => '<a href="' + root + path + '"' + (section === name ? ' aria-current="page"' : '') + '>' + name + '</a>').join("");
  const analytics = analyticsUrl ? '<script defer src="' + root + 'assets/analytics.js" data-base="' + html(analyticsUrl) + '" data-id="' + html(analyticsId) + '"></script>' : "";
  const footer = [link("mailto:" + profile.email, "Email"), link(scholar, "Google Scholar"), link(orcid, "ORCID"), link(github, "GitHub")];
  if (analyticsUrl) footer.push(link(root + "privacy.html", "Visit statistics"));
  if (editUrl) footer.push(link(editUrl, "Edit website"));
  const markup = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="description" content="' + html(section === "Home" ? profile.intro : title) + '"><title>' + html(title) + ' | ' + html(profile.name) + '</title>' +
    '<link rel="stylesheet" href="' + root + 'assets/site.css"><script defer src="' + root + 'assets/site.js"></script>' + metadata + analytics + '</head><body>' +
    '<a class="skip" href="#main">Skip to content</a><header><div class="wrap bar"><a class="brand" href="' + root + 'index.html">' + html(profile.name) + '</a><nav aria-label="Main navigation">' + menu + '</nav></div></header>' +
    '<main class="wrap" id="main">' + content + '</main><footer><div class="wrap"><span>' + html(profile.name) + ' · ' + html(profile.affiliation) + '</span><nav aria-label="Contact and profiles">' + footer.join("") + '</nav></div></footer></body></html>';
  writeFileSync(join(out, file), markup);
}
function record(p) {
  return '<article class="record"><h3>' + link(work(p), p.title) + '</h3><p class="authors">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p></article>';
}
function figure(f, p, root) {
  const src = f.src.startsWith("/assets/") ? root + "figures/" + basename(f.src) : url(f.src);
  if (f.src.startsWith("/assets/") && !existsSync(join("figures",basename(f.src)))) throw new Error("Missing figure: " + f.src);
  return '<figure><a href="' + html(src) + '"><img src="' + html(src) + '" alt="' + html(f.caption) + '" loading="lazy"></a><figcaption>' +
    html(f.caption) + '<small>' + html(f.credit) + '</small>' + link(publicUrl(p), "Publisher’s article") + '</figcaption></figure>';
}
const selected = articles.filter(p => authorNames(p)[0] === profile.name).slice(0, 3);
const sidebar = '<aside class="profile"><img class="portrait" src="assets/portrait.png" alt="Ke Chen"><h1>' + html(profile.name) + '</h1><p class="role">' + html(profile.role) + '</p><p>' + html(profile.affiliation) + '<br>' + html(profile.location) + '</p><ul><li>' +
  link("mailto:" + profile.email, profile.email) + '</li><li>' + link(scholar, "Google Scholar") + '</li><li>' + link(orcid, "ORCID") + '</li><li>' + link(github, "GitHub") + '</li></ul></aside>';
page("index.html", "Home", "Academic homepage", '<div class="home">' + sidebar + '<div class="body"><section><h2>About</h2><p>' + html(profile.background) + '</p><p>' + html(profile.intro) +
  '</p></section><section><h2>Research interests</h2><ul class="interests">' + topics.map(t => '<li>' + link("research.html#" + t.id,t.name) + '<p>' + html(t.description) + '</p></li>').join("") +
  '</ul></section><section><div class="section-head"><h2>Selected publications</h2>' + link("publications.html", "Full list (" + articles.length + ")") + '</div>' + selected.map(record).join("") + '</section></div></div>');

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
page("experience.html", "Experience", "Experience", '<div class="interior"><h1>Experience</h1>' +
  experience.map(section => '<section class="research"><h2>' + html(section.heading) + '</h2>' +
    section.items.map(item => '<article class="record"><h3>' + html(item.title) + '</h3><p class="citation">' +
      html(item.period) + '</p>' + (item.detail ? '<p>' + html(item.detail) + '</p>' : '') + '</article>').join('') + '</section>').join('') + '</div>');
page("publications.html", "Publications", "Publications", '<div class="interior"><h1>Publications</h1><nav class="contents" aria-label="Publication years">' + years.map(y => link("#y" + y,y)).join("") +
  '</nav><div class="filter" hidden><label for="query">Find a publication</label><input type="search" id="query" placeholder="Title, author, journal or year"><p role="status" id="matches"></p></div>' +
  years.map(y => '<section class="year-group" id="y' + html(y) + '"><h2>' + html(y) + '</h2><div>' + articles.filter(p => p.year === y).map(record).join("") + '</div></section>').join("") + '</div>');

for (const p of articles) {
  const t = topics.find(t => t.id === p.topic);
  const metas = [["citation_title",p.title], ...authorNames(p).map(a => ["citation_author",a]), ["citation_journal_title",p.journal], ["citation_publication_date",p.year], ["citation_volume", p.volume], ["citation_doi",p.doi]];
  page(work(p),"Publications",p.title,'<article class="detail"><p class="crumb">' + link("../publications.html","Publications") + ' / ' + link("../research.html#" + t.id,t.name) + '</p><h1>' + html(p.title) + '</h1><p class="byline">' + authorLine(p) + '</p><p class="citation">' + citation(p) + '</p><p>' + link(publicUrl(p),p.doi ? "DOI · " + p.doi : "Read the published article") + '</p>' +
    p.figures.map(f => figure(f,p,"../")).join("") + '</article>', metas.filter(([,v])=>v).map(([k,v])=>'<meta name="' + k + '" content="' + html(v) + '">').join(""));
}
if (analyticsUrl) page("privacy.html","","Visit statistics",'<div class="detail"><h1>Visit statistics</h1><p>This site uses Matomo to count page views. The tracker runs without analytics cookies. Your browser sends page and connection information to ' + html(new URL(analyticsUrl).host) + '. Publication figures may load from the publisher’s servers.</p><p>' + link("mailto:" + profile.email,profile.email) + '</p></div>');
console.log("Built homepage, research, publications and " + articles.length + " article pages.");

