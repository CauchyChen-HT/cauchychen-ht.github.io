import {readScholar, readCSV, mergePublications} from "./scholar.mjs";
import {visitorAddress, locationDatabase} from "./visitor-location.mjs";
import {cloudConfig, isEdgeEndpoint, verifyEdge, installCloud, combinedStats} from "./cloud-analytics.mjs";
import http from "node:http";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { readFile, writeFile, mkdtemp, cp, rm, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const repo = "CauchyChen-HT/cauchychen-ht.github.io";
const ownerId = 214986899;
const publicOrigin = "https://cauchychen-ht.github.io";
const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.ADMIN_PORT || 4181);
const origin = "http://127.0.0.1:" + port;
const inCloud = process.env.CODESPACES === "true";
const savedWorkspace = JSON.parse(await readFile(join(root, "data/portfolio.json"), "utf8")).adminWorkspace || "";
const workspaceName = process.env.CODESPACE_NAME || savedWorkspace;
const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || "app.github.dev";
const cloudHost = inCloud ? workspaceName + "-" + port + "." + forwardingDomain : "";
const publicAdminOrigin = inCloud ? "https://" + cloudHost : origin;
const cookieOptions = "; Path=/; HttpOnly; SameSite=Strict" + (inCloud ? "; Secure" : "");
const verifier = process.env.HOMEPAGE_ADMIN_VERIFIER || "";
delete process.env.HOMEPAGE_ADMIN_VERIFIER;
const derive = promisify(scrypt);
let attempts = 0;
let windowEnd = 0;
async function verifyPassword(password) {
  if (!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(verifier)) throw fail(503,"请在已配置密码的 GitHub 云端管理台登录");
  if (Date.now() >= windowEnd) {attempts=0;windowEnd=Date.now()+5*60000;}
  if (attempts >= 8) throw fail(429,"尝试次数过多，请在五分钟后再试");
  attempts++;
  if (typeof password!=="string" || password.length===0 || password.length>256) throw fail(401,"管理员密码不正确");
  const [salt,digest]=verifier.split(":");
  const actual=await derive(password,Buffer.from(salt,"hex"),32);
  if (!timingSafeEqual(actual,Buffer.from(digest,"hex"))) throw fail(401,"管理员密码不正确");
  attempts=0;
}
const dataFiles = ["portfolio", "experience", "patents"];
const sessionStore = new Map();
const statsDir = process.env.STATS_DIR || join(homedir(), ".ke-chen-homepage");
await mkdir(statsDir, {recursive:true, mode:0o700});
const db = new DatabaseSync(join(statsDir, "views.sqlite"));
db.exec("CREATE TABLE IF NOT EXISTS views(day TEXT NOT NULL,path TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(day,path))");
db.exec(`CREATE TABLE IF NOT EXISTS page_events (
  visited_at TEXT NOT NULL, path TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS page_events_time ON page_events(visited_at);`);
