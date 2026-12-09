import { createHash } from "node:crypto";

const author = "SvKGi4IAAAAJ";
const origin = "https://scholar.google.com";
const incomplete = () => Object.assign(new Error("未能取得完整的 Google Scholar 作者页。请打开作者页完成验证，或选择全部论文，导出 CSV 后在此导入。主页保持原样。"), {status: 422});
function plain(html) {
  const named = {amp:"&",quot:'"',apos:"'",lt:"<",gt:">",nbsp:" ",ndash:"–",mdash:"—",hellip:"…"};
  return html.replace(/<[^>]+>/g,"").replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(entity,k)=>{
    if(k[0]!=="#") return named[k] ?? entity;
    const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):Number(k.slice(1));
    return n>0 && n<=0x10ffff?String.fromCodePoint(n):entity;
  }).replace(/\s+/g," ").trim();
}
function attr(tag,key) {return tag.match(new RegExp("\\b"+key+"\\s*=\\s*([\"'])(.*?)\\1","i"))?.[2]||"";}
export function parsePage(html) {
  if(!/id=["']gsc_a_b["']/.test(html) || !/id=["']gsc_prf_in["'][^>]*>\s*Ke Chen\s*</i.test(html))throw incomplete();
  const rows=[];
  for(const tr of html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)){
    if(!attr(tr[1],"class").split(/\s+/).includes("gsc_a_tr"))continue;
    const a=[...tr[2].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].find(m=>attr(m[1],"class").split(/\s+/).includes("gsc_a_at"));
    if(!a)throw incomplete();
    const id=new URL(plain(attr(a[1],"href")),origin).searchParams.get("citation_for_view")||"";
    if(!id.startsWith(author+":")||!/^[\w-]+$/.test(id.slice(author.length+1)))throw incomplete();
    const gray=[...tr[2].matchAll(/<div\b([^>]*)>([\s\S]*?)<\/div>/gi)].filter(m=>attr(m[1],"class").split(/\s+/).includes("gs_gray")).map(m=>plain(m[2]));
    const yearCell=[...tr[2].matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)].find(m=>attr(m[1],"class").split(/\s+/).includes("gsc_a_y"));
    const year=plain(yearCell?.[2]||""), title=plain(a[2]);
    if(!title || !gray[0] || !/^\d{4}$/.test(year))throw incomplete();
    rows.push({scholarId:id,title,authors:gray[0],journal:(gray[1]||"").replace(/,?\s*\d{4}$/,""),year});
  }
  if(!rows.length)throw incomplete();
  const more=html.match(/<button\b[^>]*\bid=["']gsc_bpf_more["'][^>]*>/i)?.[0];
  return {rows,more:more?!/\bdisabled\b/i.test(more):rows.length===100};
}
export async function readScholar(request=fetch){
  const records=[], ids=new Set();
  for(let start=0;start<2000;){
    const u=new URL("/citations",origin);
    u.search=new URLSearchParams({user:author,hl:"en",pagesize:"100",cstart:String(start)});
    let response;
    try{response=await request(u,{redirect:"error",signal:AbortSignal.timeout(15000)});}catch{throw incomplete();}
    if(!response.ok)throw incomplete();
    const {rows,more}=parsePage(await response.text());
    for(const r of rows){if(ids.has(r.scholarId))throw incomplete();ids.add(r.scholarId);records.push(r);}
    if(!more)return records;
    start+=rows.length;
  }
  throw incomplete();
}
export function readCSV(input){
  if(typeof input!=="string" || input.length>800000)throw incomplete();
  const rows=[];let row=[],value="",quoted=false;
  const csv=input.replace(/^\uFEFF/,"");
  for(let i=0;i<csv.length;i++){
    const c=csv[i];
    if(c==='"' && quoted && csv[i+1]==='"'){value+='"';i++;continue;}
    if(c==='"'){quoted=!quoted;continue;}
    if(!quoted && (c===","||c==="\n"||c==="\r")){
      row.push(value.trim());value="";
      if(c!==","){if(c==="\r" && csv[i+1]==="\n")i++;if(row.some(Boolean))rows.push(row);row=[];}
    }else value+=c;
  }
  if(quoted)throw incomplete();
  row.push(value.trim());if(row.some(Boolean))rows.push(row);
  const header=(rows.shift()||[]).map(x=>x.toLowerCase());
  if(!["title","authors","year"].every(k=>header.includes(k))||!rows.length)throw incomplete();
  return rows.map(cells=>{
    const get=k=>cells[header.indexOf(k)]||"";
    const title=get("title"),year=get("year");
    const authors=get("authors").split(";").map(n=>n.trim().replace(/^([^,]+),\s*(.+)$/,"$2 $1")).filter(Boolean).join(", ");
    if(!title||!authors||!/^\d{4}$/.test(year))throw incomplete();
    return {title,year,authors,journal:get("publication"),volume:get("volume"),pages:get("pages"),doi:get("doi").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,"")};
  });
}
const key=s=>String(s||"").normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
export function mergePublications(portfolio,records){
  const papers=portfolio.papers;
  let added=0,updated=0;
  for(const r of records){
    const match=papers.find(p=>(r.scholarId && p.scholarId===r.scholarId)||(r.doi && p.doi?.toLowerCase()===r.doi.toLowerCase())||key(p.title)===key(r.title));
    if(match){
      let changed=false;
      for(const field of ["scholarId","doi","journal","volume","pages","year"]){
        if(r[field] && (!match[field] || field==="year") && match[field]!==r[field]){match[field]=r[field];changed=true;}
      }
      if(r.scholarId && match.scholarId===r.scholarId && key(match.title)!==key(r.title)){match.title=r.title;changed=true;}
      if(changed)updated++;
      continue;
    }
    const source=new URL(r.scholarId?"/citations":"/scholar",origin);
    source.search=r.scholarId?new URLSearchParams({view_op:"view_citation",user:author,citation_for_view:r.scholarId}):new URLSearchParams({q:r.title});
    const id="scholar-"+createHash("sha256").update(r.scholarId||key(r.title)).digest("hex").slice(0,16);
    papers.push({...r,id,topic:"unassigned",kind:"Publication",figures:[],source:r.doi?"https://doi.org/"+r.doi:source.href});
    added++;
  }
  return {added,updated,matched:records.length,total:papers.length};
}
