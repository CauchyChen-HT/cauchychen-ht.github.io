import { randomBytes } from "node:crypto";
import { readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const problem = (message,status=422) => Object.assign(new Error(message),{status});
const configPath = dir => join(dir,"cloud-analytics.json");
export async function cloudConfig(dir) {
  try { return JSON.parse(await readFile(configPath(dir),"utf8")); }
  catch (error) { if (error.code==="ENOENT") return null; throw error; }
}
export function isEdgeEndpoint(url) {
  return /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/visit$/.test(url || "");
}
async function edge(config,path,method="GET") {
  if (!isEdgeEndpoint(config.origin+"/visit")) throw problem("云端采集地址无效。");
  const response=await fetch(config.origin+path,{method,redirect:"error",headers:{Authorization:"Bearer "+config.secret},signal:AbortSignal.timeout(12000)});
  if (!response.ok) throw problem("云端统计服务响应 "+response.status+"。",502);
  return response.json();
}
export async function verifyEdge(config) {
  if (!(await edge(config,"/check","POST")).verified) throw problem("云端数据库写入校验未通过。",502);
  const data=await edge(config,"/stats?days=7");
  if (!Array.isArray(data.daily)) throw problem("云端统计读取校验未通过。",502);
}
function grouped(a,b,key) {
  const values=new Map();
  for (const row of [...a,...b]) values.set(row[key],(values.get(row[key]) || 0)+row.views);
  return [...values].map(([value,views])=>({[key]:value,views})).sort((x,y)=>y.views-x.views || x[key].localeCompare(y[key]));
}
export function mergeStats(local,remote) {
  return {...local,cloud:true,
    daily:grouped(local.daily,remote.daily,"day").sort((a,b)=>b.day.localeCompare(a.day)),
    pages:grouped(local.pages,remote.pages,"path").slice(0,50),
    countries:grouped(local.countries,remote.countries,"country"),
    recent:[...local.recent,...remote.recent].sort((a,b)=>b.time.localeCompare(a.time)).slice(0,100)};
}
export async function combinedStats(dir,local,published) {
  try {
    const config=await cloudConfig(dir);
    if (config?.origin) return mergeStats(local,await edge(config,"/stats?days="+local.days));
    if (isEdgeEndpoint(published)) throw problem("请重新连接云端账户。");
    return {...local,pages:local.pages.slice(0,50)};
  } catch {
    return {...local,pages:local.pages.slice(0,50),warning:"暂时无法读取 Cloudflare 数据。下方仅显示原工作区记录，云端采集状态请在统计设置中核验。"};
  }
}

let installing=false;
export async function installCloud(dir,account,token) {
  if (installing) throw problem("正在连接 Cloudflare，请稍候。",409);
  if (!/^[a-f0-9]{32}$/.test(account) || typeof token!=="string" || !/^[A-Za-z0-9_.-]{20,256}$/.test(token)) throw problem("请检查 Cloudflare 账户 ID 和部署令牌。");
  installing=true;
  try {
    const base="https://api.cloudflare.com/client/v4/accounts/"+account;
    async function api(path,method="GET",payload) {
      const headers={Authorization:"Bearer "+token};
      if (payload && !(payload instanceof FormData)) headers["Content-Type"]="application/json";
      const res=await fetch(base+path,{method,headers,body:payload instanceof FormData?payload:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(30000)});
      const result=await res.json();
      if (!res.ok || !result.success) throw problem("Cloudflare 请求未完成（"+res.status+"，"+path.split("?")[0]+"）。请核对账户权限及 Workers 子域名。");
      return result.result;
    }
    const sub=(await api("/workers/subdomain"))?.subdomain;
    if (!/^[a-z0-9-]+$/.test(sub||"")) throw problem("请先在 Cloudflare 的 Workers & Pages 中启用免费的 workers.dev 子域名。");
    let cfg=await cloudConfig(dir);
    if (cfg && cfg.account!==account) throw problem("已绑定其他 Cloudflare 账户，请核对账户 ID。",409);
    if (!cfg) {
      cfg={account,name:"ke-chen-visits-"+randomBytes(6).toString("hex"),secret:randomBytes(32).toString("hex")};
      await writeFile(configPath(dir),JSON.stringify(cfg),{flag:"wx",mode:0o600});
    }
    const list=await api("/d1/database?name="+cfg.name);
    const database=list.find(item=>item.name===cfg.name) || await api("/d1/database","POST",{name:cfg.name});
    const schema=await readFile(new URL("../collector/schema.sql",import.meta.url),"utf8");
    for (const sql of schema.split(";").map(value=>value.trim()).filter(Boolean)) {
      const result=await api("/d1/database/"+database.uuid+"/query","POST",{sql});
      if (!result[0]?.success) throw problem("Cloudflare 数据库初始化未完成。");
    }
    const script="/workers/scripts/"+cfg.name;
    const form=new FormData();
    form.set("metadata",JSON.stringify({main_module:"worker.mjs",compatibility_date:"2025-04-01",bindings:[
      {type:"d1",name:"DB",id:database.uuid},{type:"secret_text",name:"READ_TOKEN",text:cfg.secret}
    ],observability:{enabled:false}}));
    form.set("worker.mjs",new Blob([await readFile(new URL("../collector/worker.mjs",import.meta.url))],{type:"application/javascript+module"}),"worker.mjs");
    await api(script,"PUT",form);
    await api(script+"/schedules","PUT",[{cron:"0 0 * * *"}]);
    await api(script+"/subdomain","POST",{enabled:true,previews_enabled:false});
    const next={...cfg,origin:"https://"+cfg.name+"."+sub+".workers.dev"};
    for (let attempt=0;;attempt++) {
      try { await verifyEdge(next); break; }
      catch { if (attempt===5) throw problem("服务已部署，域名或数据库尚未就绪。稍后重新连接即可继续。",503); await delay(1500*(attempt+1)); }
    }
    const tmp=configPath(dir)+".tmp";
    await writeFile(tmp,JSON.stringify(next),{mode:0o600});
    await rename(tmp,configPath(dir));
    return next.origin+"/visit";
  } finally { installing=false; }
}