if (!db.prepare("PRAGMA table_info(page_events)").all().some(column => column.name === "ip")) {
  db.exec("ALTER TABLE page_events ADD COLUMN ip TEXT");
}
const loadLocations = locationDatabase(join(statsDir,"geo"));
const recordEvent = db.prepare("INSERT INTO page_events(visited_at,path,ip) VALUES(?,?,?)");
const countView = db.prepare("INSERT INTO views VALUES(?,?,1) ON CONFLICT(day,path) DO UPDATE SET n=n+1");
function clean() {
  db.exec("DELETE FROM views WHERE day < date('now','-29 days')");
  db.exec("DELETE FROM page_events WHERE visited_at < date('now','-29 days')");
  for (const [key,s] of sessionStore) if (s.until <= Date.now()) sessionStore.delete(key);
}
clean();
setInterval(clean, 3600000).unref();
const fail = (status, message) => Object.assign(new Error(message), {status});
async function body(req, limit) {
  let bytes=0;
  const chunks=[];
  for await (const chunk of req) {
    bytes+=chunk.length;
    if (bytes>limit) throw fail(413,"内容超过大小限制");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function send(res,status,value) {
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});
  res.end(JSON.stringify(value));
}
async function github(token,path,options={}) {
  const response=await fetch("https://api.github.com"+path,{
    method:options.method||"GET",headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","User-Agent":"Ke-Chen-Homepage","Content-Type":"application/json"},
    body:options.body===undefined?undefined:JSON.stringify(options.body),signal:AbortSignal.timeout(30000)
  });
  if(!response.ok) throw fail(response.status===401?401:response.status===403?403:502,"GitHub 请求失败 ("+response.status+")");
  return response.json();
}
const rest="/repos/"+repo;
async function head(token) { return (await github(token,rest+"/git/ref/heads/main")).object.sha; }
async function content(token,name,ref) {
  const file=await github(token,rest+"/contents/data/"+name+".json?ref="+ref);
  return JSON.parse(Buffer.from(file.content,"base64").toString("utf8"));
}
async function snapshot(token) {
  const base=await head(token);
  const entries=await Promise.all(dataFiles.map(async name=>[name,await content(token,name,base)]));
  return {base,documents:Object.fromEntries(entries)};
}
function validate(d) {
  if (!d || !Array.isArray(d.experience) || !Array.isArray(d.patents) || !d.portfolio?.profile?.name || !Array.isArray(d.portfolio.papers) || !Array.isArray(d.portfolio.topics)) throw fail(422,"资料结构不完整");
  const ids=new Set();
  for(const t of d.portfolio.topics) if(!/^[a-z0-9-]+$/.test(t.id)) throw fail(422,"研究方向 ID 只能使用小写字母、数字和连字符");
  for(const p of d.portfolio.papers) {
    if(typeof p.id!=="string" || !/^[a-z0-9-]+$/.test(p.id) || ids.has(p.id) || !p.title || !p.authors || !Array.isArray(p.figures) || !/^\d{4}$/.test(p.year)) throw fail(422,"请检查论文的 ID、标题、作者、年份和配图");
    ids.add(p.id);
  }
  if(d.portfolio.collectorUrl && !/^https:\/\/[^?#]+\/visit$/.test(d.portfolio.collectorUrl)) throw fail(422,"统计地址应为 HTTPS 地址并以 /visit 结尾");
}
async function publish(s,input) {
  validate(input.documents);
  if(!/^[0-9a-f]{40}$/.test(input.base) || input.base!==s.base || await head(s.token)!==input.base) throw fail(409,"仓库已有更新，请复制未保存的修改后重新载入");
  if(dataFiles.every(name=>JSON.stringify(input.documents[name])===JSON.stringify(s.documents[name])))return {sha:s.base,unchanged:true};
  const builder=await readFile(join(root,"build.mjs"));
  const remoteBuilder=await github(s.token,rest+"/contents/build.mjs?ref="+input.base);
  const sha=createHash("sha1").update("blob "+builder.length+"\0").update(builder).digest("hex");
  if(remoteBuilder.sha!==sha && builder.toString().replace(/\r\n/g,"\n")!==Buffer.from(remoteBuilder.content,"base64").toString().replace(/\r\n/g,"\n")) throw fail(409,"网站生成器已更新，请下载最新版管理台");
  const temp=await mkdtemp(join(tmpdir(),"ke-home-"));
  try {
    for (const name of ["theme","figures"]) await cp(join(root,name),join(temp,name),{recursive:true});
    await writeFile(join(temp,"build.mjs"),builder);
    await mkdir(join(temp,"data"));
    const additions=[];
    for(const name of dataFiles) {
      const serialized=JSON.stringify(input.documents[name],null,2)+"\n";
      await writeFile(join(temp,"data",name+".json"),serialized);
      if(JSON.stringify(s.documents[name])!==JSON.stringify(input.documents[name])) additions.push({path:"data/"+name+".json",contents:Buffer.from(serialized).toString("base64")});
    }
    if(!additions.length) return {sha:s.base,unchanged:true};
    try { execFileSync(process.execPath,[join(temp,"build.mjs")],{timeout:15000,stdio:"pipe"}); }
    catch { throw fail(422,"生成失败，请检查链接、论文配图、研究方向和必填字段"); }
    const remoteTree=await github(s.token,rest+"/git/trees/"+input.base+"?recursive=1");
    if(remoteTree.truncated) throw fail(502,"无法读取完整仓库目录");
    const previous=new Map(remoteTree.tree.map(x=>[x.path,x.sha]));
    const generated=await readdir(join(temp,"public"),{recursive:true,withFileTypes:true});
    const newPages=new Set();
    for(const entry of generated.filter(e=>e.isFile() && e.name.endsWith(".html"))) {
      const path=(entry.parentPath.endsWith("papers")?"papers/":"")+entry.name;
      newPages.add(path);
      const bytes=await readFile(join(entry.parentPath,entry.name));
      if(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")!==previous.get(path)) additions.push({path,contents:bytes.toString("base64")});
    }
    const obsolete=s.documents.portfolio.papers.map(p=>"papers/"+p.id+".html").concat("privacy.html");
    const deletions=obsolete.filter(path=>previous.has(path)&&!newPages.has(path)).map(path=>({path}));
    const query="mutation($input:CreateCommitOnBranchInput!){createCommitOnBranch(input:$input){commit{oid}}}";
    const result=await github(s.token,"/graphql",{method:"POST",body:{query,variables:{input:{branch:{repositoryNameWithOwner:repo,branchName:"main"},expectedHeadOid:input.base,message:{headline:"Update academic homepage from private editor"},fileChanges:{additions,deletions}}}}});
    if(!result.data?.createCommitOnBranch?.commit) throw fail(409,"GitHub 未接受提交，请检查令牌的 Contents 写权限，并重新载入最新版本");
    s.base=result.data.createCommitOnBranch.commit.oid;
    s.documents=input.documents;
    return {sha:s.base};
  } finally { await rm(temp,{recursive:true,force:true}); }
}

// A same-origin page can read this value even when the forwarding proxy rewrites Origin.
const formToken = randomBytes(32).toString("hex");
const admin=http.createServer(async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const allowedHosts = inCloud ? [cloudHost, "localhost:"+port, "127.0.0.1:"+port] : ["127.0.0.1:"+port];
    if(!allowedHosts.includes(req.headers.host)) throw fail(403,"管理台地址无效");
    const path=req.url;
    if (req.method==="GET" && path==="/api/ready") {
      if (req.headers.origin === publicOrigin) {
        res.setHeader("Access-Control-Allow-Origin", publicOrigin);
        res.setHeader("Access-Control-Allow-Credentials","true");
        res.setHeader("Vary","Origin");
      }
      return send(res,200,{service:"ke-chen-admin",ready:true});
    }
    if(req.method==="GET" && path==="/api/form-token") return send(res,200,{token:formToken});
    if(req.method==="GET" && ["/","/app.js","/dashboard.js","/style.css"].includes(path)){
      const filename={"/":"index.html","/dashboard.js":"dashboard.js","/app.js":"app.js","/style.css":"style.css"}[path];
      const type={"/":"text/html","/dashboard.js":"text/javascript","/app.js":"text/javascript","/style.css":"text/css"}[path];
      res.setHeader("Content-Type",type+"; charset=utf-8");
      return res.end(await readFile(join(root,"admin",filename)));
    }
    if (req.method === "POST") {
      const mediaType = (req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (mediaType !== "application/json") throw fail(415, "管理请求需要 JSON 格式，请刷新管理台");
      if (req.headers.origin !== publicAdminOrigin && req.headers["x-form-token"] !== formToken)
        throw fail(403, "登录页已过期，请刷新页面后重试");
    }
    const key=(req.headers.cookie||"").match(/(?:^|; )kc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if(path==="/api/login" && req.method==="POST") {
      const {password}=JSON.parse(await body(req,2048));
      await verifyPassword(password);
      const token=process.env.GITHUB_TOKEN;
      if(!token) throw fail(503,"请从 GitHub 云端入口打开管理台");
      const user=await github(token,"/user");
      if(user.id!==ownerId || !(await github(token,rest)).permissions?.push) throw fail(403,"仅仓库所有者可以登录");
      const id=randomBytes(32).toString("hex");
      sessionStore.set(id,{token,until:Date.now()+4*3600000});
      res.setHeader("Set-Cookie","kc_session="+id+cookieOptions+"; Max-Age=14400");
      return send(res,200,{login:user.login});
    }
    const s=sessionStore.get(key);
    if(!s || s.until<=Date.now()) throw fail(401,"请登录");
    if(path==="/api/logout" && req.method==="POST") {
      sessionStore.delete(key);
      res.setHeader("Set-Cookie","kc_session="+cookieOptions+"; Max-Age=0");
      return send(res,200,{ok:true});
    }
    if(path==="/api/site" && req.method==="GET"){
      const result=await snapshot(s.token);
      Object.assign(s,result);
      return send(res,200,result);
    }
    if(path==="/api/publish" && req.method==="POST") return send(res,200,await publish(s,JSON.parse(await body(req,1024*1024))));
    if((path==="/api/scholar/sync" || path==="/api/scholar/import") && req.method==="POST"){
      const input=JSON.parse(await body(req,1024*1024));
      if(!s.base || input.base!==s.base)throw fail(409,"请重新载入主页后再同步。");
      if(s.syncing)throw fail(409,"正在同步，请稍候。");
      s.syncing=true;
      try{
        const records=path.endsWith("/sync")?await readScholar():readCSV(input.csv);
        const documents=structuredClone(s.documents);
        const changes=mergePublications(documents.portfolio,records);
        const result=await publish(s,{base:input.base,documents});
        return send(res,200,{...changes,...result});
      }finally{s.syncing=false;}
    }
    if(path==="/api/workspace/bind" && req.method==="POST"){
      const name=workspaceName;
      if(!inCloud || !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(name) || forwardingDomain!=="app.github.dev") throw fail(422,"请在 GitHub 云端管理台中进行绑定。");
      const input=JSON.parse(await body(req,256));
      if(!s.documents || !s.base || input.base!==s.base) throw fail(409,"请重新载入管理台后再绑定。");
      const documents=structuredClone(s.documents);
      documents.portfolio.adminWorkspace=name;
      return send(res,200,await publish(s,{base:input.base,documents}));
    }
    if(path==="/api/collector/cloud" && req.method==="POST"){
      const {account,token,base}=JSON.parse(await body(req,2048));
      if(!s.documents || !s.base || base!==s.base) throw fail(409,"请重新载入管理台。");
      const url=await installCloud(statsDir,account,token);
      const documents=structuredClone(s.documents);
      documents.portfolio.collectorUrl=url;
      return send(res,200,await publish(s,{base,documents}));
    }
    if(path==="/api/collector/check" && req.method==="POST"){
      if(!inCloud)throw fail(422,"请在 GitHub Codespaces 中使用此按钮。");
      const config=await cloudConfig(statsDir);
      if(config?.origin){await verifyEdge(config);return send(res,200,{url:config.origin+"/visit"});}
      if(isEdgeEndpoint(s.documents?.portfolio.collectorUrl)) throw fail(422,"请先重新连接 Cloudflare 账户。");
      const host=workspaceName+"-4182."+forwardingDomain;
      const endpoint="https://"+host;
      let ok=false;
      try{const r=await fetch(endpoint+"/health",{redirect:"manual",signal:AbortSignal.timeout(6000)});ok=r.ok && (await r.json()).collector==="ke-chen-pageviews-v1";}catch{}
      if(!ok)throw fail(422,"请在 Codespaces 的 Ports 中转发 4182，并仅将 4182 设为 Public，再重试。管理端口 4181 应保持 Private。");
      return send(res,200,{url:endpoint+"/visit"});
    }
    const queryUrl=new URL(path,origin);
    if(queryUrl.pathname==="/api/stats" && req.method==="GET") {
      clean();
      const days=queryUrl.searchParams.get("days")==="7"?7:30;
      const cutoff="-"+(days-1)+" days";
      const recent=db.prepare("SELECT visited_at AS time,path,ip FROM page_events WHERE visited_at>=date('now',?) ORDER BY visited_at DESC,rowid DESC LIMIT 100").all(cutoff);
      const geo = await loadLocations();
      const counts = new Map();
      const places = new Map();
      const byAddress = db.prepare("SELECT ip,COUNT(*) AS views FROM page_events WHERE visited_at>=date('now',?) AND ip IS NOT NULL GROUP BY ip").all(cutoff);
      for (const row of byAddress) {
        const place = geo.lookup(row.ip);
        places.set(row.ip, place);
        if (place.country) counts.set(place.country,(counts.get(place.country)||0)+row.views);
      }
      const countries = [...counts].map(([country,views])=>({country,views})).sort((a,b)=>b.views-a.views || a.country.localeCompare(b.country));
      const local={days,geoReady:geo.ready,countries,recent:recent.map(row=>({...row,...places.get(row.ip)})),today:new Date().toISOString().slice(0,10),daily:db.prepare("SELECT day,sum(n) AS views FROM views WHERE day>=date('now',?) GROUP BY day ORDER BY day DESC").all(cutoff),pages:db.prepare("SELECT path,sum(n) AS views FROM views WHERE day>=date('now',?) GROUP BY path ORDER BY views DESC,path").all(cutoff)};
      return send(res,200,await combinedStats(statsDir,local,s.documents?.portfolio.collectorUrl));
    }
    throw fail(404,"地址不存在");
  } catch(e){send(res,e.status || (e instanceof SyntaxError ? 400 : 500),{error:e.status?e.message:"请求未完成，请检查输入或网络连接"});}
});
const collector=http.createServer(async(req,res)=>{
  try {
    if(req.url==="/health" && req.method==="GET")return send(res,200,{collector:"ke-chen-pageviews-v1"});
    if(req.url!=="/visit" || req.method!=="POST" || req.headers.origin!==publicOrigin) return send(res,403,{});
    if(req.headers.dnt==="1" || req.headers["sec-gpc"]==="1") {res.writeHead(204);return res.end();}
    const path=await body(req,256);
    if(!/^\/(?:index\.html|research\.html|experience\.html|publications\.html|privacy\.html|papers\/[a-z0-9-]{1,100}\.html)?$/.test(path)) return send(res,400,{});
    const now = new Date().toISOString();
    const page = path === "/index.html" ? "/" : path;
    db.exec("BEGIN");
    try {
      countView.run(now.slice(0,10),page);
      recordEvent.run(now,page,visitorAddress(req,inCloud));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.writeHead(204,{"Access-Control-Allow-Origin":publicOrigin,Vary:"Origin"});res.end();
  } catch(e){send(res,e.status||500,{});}
});
admin.listen(port,"127.0.0.1",()=>{
  console.log("Admin: "+origin);
  if(process.platform==="win32" && process.argv.includes("--open")) spawn("rundll32.exe",["url.dll,FileProtocolHandler",origin],{windowsHide:true,stdio:"ignore"}).unref();
});
collector.listen(Number(process.env.COLLECTOR_PORT||4182),"127.0.0.1",()=>console.log("Local statistics collector ready"));
