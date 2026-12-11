import {readScholar,readCSV,mergePublications} from "../admin/scholar.mjs";
import {ui} from "./ui.mjs";
export const REPO="CauchyChen-HT/cauchychen-ht.github.io";
export const ORIGIN="https://ke-chen-admin-3d9141e8e106.chencauchy0.workers.dev";
export const COLLECTOR="https://ke-chen-visits-3d9141e8e106.chencauchy0.workers.dev/visit";
const rest="/repos/"+REPO;
const names=["portfolio","experience","patents"];
const fail=(status,message)=>Object.assign(new Error(message),{status});
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(value,status=200)=>Response.json(value,{status,headers});
function encode(text){
  const bytes=new TextEncoder().encode(text);let out="";
  for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(out);
}
const decode=text=>new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g,"")),c=>c.charCodeAt(0)));
async function body(req,limit=1024*1024){
  if(!req.body)throw fail(400,"缺少请求内容");
  const reader=req.body.getReader(),parts=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw fail(413,"请求内容过大");}parts.push(value);}
  const bytes=new Uint8Array(size);let pos=0;for(const part of parts){bytes.set(part,pos);pos+=part.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
const b64url=value=>Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")),c=>c.charCodeAt(0));
const jwtPart=value=>JSON.parse(new TextDecoder().decode(b64url(value)));
export async function verifyAccess(req,env){
  if(!env.ACCESS_TEAM_DOMAIN||!env.ACCESS_AUD)throw fail(503,"Cloudflare Access 配置不完整");
  const token=req.headers.get("Cf-Access-Jwt-Assertion"),parts=token?.split(".");
  if(parts?.length!==3)throw fail(403,"缺少 Cloudflare Access 身份令牌");
  let header,payload;try{header=jwtPart(parts[0]);payload=jwtPart(parts[1]);}catch{throw fail(403,"身份令牌格式无效");}
  if(header.alg!=="RS256"||typeof header.kid!=="string")throw fail(403,"身份令牌算法无效");
  const issuer=env.ACCESS_TEAM_DOMAIN.replace(/\/$/,"");
  const now=Math.floor(Date.now()/1000),aud=Array.isArray(payload.aud)?payload.aud:[payload.aud];
  if(payload.iss!==issuer||!aud.includes(env.ACCESS_AUD)||payload.type!=="app"||!Number.isFinite(payload.exp)||payload.exp<=now||Number.isFinite(payload.nbf)&&payload.nbf>now+30)throw fail(403,"身份令牌声明无效");
  let keys;try{const response=await fetch(issuer+"/cdn-cgi/access/certs",{redirect:"error",signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();keys=(await response.json()).keys;}catch{throw fail(503,"暂时无法核验 Cloudflare Access 签名");}
  const jwk=Array.isArray(keys)&&keys.find(key=>key.kid===header.kid&&key.kty==="RSA");
  if(!jwk)throw fail(403,"身份令牌签名密钥无效");
  let valid=false;try{const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64url(parts[2]),new TextEncoder().encode(parts[0]+"."+parts[1]));}catch{}
  if(!valid)throw fail(403,"身份令牌签名无效");
  return payload;
}
export async function owner(req,env,ctx){
  // The header is accepted only after cryptographic verification; raw identity headers are ignored.
  if(new URL(req.url).origin!==ORIGIN||!env.ADMIN_EMAIL||!env.GITHUB_TOKEN||!ctx?.access)throw fail(403,"管理台尚未授权，请启用 Cloudflare Access");
  const payload=await verifyAccess(req,env);
  let identity;try{identity=await ctx.access.getIdentity();}catch{throw fail(403,"身份验证失败");}
  const expected=env.ADMIN_EMAIL.trim().toLowerCase();
  if(typeof payload.email!=="string"||payload.email.toLowerCase()!==expected||typeof identity?.email!=="string"||identity.email.toLowerCase()!==expected||ctx.access.aud!==env.ACCESS_AUD)throw fail(403,"仅允许指定管理员访问");
}
async function github(env,path,method="GET",data){
  let response;
  try{response=await fetch("https://api.github.com"+path,{method,headers:{Authorization:"Bearer "+env.GITHUB_TOKEN,Accept:"application/vnd.github+json","User-Agent":"Ke-Chen-Cloud-Admin","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},redirect:"error",signal:AbortSignal.timeout(15000),body:data===undefined?undefined:JSON.stringify(data)});}
  catch{throw fail(502,"无法连接 GitHub");}
  if(!response.ok)throw fail(response.status===401||response.status===403?403:502,"GitHub 请求失败（"+response.status+"），请检查管理令牌权限");
  return response.json();
}
async function head(env){return (await github(env,rest+"/git/ref/heads/main")).object.sha;}
async function snapshot(env,base){
  base??=await head(env);
  const entries=await Promise.all(names.map(async name=>{
    const f=await github(env,rest+"/contents/data/"+name+".json?ref="+base);
    if(f.encoding!=="base64"||!f.content)throw fail(502,"无法读取主页资料");
    return [name,JSON.parse(decode(f.content))];
  }));
  return {base,documents:Object.fromEntries(entries)};
}
function requireBase(base){if(typeof base!=="string"||!/^[a-f0-9]{40}$/.test(base))throw fail(409,"请重新载入主页资料");}
async function fresh(env,base){requireBase(base);if(await head(env)!==base)throw fail(409,"仓库已有更新，请备份未保存修改后重新载入");return snapshot(env,base);}
const valid=(ok,message="资料结构不完整")=>{if(!ok)throw fail(422,message);};
const text=(value,required=false)=>typeof value==="string"&&(!required||value.trim().length>0);
const obj=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
function https(value){try{return text(value)&&new URL(value).protocol==="https:";}catch{return false;}}
export function validateDocuments(d,previous,paths){
  valid(obj(d)&&obj(d.portfolio)&&Array.isArray(d.experience)&&Array.isArray(d.patents));
  const p=d.portfolio;
  valid(obj(p.profile)&&text(p.profile.name,true)&&https(p.profile.scholar));
  for(const k of ["role","affiliation","location","intro","email","background","orcid"])valid(text(p.profile[k]),"个人资料缺少字段："+k);
  valid(p.collectorUrl===COLLECTOR&&p.collectorUrl===previous.portfolio.collectorUrl,"现有 Cloudflare 采集地址不可在编辑器中变更");
  valid(p.adminWorkspace===previous.portfolio.adminWorkspace,"不可通过资料编辑更改旧工作区绑定");
  valid(Array.isArray(p.topics)&&Array.isArray(p.papers)&&p.topics.length<=100&&p.papers.length<=1000);
  const topics=new Set(),ids=new Set();
  function figures(items){
    valid(Array.isArray(items),"配图结构无效");
    for(const f of items){
      valid(obj(f)&&text(f.src,true),"配图地址不能为空");
      if(f.src.startsWith("/assets/")){const name=f.src.split("/").pop();valid(paths.has("figures/"+name),"仓库中不存在配图："+name);}
      else valid(https(f.src),"配图地址必须使用 HTTPS");
      if(f.original)valid(https(f.original),"原图地址必须使用 HTTPS");
    }
  }
  for(const t of p.topics){
    valid(obj(t)&&text(t.id,true)&&/^[a-z0-9-]+$/.test(t.id)&&!topics.has(t.id)&&t.id!=="unassigned"&&text(t.name,true),"研究方向 ID 或名称无效");
    topics.add(t.id);figures(t.figures??[]);
  }
  for(const item of p.papers){
    valid(obj(item)&&text(item.id,true)&&/^[a-z0-9-]+$/.test(item.id)&&!ids.has(item.id)&&text(item.title,true)&&text(item.authors,true)&&text(item.year)&&/^\d{4}$/.test(item.year),"论文的 ID、标题、作者或年份无效");
    valid(item.topic==="unassigned"||topics.has(item.topic),"论文研究方向不存在");
    valid(https(item.source||"https://doi.org/"+item.doi)&&(item.source||text(item.doi,true)),"论文链接或 DOI 无效");
    ids.add(item.id);figures(item.figures);
  }
  for(const section of d.experience){valid(obj(section)&&text(section.heading,true)&&Array.isArray(section.items),"经历栏目结构不完整");for(const item of section.items)valid(obj(item)&&text(item.title,true),"经历条目缺少标题");}
  for(const item of d.patents)valid(obj(item)&&text(item.title,true)&&text(item.inventors,true)&&https(item.url),"专利条目缺少标题、发明人或 HTTPS 链接");
}
async function commit(env,base,additions,headline){
  const query="mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}";
  const result=await github(env,"/graphql","POST",{query,variables:{input:{branch:{repositoryNameWithOwner:REPO,branchName:"main"},expectedHeadOid:base,message:{headline},fileChanges:{additions}}}});
  const sha=result.data?.createCommitOnBranch?.commit?.oid;
  if(!sha)throw fail(409,"GitHub 未接受提交，请重新载入并检查 Contents 写权限");
  return {sha};
}
async function publish(env,current,documents){
  if(!obj(documents)||names.some(name=>documents[name]===undefined))throw fail(422,"资料结构不完整");
  const additions=names.filter(name=>JSON.stringify(documents[name])!==JSON.stringify(current.documents[name])).map(name=>({path:"data/"+name+".json",contents:encode(JSON.stringify(documents[name],null,2)+"\n")}));
  if(!additions.length)return {sha:current.base,unchanged:true};
  const c=await github(env,rest+"/git/commits/"+current.base);
  const tree=await github(env,rest+"/git/trees/"+c.tree.sha+"?recursive=1");
  if(tree.truncated||!Array.isArray(tree.tree))throw fail(502,"无法核对配图目录");
  validateDocuments(documents,current.documents,new Set(tree.tree.map(e=>e.path)));
  return commit(env,current.base,additions,"Update academic homepage from Cloudflare admin");
}
export async function statistics(env,days){
  if(!env.VISITS)throw fail(503,"未绑定现有访问统计数据库");
  const query=sql=>env.VISITS.prepare(sql).bind("-"+(days-1)+" days");
  const where=" WHERE visited_at >= date('now',?) ";
  const [daily,pages,countries,recent]=await env.VISITS.batch([
    query("SELECT substr(visited_at,1,10) AS day,COUNT(*) AS views FROM page_events"+where+"GROUP BY day ORDER BY day DESC"),
    query("SELECT path,COUNT(*) AS views FROM page_events"+where+"GROUP BY path ORDER BY views DESC,path LIMIT 50"),
    query("SELECT country,COUNT(*) AS views FROM page_events"+where+"AND country IS NOT NULL GROUP BY country ORDER BY views DESC,country"),
    query("SELECT visited_at AS time,path,ip,country,region FROM page_events"+where+"ORDER BY visited_at DESC,id DESC LIMIT 100")
  ]);
  return {days,today:new Date().toISOString().slice(0,10),cloud:true,geoReady:true,daily:daily.results,pages:pages.results,countries:countries.results,recent:recent.results};
}
async function activate(env,base){
  requireBase(base);if(await head(env)!==base)throw fail(409,"仓库已有更新，请重新载入");
  await statistics(env,7);
  const user=await github(env,"/user"),repository=await github(env,rest);
  if(user.id!==214986899||!repository.permissions?.push)throw fail(403,"GitHub 令牌必须属于仓库所有者并拥有写权限");
  return commit(env,base,[{path:"data/admin-service.json",contents:encode(JSON.stringify({url:ORIGIN+"/"},null,2)+"\n")}],"Activate verified Cloudflare administration entry");
}
export default {async fetch(req,env,ctx){
  const u=new URL(req.url);
  try{
    await owner(req,env,ctx);
    if(req.method==="GET"&&Object.hasOwn(ui,u.pathname))return new Response(ui[u.pathname].body,{headers:{...headers,"Content-Type":ui[u.pathname].type}});
    if(!u.pathname.startsWith("/api/"))throw fail(404,"地址不存在");
    if(req.method==="POST"){
      if(req.headers.get("Origin")!==ORIGIN)throw fail(403,"请求来源无效");
      if(req.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/json")throw fail(415,"仅接受 JSON 请求");
    }else if(req.method!=="GET")throw fail(405,"请求方法无效");
    const route=u.pathname;
    if(req.method==="GET"){
      if(route==="/api/site")return json(await snapshot(env));
      if(route==="/api/stats")return json(await statistics(env,u.searchParams.get("days")==="7"?7:30));
      if(route==="/api/ready")return json({service:"ke-chen-cloud-admin",ready:true});
    }else{
      if(route==="/api/publish"){const input=await body(req);return json(await publish(env,await fresh(env,input.base),input.documents));}
      if(route==="/api/scholar/sync"||route==="/api/scholar/import"){
        const input=await body(req),current=await fresh(env,input.base);
        const records=route.endsWith("/sync")?await readScholar():readCSV(input.csv);
        const documents=structuredClone(current.documents),changes=mergePublications(documents.portfolio,records);
        return json({...changes,...await publish(env,current,documents)});
      }
      if(route==="/api/collector/check"){await statistics(env,7);return json({url:COLLECTOR,verified:true});}
      if(route==="/api/activate"){const input=await body(req,2048);return json(await activate(env,input.base));}
    }
    throw fail(404,"地址不存在");
  }catch(e){return json({error:e.status?e.message:e instanceof SyntaxError?"JSON 格式不正确":"请求未完成，请检查服务配置或网络连接"},e.status||(e instanceof SyntaxError?400:500));}
}};
