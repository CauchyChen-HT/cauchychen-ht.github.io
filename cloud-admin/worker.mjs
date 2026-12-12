import {readScholar,readCSV,mergePublications} from "../admin/scholar.mjs";
import {ui} from "./ui.mjs";
import {configured, finishLogin, logoutCookie, session, startLogin} from "./auth.mjs";
export const REPO="CauchyChen-HT/cauchychen-ht.github.io";
export const ORIGIN="https://ke-chen-admin-3d9141e8e106.chencauchy0.workers.dev";
export const COLLECTOR="https://ke-chen-visits-3d9141e8e106.chencauchy0.workers.dev/visit";
const rest="/repos/"+REPO;
const names=["portfolio","experience","patents"];
const fail=(status,message)=>Object.assign(new Error(message),{status});
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://cauchychen-ht.github.io; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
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
function profileURL(value){
  if(value===undefined||value==="")return true;
  if(!text(value)||!/^https:\/\/[^/?#@\\]+(?:[/?#]|$)/i.test(value)||/[\s\\\x00-\x1f\x7f]/.test(value))return false;
  try{
    const target=new URL(value);
    return target.protocol==="https:"&&!!target.hostname&&!target.username&&!target.password;
  }catch{return false;}
}
export function validateDocuments(d,previous,paths){
  valid(obj(d)&&obj(d.portfolio)&&Array.isArray(d.experience)&&Array.isArray(d.patents));
  const p=d.portfolio;
  valid(obj(p.profile)&&text(p.profile.name,true)&&https(p.profile.scholar));
  for(const k of ["role","affiliation","location","intro","email","background","orcid"])valid(text(p.profile[k]),"个人资料缺少字段："+k);
  if(p.avatarJpeg!==undefined){
    valid(!p.profile.avatar && text(p.avatarJpeg) && p.avatarJpeg.length<=180000 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(p.avatarJpeg),"头像须为单张压缩的 JPEG 图片");
    let image;
    try{image=atob(p.avatarJpeg);}catch{throw fail(422,"头像内容无效");}
    valid(image.length>=100 && image.endsWith("\xff\xd9"),"头像文件不完整");
  }
  valid(profileURL(p.profile.github),"GitHub 链接须为不含账号密码的完整 HTTPS 地址");
  valid(profileURL(p.profile.avatar),"头像链接须为不含账号密码的完整 HTTPS 地址");
  valid(p.profile.chineseName===undefined||text(p.profile.chineseName),"中文姓名须为文本");
  valid(p.profile.discipline===undefined||text(p.profile.discipline),"学科方向须为文本");
  valid(p.heatAutoplay===undefined||typeof p.heatAutoplay==="boolean","热扩散模型自动播放设置须为布尔值");
  valid(p.heatSpeed===undefined||[0.5,0.75,1,1.25,1.5,2].includes(p.heatSpeed),"热扩散模型播放速度无效，请选择列表中的倍速");
  valid(p.heatAutoRotate===undefined||typeof p.heatAutoRotate==="boolean","热扩散模型自动旋转设置须为布尔值");
  valid(p.heatRotationPeriod===undefined||[120,90,60,45,30].includes(p.heatRotationPeriod),"热扩散模型旋转速度无效，请选择列表中的每圈用时");
  valid(p.heatCaption===undefined||(text(p.heatCaption)&&p.heatCaption.length<=180),"模型图注须为不超过 180 字的文本");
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
    valid(t.art===undefined||["boiling","exchanger","lattice","none"].includes(t.art),"研究方向插图选项无效");
    valid(t.home===undefined||t.home==="yes"||t.home==="no","研究方向首页显示选项无效");
    topics.add(t.id);figures(t.figures??[]);
  }
  for(const item of p.papers){
    valid(obj(item)&&text(item.id,true)&&/^[a-z0-9-]+$/.test(item.id)&&!ids.has(item.id)&&text(item.title,true)&&text(item.authors,true)&&text(item.year)&&/^\d{4}$/.test(item.year),"论文的 ID、标题、作者或年份无效");
    valid(item.topic==="unassigned"||topics.has(item.topic),"论文研究方向不存在");
    valid(https(item.source||"https://doi.org/"+item.doi)&&(item.source||text(item.doi,true)),"论文链接或 DOI 无效");
    ids.add(item.id);figures(item.figures);
  }
  if(p.featured!==undefined&&p.featured!=="auto"){
    valid(Array.isArray(p.featured)&&p.featured.length<=3,"首页代表作请选择自动模式或最多三篇论文");
    valid(new Set(p.featured).size===p.featured.length,"首页代表作不可重复");
    for(const id of p.featured)valid(ids.has(id),"首页代表作含不存在的论文");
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
export default {async fetch(req,env){
  const u=new URL(req.url);
  try{
    if(u.origin!==ORIGIN)throw fail(403,"访问地址无效");
    if(!configured(env)||!env.GITHUB_TOKEN)throw fail(503,"管理台登录配置不完整");
    if(req.method==="GET"&&u.pathname==="/auth/login")return await startLogin(env,ORIGIN,headers);
    if(req.method==="GET"&&u.pathname==="/auth/callback")return await finishLogin(req,env,ORIGIN,headers);
    const serveAsset=asset=>new Response(asset.body,{headers:{...headers,"Content-Type":asset.type}});
    if(req.method==="GET"&&u.pathname==="/style.css"&&ui["/style.css"])return serveAsset(ui["/style.css"]);
    const identity=await session(req,env);
    if(!identity&&req.method==="GET"&&u.pathname==="/"&&ui["/login"]){
      const messages=new Map([
        ["callback","本次登录请求已失效，请在同一浏览器标签页重新登录。"],
        ["google-declined","Google 登录未完成。请重新选择管理员账号。"],
        ["invalid_client","Google 未接受管理台的客户端凭据（invalid_client）。"],
        ["invalid_grant","Google 未接受本次授权码（invalid_grant）。请重新登录。"],
        ["unauthorized_client","Google 未授权此客户端完成登录（unauthorized_client）。"],
        ["exchange","管理台暂时无法与 Google 交换登录凭据。"],
        ["identity","管理台无法确认 Google 身份。请使用指定的管理员账号。"],
        ["session","管理台暂时无法创建登录会话。"]
      ]);
      const message=u.searchParams.get("login")==="denied"?(messages.get(u.searchParams.get("reason"))??"登录未完成，请重试。"):"";
      return serveAsset({...ui["/login"],body:ui["/login"].body.replace("<!-- LOGIN_STATUS -->",message)});
    }
    if(!identity)throw fail(401,"请使用 Google 账号登录");
    if(u.pathname==="/login")throw fail(404,"地址不存在");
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
      if(route==="/api/ready")return json({service:"ke-chen-cloud-admin",ready:true,commit:env.DEPLOYED_COMMIT??null});
    }else{
      if(route==="/api/logout")return Response.json({ok:true},{headers:{...headers,"Set-Cookie":logoutCookie()}});
      if(route==="/api/publish"){const input=await body(req);return json(await publish(env,await fresh(env,input.base),input.documents));}
      if(route==="/api/scholar/sync"||route==="/api/scholar/import"){
        const input=await body(req),current=await fresh(env,input.base);
        const records=route.endsWith("/sync")?await readScholar():readCSV(input.csv);
        const documents=structuredClone(current.documents),changes=mergePublications(documents.portfolio,records);
        return json({...changes,...await publish(env,current,documents)});
      }
      if(route==="/api/collector/check"){await statistics(env,7);return json({url:COLLECTOR,verified:true});}
    }
    throw fail(404,"地址不存在");
  }catch(e){return json({error:e.status?e.message:e instanceof SyntaxError?"JSON 格式不正确":"请求未完成，请检查服务配置或网络连接"},e.status||(e instanceof SyntaxError?400:500));}
}};
