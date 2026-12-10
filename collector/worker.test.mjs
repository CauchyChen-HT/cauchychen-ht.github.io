import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFile, mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import worker from "./worker.mjs";
import {mergeStats,installCloud,combinedStats} from "../admin/cloud-analytics.mjs";

function binding(db) {
  return {
    prepare(sql) {
      const stmt=(...args)=>({run:()=>db.prepare(sql).run(...args),all:()=>({results:db.prepare(sql).all(...args)})});
      return {...stmt(),bind:stmt};
    },
    batch(statements) {
      db.exec("BEGIN");
      try {const rows=statements.map(s=>s.all());db.exec("COMMIT");return rows;}
      catch(e){db.exec("ROLLBACK");throw e;}
    }
  };
}

test("records only eligible visits, restricts details, verifies storage, expires old rows and merges history",async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec(await readFile(new URL("./schema.sql",import.meta.url),"utf8"));
  const env={DB:binding(db),READ_TOKEN:"a".repeat(64)};
  const get=(path,init)=>worker.fetch(new Request("https://demo.example"+path,init),env);
  const headers={Origin:"https://cauchychen-ht.github.io","CF-Connecting-IP":"192.0.2.1"};
  const auth={Authorization:"Bearer "+env.READ_TOKEN};
  const visit=(path,extra={})=>get("/visit",{method:"POST",body:path,headers:{...headers,...extra}});
  assert.equal((await visit("/",{Origin:"https://example.org"})).status,403);
  assert.equal((await visit("/?track=x")).status,400);
  assert.equal((await visit("a".repeat(257))).status,413);
  assert.equal((await visit("/",{DNT:"1"})).status,204);
  assert.equal((await visit("/",{"Sec-GPC":"1"})).status,204);
  const req=new Request("https://demo.example/visit",{method:"POST",headers,body:"/index.html"});
  req.cf={country:"US",region:"California"};
  assert.equal((await worker.fetch(req,env)).status,204);
  assert.equal((await get("/stats")).status,401);
  assert.equal((await get("/check",{method:"POST"})).status,401);
  assert.equal((await (await get("/check",{method:"POST",headers:auth})).json()).verified,true);
  const add=db.prepare("INSERT INTO page_events(visited_at,path) VALUES(?,?)");
  for(const days of [10,31])add.run(new Date(Date.now()-days*86400000).toISOString(),"/research.html");
  async function stats(days){return (await get("/stats?days="+days,{headers:auth})).json();}
  const week=await stats(7);
  assert.deepEqual(week.pages,[{path:"/",views:1}]);
  assert.equal(week.recent[0].ip,"192.0.2.1");
  assert.equal(week.recent[0].region,"California");
  const month=await stats(30);
  assert.equal(month.recent.length,2);
  const merged=mergeStats(week,month);
  assert.deepEqual(merged.countries,[{country:"US",views:2}]);
  assert.deepEqual(merged.pages,[{path:"/",views:2},{path:"/research.html",views:1}]);
  await worker.scheduled(null,env);
  assert.equal(db.prepare("SELECT count(*) AS n FROM page_events").get().n,2);
  db.close();
});

test("deployment stores only a scoped read secret and verifies before cutover; transient outages are visible",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"ke-edge-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  let name,secret,offline=false;
  const token="test-only-deployment-token";
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    const path=new URL(url).pathname;
    const ok=result=>Response.json({success:true,result});
    if (new URL(url).hostname==="api.cloudflare.com"){
      assert.equal(options.headers.Authorization,"Bearer "+token);
      if(path.endsWith("/workers/subdomain"))return ok({subdomain:"demo"});
      if(path.endsWith("/d1/database")) {
        if(options.method==="GET") return ok(name?[{name,uuid:"db"}]:[]);
        name=JSON.parse(options.body).name;return ok({uuid:"db"});
      }
      if(path.endsWith("/query"))return ok([{success:true}]);
      if(path.endsWith("/"+name)){
        const metadata=JSON.parse(options.body.get("metadata"));
        assert.ok(options.body.get("worker.mjs"));
        secret=metadata.bindings.find(b=>b.name==="READ_TOKEN").text;
      }
      return ok({});
    }
    if(offline) throw Error("offline");
    assert.equal(options.headers.Authorization,"Bearer "+secret);
    return Response.json(path==="/check"?{verified:true}:{daily:[],pages:[],countries:[],recent:[]});
  });
  const url=await installCloud(dir,"a".repeat(32),token);
  assert.equal(await installCloud(dir,"a".repeat(32),token),url);
  assert.ok(!(await readFile(join(dir,"cloud-analytics.json"),"utf8")).includes(token));
  const local={days:7,daily:[],pages:[],countries:[],recent:[]};
  assert.equal((await combinedStats(dir,local,url)).cloud,true);
  offline=true;
  assert.ok((await combinedStats(dir,local,url)).warning);
});
