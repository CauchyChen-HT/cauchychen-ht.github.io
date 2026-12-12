import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const site = JSON.parse(readFileSync("data/portfolio.json", "utf8"));
const {profile, topics} = site;
const heatSpeed = [0.5,0.75,1,1.25,1.5,2].includes(site.heatSpeed) ? site.heatSpeed : 1;
const heatRotationPeriod = [120,90,60,45,30].includes(site.heatRotationPeriod) ? site.heatRotationPeriod : 90;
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
const icons = {
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  upRight: '<path d="M5 19 19 5M6 5h13v13"/>',
  location: '<path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  mail: '<rect x="2" y="4.5" width="20" height="15" rx="2.5"/><path d="m3 6 9 7 9-7"/>',
  scholar: '<path fill="#4385f5" stroke="none" d="M0 10 12 0l12 10-12 10z"/><path fill="#1255bf" stroke="none" d="M12 0v20l12-10z"/><circle fill="#9fc2fc" stroke="none" cx="12" cy="16.2" r="7.8"/><path fill="#dbe9ff" stroke="none" d="M4.2 16.2a7.8 7.8 0 0 1 15.6 0Z"/>',
  orcid: '<circle fill="#94be32" stroke="none" cx="12" cy="12" r="12"/><g stroke="white"><path d="M7 10v8m4-11h3a5.5 5.5 0 0 1 0 11h-3Z"/><circle cx="7" cy="6.7" r=".35"/></g>',
  github: '<path stroke="none" fill="currentColor" d="M12 .7a11.6 11.6 0 0 0-3.66 22.6c.58.1.8-.26.8-.57v-2.16c-3.24.7-3.93-1.37-3.93-1.37-.52-1.34-1.29-1.7-1.29-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.77 2.73 1.26 3.4.96.1-.75.4-1.26.74-1.55-2.58-.29-5.3-1.29-5.3-5.74 0-1.27.46-2.31 1.2-3.12-.12-.29-.51-1.48.12-3.08 0 0 .98-.31 3.2 1.19a11 11 0 0 1 5.82 0c2.22-1.5 3.2-1.19 3.2-1.19.63 1.6.24 2.79.12 3.08a4.5 4.5 0 0 1 1.2 3.12c0 4.46-2.72 5.44-5.31 5.73.42.36.8 1.07.8 2.16v3.18c0 .31.21.68.8.57A11.6 11.6 0 0 0 12 .7Z"/>',
  play: '<path fill="currentColor" d="M6 4v16l14-8z"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  reset: '<path d="M4 4v6h6M4 10a8 8 0 1 1 .8 6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5v-.5A1.5 1.5 0 0 0 13.5 3h-9A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 6 6"/>',
  book: '<path d="M3 4h5q4 0 4 3 0-3 4-3h5v15h-5q-4 0-4 2 0-2-4-2H3ZM12 7v14"/>',
  degree: '<path d="m2 9 10-5 10 5-10 5zM6 11v5q6 5 12 0v-5M22 9v8"/>',
  award: '<circle cx="12" cy="9" r="6.5"/><path d="m8 14-2 8 6-3 6 3-2-8"/>'
};
const icon = key => `<svg class="icon i-${key}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
const more = (path, label) => `<a class="more" href="${html(path)}">${html(label)}${icon("right")}</a>`;
let photo = profile.avatar ? html(url(profile.avatar)) : "assets/scholar-cat.jpg";
const asset = file => {
  const hash = createHash("sha256").update(readFileSync(join("theme",file))).digest("hex").slice(0,12);
  return "assets/" + file + "?v=" + hash;
};
const script = file => `<script defer src="${asset(file)}"></script>`;
const style = file => `<link rel="stylesheet" href="${asset(file)}">`;
const gallery = root => `<link rel="stylesheet" href="${root}${asset("gallery.css")}"><script defer src="${root}${asset("gallery.js")}"></script>`;
const mast = title => `<div class="page-mast"><h1>${html(title)}</h1></div>`;
const visitScript = asset("visits.js");
const siteCss = asset("site.css"), academicCss = asset("academic.css"), siteScript = asset("site.js");
mkdirSync(join(out, "papers"), {recursive:true});
for (const name of readdirSync(join(out, "papers"))) {
  if (/^[a-z0-9-]+\.(html|bib)$/.test(name) && !ids.has(name.split(".")[0])) unlinkSync(join(out, "papers", name));
}
cpSync("theme", join(out, "assets"), {recursive:true});
// A local upload is a small, browser-encoded square JPEG. Only emit it once.
if (site.avatarJpeg) {
  const jpeg = Buffer.from(site.avatarJpeg, "base64");
  if (jpeg.readUInt16BE(0)!==0xffd8 || jpeg.readUInt16BE(jpeg.length-2)!==0xffd9) throw Error("Invalid avatar");
  photo = "assets/avatar-" + createHash("sha256").update(jpeg).digest("hex").slice(0,12) + ".jpg";
  writeFileSync(join(out,photo),jpeg);
}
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
  if (collector || analyticsUrl) footer.push(link(root + "privacy.html", "Privacy"));
  footer.push(link(root + "manage.html", "Manage site"));
  const counter = collector ? '<script defer src="' + root + visitScript + '" data-endpoint="' + html(collector) + '"></script>' : "";
  const github = profile.github ? `<a class="github" href="${html(url(profile.github))}" aria-label="GitHub" title="GitHub">${icon("github")}</a>` : "";
  const brand = `<a class="brand" href="${root}index.html"><img src="${root}assets/mark.svg" alt="" width="38" height="38">${html(profile.name)}</a>`;
  const markup = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${html(section === "Home" ? profile.intro : title)}">
<title>${html(title)} | ${html(profile.name)}</title>
<link rel="icon" type="image/svg+xml" href="${root}assets/mark.svg">
<link rel="preload" as="font" type="font/woff2" href="${root}assets/fonts/ibm-plex-sans.woff2" crossorigin>
<link rel="stylesheet" href="${root}${siteCss}"><link rel="stylesheet" href="${root}${academicCss}">
<script defer src="${root}${siteScript}"></script>${metadata}${analytics}${counter}</head>
<body><a class="skip" href="#main">Skip to content</a>
<header><div class="wrap bar" id="top">${brand}<nav aria-label="Main navigation">${menu}</nav>${github}</div></header>
<main class="wrap" id="main">${content}</main>
<footer><div class="wrap">${brand}<span>${html(profile.affiliation)}</span><nav aria-label="Contact and profiles">${footer.join("")}</nav><a class="to-top" href="#top" aria-label="Back to top" title="Back to top">${icon("right")}</a></div></footer>
</body></html>`;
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
const defaultArt = new Map([["transport","boiling"], ["systems","exchanger"], ["materials","lattice"]]);
const topicArt = new Map([["boiling","boiling.webp"], ["exchanger","exchanger.svg"], ["lattice","lattice.webp"]]);
const homeTopics = topics.filter(t => t.home ? t.home === "yes" : t.group !== "collaborative");
function topicCard(t, index) {
  const art = t.art ?? defaultArt.get(t.id);
  const drawing = topicArt.get(art);
  return `<a class="topic" href="research.html#${html(t.id)}">
    ${drawing ? `<div class="model m-${art}"><span class="figure-no" aria-hidden="true">Fig. ${String(index+1).padStart(2,"0")}</span><img src="assets/${drawing}" alt="" width="320" height="190"></div>` : ""}
    <div class="topic-copy"><h3>${html(t.name)}${icon("upRight")}</h3><p>${html(t.description)}</p></div>
  </a>`;
}

