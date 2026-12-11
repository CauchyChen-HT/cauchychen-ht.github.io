import {readFile} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {loadAssets} from "./assets.mjs";
const required=["CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ADMIN_GITHUB_TOKEN","ADMIN_OWNER_EMAIL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET"];
for(const key of required)if(!process.env[key]?.trim())throw Error("Missing repository Actions secret: "+key);
const account=process.env.CLOUDFLARE_ACCOUNT_ID.trim(),token=process.env.CLOUDFLARE_API_TOKEN.trim(),githubToken=process.env.ADMIN_GITHUB_TOKEN.trim(),email=process.env.ADMIN_OWNER_EMAIL.trim().toLowerCase();
const repo="CauchyChen-HT/cauchychen-ht.github.io",name="ke-chen-admin-3d9141e8e106",collector="ke-chen-visits-3d9141e8e106",subdomain="chencauchy0";
const hostname=name+"."+subdomain+".workers.dev";
const googleID=process.env.GOOGLE_CLIENT_ID.trim();
if(!/^[a-f0-9]{32}$/.test(account)||!/^[^\s@]+@gmail\.com$/.test(email)||!/^[-a-zA-Z0-9._]+\.apps\.googleusercontent\.com$/.test(googleID))throw Error("Check Cloudflare account ID, Google client ID and administrator Gmail address");
const assets=await loadAssets();
const modules=await Promise.all(["cloud-admin/worker.mjs","cloud-admin/auth.mjs","admin/scholar.mjs"].map(async file=>[file,await readFile(file)]));
async function gh(path){
  const r=await fetch("https://api.github.com"+path,{headers:{Authorization:"Bearer "+githubToken,Accept:"application/vnd.github+json","User-Agent":"Ke-Chen-Admin-Deploy"},redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("GitHub credential verification failed: "+r.status);return r.json();
}
if((await gh("/user")).id!==214986899||!(await gh("/repos/"+repo)).permissions?.push)throw Error("GitHub token must belong to the repository owner and have Contents write access");
async function api(path,method="GET",payload){
  const headers={Authorization:"Bearer "+token};
  if(payload&&!(payload instanceof FormData))headers["Content-Type"]="application/json";
  const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+path,{method,headers,body:payload instanceof FormData?payload:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(30000)});
  const result=await r.json();
  if(!r.ok||!result.success){
    const codes=(result.errors??[]).map(error=>error.code).filter(Number.isInteger).join(", ");
    throw Error(`Cloudflare request failed: ${method} ${path.split("?")[0]} (HTTP ${r.status}${codes?`, codes ${codes}`:""})`);
  }
  return result.result;
}
if((await api("/workers/subdomain")).subdomain!==subdomain)throw Error("This is not the Cloudflare account hosting the existing collector");
const databases=await api("/d1/database?name="+encodeURIComponent(collector));
const database=databases.find(item=>item.name===collector);
if(!database?.uuid)throw Error("Existing visit database not found; no new database will be created");
const form=new FormData();
form.set("metadata",JSON.stringify({
  main_module:"cloud-admin/worker.mjs",compatibility_date:"2026-11-02",
  // Enable fail-closed fetch redirects on this compatibility date for Google and GitHub credentials.
  compatibility_flags:["nodejs_compat","fetch_redirect_error"],
  bindings:[
    {name:"VISITS",type:"d1",id:database.uuid},
    {name:"GITHUB_TOKEN",type:"secret_text",text:githubToken},
    {name:"ADMIN_EMAIL",type:"secret_text",text:email},
    {name:"GOOGLE_CLIENT_ID",type:"plain_text",text:googleID},
    {name:"GOOGLE_CLIENT_SECRET",type:"secret_text",text:process.env.GOOGLE_CLIENT_SECRET.trim()},
    {name:"ADMIN_SESSION_KEY",type:"secret_text",text:randomBytes(32).toString("hex")},
    {name:"DEPLOYED_COMMIT",type:"plain_text",text:process.env.GITHUB_SHA??"local"}
  ],
  observability:{enabled:false}
}));
modules.push(["cloud-admin/ui.mjs","export const ui = "+JSON.stringify(assets)+";"]);
for(const [file,source] of modules)form.set(file,new Blob([source],{type:"application/javascript+module"}),file);
const script="/workers/scripts/"+name;
await api(script,"PUT",form);
await api(script+"/subdomain","POST",{enabled:true,previews_enabled:false});
console.log("Cloud admin uploaded with Google OpenID Connect and the existing visit database binding.");
console.log("Sign in at https://"+hostname+"/ and verify the dashboard before activating the homepage entry.");
