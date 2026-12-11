import {readFile} from "node:fs/promises";
import {join} from "node:path";
const required=["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ADMIN_GITHUB_TOKEN","ADMIN_OWNER_EMAIL"];
for(const key of required)if(!process.env[key]?.trim())throw Error("Missing repository Actions secret: "+key);
const account=process.env.CLOUDFLARE_ACCOUNT_ID.trim(),token=process.env.CLOUDFLARE_API_TOKEN.trim(),githubToken=process.env.ADMIN_GITHUB_TOKEN.trim(),email=process.env.ADMIN_OWNER_EMAIL.trim().toLowerCase();
const repo="CauchyChen-HT/cauchychen-ht.github.io",name="ke-chen-admin-3d9141e8e106",collector="ke-chen-visits-3d9141e8e106",subdomain="chencauchy0";
if(!/^[a-f0-9]{32}$/.test(account)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Check account ID and administrator email");
async function gh(path){
  const r=await fetch("https://api.github.com"+path,{headers:{Authorization:"Bearer "+githubToken,Accept:"application/vnd.github+json","User-Agent":"Ke-Chen-Admin-Deploy"},redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("GitHub credential verification failed: "+r.status);return r.json();
}
if((await gh("/user")).id!==214986899||!(await gh("/repos/"+repo)).permissions?.push)throw Error("GitHub token must belong to the repository owner and have Contents write access");
async function api(path,method="GET",payload){
  const headers={Authorization:"Bearer "+token};
  if(payload&&!(payload instanceof FormData))headers["Content-Type"]="application/json";
  const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+path,{method,headers,body:payload instanceof FormData?payload:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(30000)});
  const result=await r.json();if(!r.ok||!result.success)throw Error("Cloudflare request failed: "+method+" "+path.split("?")[0]+" (HTTP "+r.status+")");return result.result;
}
if((await api("/workers/subdomain")).subdomain!==subdomain)throw Error("This is not the Cloudflare account hosting the existing collector");
const databases=await api("/d1/database?name="+encodeURIComponent(collector));
const database=databases.find(item=>item.name===collector);
if(!database?.uuid)throw Error("Existing visit database not found; no new database will be created");
const assets={};
for(const [route,file,type] of [["/","index.html","text/html"],["/app.js","app.js","text/javascript"],["/dashboard.js","dashboard.js","text/javascript"],["/style.css","style.css","text/css"]]){
  const source=file==="style.css"||file==="dashboard.js"?"admin":"cloud-admin";
  assets[route]={body:await readFile(join(source,file),"utf8"),type:type+"; charset=utf-8"};
}
const form=new FormData();
form.set("metadata",JSON.stringify({main_module:"worker.mjs",compatibility_date:"2026-11-02",compatibility_flags:["nodejs_compat"],bindings:[{name:"VISITS",type:"d1",id:database.uuid},{name:"GITHUB_TOKEN",type:"secret_text",text:githubToken},{name:"ADMIN_EMAIL",type:"secret_text",text:email}],observability:{enabled:false}}));
for(const [file,source] of [["worker.mjs",await readFile("cloud-admin/worker.mjs")],["scholar.mjs",await readFile("admin/scholar.mjs")],["ui.mjs","export const ui = "+JSON.stringify(assets)+";"]])form.set(file,new Blob([source],{type:"application/javascript+module"}),file);
const script="/workers/scripts/"+name;
await api(script,"PUT",form);
await api(script+"/subdomain","POST",{enabled:true,previews_enabled:false});
console.log("Cloud admin deployed. Access is mandatory: without verified Access identity the Worker returns 403.");
console.log("Cloudflare Workers & Pages > "+name+" > Access: protect this Worker only, all traffic; allow exactly the configured administrator email.");
console.log("Then sign in at https://"+name+"."+subdomain+".workers.dev/ and verify the dashboard before activating the homepage entry.");