const featured = Array.isArray(site.featured)
  ? site.featured.map(id => articles.find(p=>p.id===id)).filter(Boolean).slice(0,3)
  : articles.filter(p => authorNames(p)[0] === profile.name).slice(0,3);
function featuredPaper(p) {
  return `<a class="featured" href="${work(p)}"><span class="pub-year">${html(p.year)}</span>
    ${p.figures.length ? `<img loading="lazy" class="journal-art" src="${html(figureSource(p.figures[0]))}" alt="">` : ""}
    <div><h3>${html(p.title)}</h3><p>${html(p.journal)}</p></div>${icon("upRight")}</a>`;
}

page("index.html", "Home", "Academic homepage", `
  <section class="hero" aria-labelledby="home-name">
    <div class="bio">
      ${profile.discipline !== "" ? `<p class="kicker">${html(profile.discipline ?? "Heat transfer & fluid mechanics")}</p>` : ""}
      <div class="identity">
        <span class="avatar"><img class="${profile.avatar || site.avatarJpeg ? "custom" : "cat"}" src="${photo}" alt="${profile.avatar || site.avatarJpeg ? html(profile.name) : "Wizard cat avatar"}" referrerpolicy="no-referrer" width="256" height="256"></span>
        <div><h1 id="home-name">${html(profile.name)} <span lang="zh-Hans">${html(profile.chineseName ?? "陈科")}</span></h1>
        <p class="role">${html(profile.role)}</p>
        <p class="location">${icon("location")}<strong>${html(profile.affiliation)}</strong> · ${html(profile.location)}</p></div>
      </div>
      <p class="intro">${html(profile.intro)}</p>
      <nav class="profiles" aria-label="Academic profiles">
        <a href="mailto:${html(profile.email)}">${icon("mail")}Email</a>
        <a href="${html(scholar)}">${icon("scholar")}Google Scholar</a>
        <a href="${html(orcid)}">${icon("orcid")}ORCID</a>
      </nav>
    </div>
    <figure class="field" data-autoplay="${site.heatAutoplay !== false}" data-speed="${heatSpeed}" data-auto-rotate="${site.heatAutoRotate !== false}" data-rotation-period="${heatRotationPeriod}">
      <div class="surface">
        <img src="assets/temperature.webp" width="1300" height="940" alt="Heat diffusion model. Height and color show the relative temperature of three hot spots, with equal-temperature contours below." fetchpriority="high">
        <canvas width="1300" height="940" hidden aria-hidden="true"></canvas>
        <svg class="probe" viewBox="0 0 650 470" aria-hidden="true" hidden>
          <path class="probe-guide"/><ellipse rx="9" ry="4" class="probe-base"/>
          <g class="probe-tip"><circle r="12"/><circle r="6"/></g>
        </svg>
        <div class="probe-readout" hidden>
          <strong>Relative T <span></span></strong><small></small>
        </div>
        <span class="sr" id="probe-help">Drag or use W, A, S, D to rotate. ${site.heatAutoRotate !== false ? "During playback, automatic rotation resumes three seconds after dragging unless reduced motion is enabled. " : ""}Scroll or use plus and minus to zoom. Double-click or press Home to reset the view. Move over the surface to inspect relative temperature. Click or tap to track a point. Use arrow keys to move it, and Escape to clear.</span>
      </div>
      <div class="heat-key" aria-hidden="true"><span>Cool</span><i></i><span>Warm</span><span class="probe-help" hidden></span></div>
      <figcaption><span>Heat diffusion model</span>
        <div class="playback" hidden>
          <button type="button" class="toggle" aria-label="Play heat diffusion" title="Play heat diffusion">${icon("play")}${icon("pause")}</button>
          <input type="range" aria-label="Elapsed diffusion time" min="0" max="100" value="0" step="1">
          <button type="button" class="rewind" aria-label="Reset heat diffusion" title="Reset heat diffusion">${icon("reset")}</button>
        </div>
        <div class="view-tools" role="group" aria-label="Model view" hidden>
          <button type="button" class="zoom-out" aria-label="Zoom out" title="Zoom out">−</button>
          <button type="button" class="reset-view" aria-label="Reset view" title="Reset view (double-click the model)">${icon("reset")}<span>100%</span></button>
          <button type="button" class="zoom-in" aria-label="Zoom in" title="Zoom in">+</button>
        </div>
        <span class="view-hint" aria-hidden="true"><span>Drag to rotate · Scroll to zoom · Double-click to reset</span><span>Swipe to rotate · Tap to inspect</span></span>
      </figcaption>
    </figure>
  </section>
  ${homeTopics.length ? `<section class="home-section interests">
    <div class="section-head"><h2>Research interests</h2>${more("research.html","All research")}</div>
    <div class="topic-grid">${homeTopics.map(topicCard).join("")}</div>
  </section>` : ""}
  ${featured.length ? `<section class="home-section papers">
    <div class="section-head"><h2>Selected publications</h2>${more("publications.html","All publications")}</div>
    ${featured.map(featuredPaper).join("")}
  </section>` : ""}
  <section class="home-section background">
    <h2>Academic background</h2>
    <div><p>${html(profile.background)}</p>${more("experience.html","Education and experience")}</div>
  </section>`, style("home.css")+script("temperature.js"));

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
  const papers = articles.filter(p => p.topic === t.id);
  return `<article class="research-direction" id="${html(t.id)}">
    <div class="direction-intro">
      <div><p class="kicker">${html(t.name)}</p><h3>${html(t.focus || t.name)}</h3></div>
      <p>${html(t.overview || t.description)}</p>
    </div>
    <div class="direction-gallery">${(t.figures || []).map(researchFigure).join("")}</div>
    ${papers.length ? `<details class="related"><summary>${icon("book")} Related publications (${papers.length})</summary>
      <ul>${papers.map(p=>`<li><span>${html(p.year)}</span>${link(work(p),p.title)}</li>`).join("")}</ul></details>` : ""}
  </article>`;
}
function researchGroup(group) {
  return `<section class="research-group" id="${group.id}">
    <div class="group-head"><h2>${html(group.title)}</h2><nav aria-label="${html(group.title)} directions">
    ${group.directions.map(t=>link("#"+t.id,t.name)).join("")}</nav></div>
    ${group.directions.map(researchDirection).join("")}</section>`;
}
page("research.html","Research","Research",`<div class="interior research-overview">${mast("Research")}
  <nav class="contents" aria-label="Research sections">${researchGroups.map(g=>link("#"+g.id,g.title)).join("")}</nav>
  ${researchGroups.map(researchGroup).join("")}</div>`,style("research-overview.css")+gallery(""));

const years = [...new Set(articles.map(p => p.year))];
const experience = JSON.parse(readFileSync("data/experience.json", "utf8"));
const patents = JSON.parse(readFileSync("data/patents.json", "utf8"));
const sectionId = heading => heading.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-");
const categoryScript = script("publication-categories.js");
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
  mast("Experience")+'<div class="cv-layout"><nav class="cv-nav" aria-label="Experience sections">'+
  experience.map(s=>link("#"+sectionId(s.heading),s.heading)).join("")+'</nav><div>'+experience.map(s=>'<section class="cv-section" id="'+sectionId(s.heading)+'"><h2>'+icon(s.heading === "Awards" ? "award":"degree")+html(s.heading)+'</h2><div class="'+(s.heading==="Awards"?"award-grid":"cv-list")+'">'+
    s.items.map(cvItem).join("")+'</div></section>').join("")+'</div></div>', categoryScript);
page("publications.html", "Publications", "Publications", '<div class="interior">'+mast("Publications")+
  '<nav class="publication-categories" aria-label="Publication types">'+link("#articles","Articles ("+articles.length+")")+link("#patents","Patents ("+patents.length+")")+'</nav>'+
  '<section id="articles" class="publication-type" aria-labelledby="article-heading"><h2 class="sr" id="article-heading">Articles</h2>'+
  '<div class="tools"><nav class="contents" aria-label="Article years">' + years.map(y => link("#y" + y,y)).join("") +
  '</nav><div class="filter" hidden><label for="query">'+icon("search")+'<span class="sr">Find an article</span></label><input type="search" id="query" placeholder="Title, author, journal or year"><p role="status" id="matches"></p></div></div>' +
  years.map(y => '<section class="year-group" id="y' + html(y) + '"><h3>' + html(y) + '</h3><div>' + articles.filter(p => p.year === y).map(record).join("") + '</div></section>').join("") +
  '</section><section id="patents" class="publication-type" aria-labelledby="patent-heading"><h2 class="sr" id="patent-heading">Patents</h2>'+
  patents.map(patentItem).join("")+'</section></div>', style("publication-categories.css")+categoryScript);

// Use the journal issue year in citations while keeping Scholar's grouping in the list.
function references(p) {
  const year = p.issueYear || p.year;
  const reference = [p.authors, p.title, p.journal, p.volume, p.pages, year].filter(Boolean).join(". ") + ". " + publicUrl(p);
  const tex = value => String(value).replace(/[\\{}%$#&_~^]/g,c => ({
    "\\":"\\textbackslash{}", "~":"\\textasciitilde{}", "^":"\\textasciicircum{}"
  }[c] ?? "\\" + c)).replace(/[\r\n]+/g," ");
  const fields = {author:authorNames(p).join(" and "), title:p.title, journal:p.journal, year, volume:p.volume, pages:p.pages, doi:p.doi, url:publicUrl(p)};
  const body = Object.entries(fields).filter(([,v])=>v).map(([key,value])=>{
    const escaped = tex(value);
    return "  " + key + " = {" + (key === "title" ? "{" + escaped + "}" : escaped) + "}";
  }).join(",\n");
  writeFileSync(join(out,"papers",p.id+".bib"),`@article{${p.id},\n${body}\n}\n`);
  return `<div class="references">
    <button type="button" class="copy-cite" data-citation="${html(reference)}" hidden>${icon("copy")}<span aria-live="polite">Copy citation</span></button>
    <a download href="${p.id}.bib">${icon("download")}BibTeX</a>
  </div>`;
}
function neighbour(p,label) {
  return p ? `<a class="${label.startsWith('Previous') ? 'previous' : 'next'}" href="../${work(p)}"><span>${label}${icon("right")}</span>${html(p.title)}</a>` : "";
}
for (const [i,p] of articles.entries()) {
  const t = topics.find(t => t.id === p.topic);
  const metas = [["citation_title",p.title], ...authorNames(p).map(a => ["citation_author",a]), ["citation_journal_title",p.journal], ["citation_publication_date",p.year], ["citation_volume", p.volume], ["citation_doi",p.doi]];
  const source = p.doi ? "DOI · "+p.doi : new URL(publicUrl(p)).hostname === "scholar.google.com" ? "Google Scholar record" : "Read the published article";
  page(work(p),"Publications",p.title,`<article class="detail">
    <p class="crumb">${link("../publications.html","Publications")}${t ? " / "+link("../research.html#"+t.id,t.name) : ""}</p>
    <div class="paper-head">
      <h1>${html(p.title)}</h1>
      <p class="byline">${authorLine(p)}</p>
      <p class="citation">${citation(p)}</p>
      <div class="paper-links"><a class="doi" href="${html(publicUrl(p))}">${html(source)}${icon("upRight")}</a>${references(p)}</div>
    </div>
    ${p.figures.map(f=>figure(f,p,"../")).join("")}
    <nav class="neighbours" aria-label="More articles">
      ${neighbour(articles[i-1],"Previous article")}${neighbour(articles[i+1],"Next article")}
    </nav>
  </article>`, metas.filter(([,v])=>v).map(([k,v])=>`<meta name="${k}" content="${html(v)}">`).join("")+gallery("../"));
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
  (cloudAdmin ? '<section id="first-login"><h3>登录云端管理台</h3><p>点击本页顶部的「进入云端管理台」，使用指定的 Google 管理员账号登录。登录后可编辑主页、同步论文和查看现有 D1 访问数据。</p><p>点击右上角「退出」可结束管理台会话。</p></section>' : space ? '<section id="first-login"><h3>登录私有管理台</h3><p>点击本页顶部的「进入私有管理台」，输入管理员密码。进入工作台后，可直接选择「编辑个人主页」或「查看访问数据」。</p><p>换设备时，请先在同一浏览器登录 GitHub 账号 CauchyChen-HT。</p></section>'+
    '<section id="port-401"><h3>恢复 404 或休眠连接</h3><p>平时直接进入管理台。401/403 或 GitHub 登录提示不代表休眠，请确认已登录工作区所有者账号。404/502/503 表示私有端口未能正常打开，可能是工作区休眠、端口转发异常或认证失效。点击顶部恢复入口打开原工作区，若显示 Restart codespace，请点击一次。连接完成后在 Ports（端口）面板打开 4181；如果列表没有 4181，可使用 Forward a Port 添加 4181，保持 Private 可见性。如果服务未启动，在工作区终端运行 <code>bash .devcontainer/start-admin.sh</code>，再从端口面板打开管理台。无需新建工作区。</p></section>' :
    '<section id="first-login"><h3>首次配置</h3><p>使用仓库所有者账号创建工作区，待服务启动后从「端口」打开 4181。登录时勾选「设为我的常用管理台」，即可绑定此入口。</p></section>')+
  '<section id="edit"><h3>修改个人介绍并发布</h3><ol>'+
  '<li>在工作台打开 <strong>首页设置</strong>。修改姓名、身份、单位、学科短句和简介，旁边可看简略预览。手机上向下滑动即可预览。</li>'+
  '<li>「更换头像」可从电脑或手机选图，也可填写公开图片地址。点「恢复魔法猫咪」即可撤下自定义头像。只有保存并发布才会同步到公开网站。</li>'+
  '<li>「首页设置」顶部的「自动播放热扩散模型」控制打开首页时是否循环播放。关闭后访客仍可手动播放。「播放速度」提供 0.5× 到 2× 六档，自动和手动播放共用同一速度。启用系统「减少动态效果」的访客默认看到静态图。</li>'+
  '<li>「自动旋转」默认开启。模型播放时缓慢旋转，拖动时暂停旋转，松开 3 秒后继续。可在「旋转速度」选择每圈 30 到 120 秒，默认 90 秒。播放倍速不会影响转速。启用「减少动态效果」时只能手动旋转。</li>'+
  '<li>「精选论文」默认取按年份排序的前三篇第一作者论文。切换到手动可自选并排序，全部选「不展示」即可隐藏。邮箱和学术链接在「个人资料」修改。</li>'+
  '<li>「研究方向」里展开一个主题，编辑名称、简介和插图，选择是否在首页显示。用「上移」「下移」调整顺序。隐藏首页卡片后，研究页仍会保留该方向。</li>'+
  '<li>可跨栏目编辑。「放弃修改」会在确认后丢弃所有尚未发布的修改，重新读取线上资料。</li>'+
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
  '<li>如遇 Google 人工验证，点击「打开我的 Google Scholar 主页」，选择要导出的论文并导出 CSV。回到管理台展开「Google 要求验证？从 Scholar CSV 导入」，选择文件并点「导入 CSV 并发布」。'+(cloudAdmin?'也可以粘贴包含表头的 CSV 内容。':'')+'</li>'+
  '<li>如需手动修改单篇论文，在搜索框输入标题或作者，展开对应条目编辑，再点「保存并发布」。</li></ol></section></section>';
page("manage.html", "", "主页管理",
  '<section class="owner-gate" lang="zh-CN"><img src="'+photo+'" width="88" height="88" alt="主页头像" referrerpolicy="no-referrer"><p class="gate-name">'+html(profile.name)+' · '+html(profile.affiliation)+'</p>'+
  '<h1>个人主页管理台</h1><p>登录后可以编辑个人资料、同步 Google Scholar 论文和查看访问趋势。</p>'+
  (cloudAdmin ? '<a class="gate-primary" href="'+cloudAdmin+'">进入云端管理台 →</a><p class="gate-hint">使用指定的 Google 账号登录，无需唤醒工作区。</p>' : space ? '<a id="admin-entry" class="gate-primary" href="'+editorBase+'" target="_blank" rel="noopener" data-health="'+adminHealth+'">进入私有管理台 →</a><p id="admin-status" class="gate-hint" role="status">正在检查管理服务。若直接登录出现 404，请返回本页恢复连接。</p><a id="admin-wake" href="'+wakeEditor+'" target="_blank" rel="noopener">遇到 404 或工作区休眠？恢复连接 ↗</a>'
    : '<a class="gate-primary" href="'+createEditor+'">启用新版管理台 →</a><p class="gate-hint">首次使用请以 CauchyChen-HT 登录 GitHub，点击 Create codespace。管理台会自动启动，登录时勾选「设为我的常用管理台」，系统会自动连接。之后在任何设备打开本页均可直接登录。</p><details><summary>已在使用之前的管理台？</summary><p><a href="https://cuddly-meme-4jrgrqqqxq7g27695-4181.app.github.dev/">打开原管理台</a> · <a href="https://cuddly-meme-4jrgrqqqxq7g27695.github.dev/">唤醒原工作区</a></p><p>已有访问记录保存在原工作区。</p></details>')+
  '<a class="guide-shortcut" href="#guide">查看图表和编辑操作说明 ↓</a></section>'+ownerGuide, style("owner.css")+(!cloudAdmin&&space ? '<script defer src="assets/admin-entry.js?v='+adminEntryVersion+'"></script>' : ''));
