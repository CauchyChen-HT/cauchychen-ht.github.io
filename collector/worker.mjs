const origin = "https://cauchychen-ht.github.io";
const allowedPath = /^\/(?:index\.html|research\.html|experience\.html|publications\.html|privacy\.html|papers\/[a-z0-9-]{1,100}\.html)?$/;
const insert = "INSERT INTO page_events(visited_at,path,ip,country,region) VALUES(?,?,?,?,?)";
const retained = "visited_at >= date('now', ?)";
const json = (value, status = 200) => Response.json(value, {status, headers:{"Cache-Control":"no-store"}});

async function authorized(request, env) {
  if (!/^[a-f0-9]{64}$/.test(env.READ_TOKEN || "")) return false;
  const candidate = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!candidate) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.READ_TOKEN), {name:"HMAC",hash:"SHA-256"}, false, ["sign","verify"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(env.READ_TOKEN));
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(candidate));
}

async function visit(request, db) {
  if (request.headers.get("Origin") !== origin) return json({},403);
  const done = () => new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Cache-Control":"no-store"}});
  if (request.headers.get("DNT")==="1" || request.headers.get("Sec-GPC")==="1") return done();
  const reader = request.body?.getReader();
  if (!reader) return json({},400);
  let length=0, path="";
  const decoder=new TextDecoder();
  for (;;) {
    const chunk=await reader.read();
    if (chunk.done) break;
    length+=chunk.value.byteLength;
    if (length>256) {await reader.cancel();return json({},413);}
    path+=decoder.decode(chunk.value,{stream:true});
  }
  path+=decoder.decode();
  if (!allowedPath.test(path)) return json({},400);
  const geo=request.cf || {};
  const country=/^[A-Z]{2}$/.test(geo.country) && geo.country!=="XX" ? geo.country : null;
  const ip=request.headers.get("CF-Connecting-IP");
  await db.prepare(insert).bind(new Date().toISOString(),path==="/index.html"?"/":path,
    ip && /^[0-9a-fA-F:.]{2,45}$/.test(ip)?ip:null,country,country?(geo.region || geo.regionCode || null):null).run();
  return done();
}

async function stats(db, days) {
  const query = sql => db.prepare(sql).bind("-"+(days-1)+" days");
  const [daily,pages,countries,recent] = await db.batch([
    query("SELECT substr(visited_at,1,10) AS day,COUNT(*) AS views FROM page_events WHERE "+retained+" GROUP BY day ORDER BY day DESC"),
    query("SELECT path,COUNT(*) AS views FROM page_events WHERE "+retained+" GROUP BY path"),
    query("SELECT country,COUNT(*) AS views FROM page_events WHERE "+retained+" AND country IS NOT NULL GROUP BY country"),
    query("SELECT visited_at AS time,path,ip,country,region FROM page_events WHERE "+retained+" ORDER BY visited_at DESC,id DESC LIMIT 100")
  ]);
  return {daily:daily.results,pages:pages.results,countries:countries.results,recent:recent.results};
}

export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    try {
      if (url.pathname==="/visit" && request.method==="POST") return await visit(request,env.DB);
      if (url.pathname==="/health" && request.method==="GET") return json({collector:"ke-chen-edge-v1"});
      if (!["/stats","/check"].includes(url.pathname)) return json({},404);
      if (!await authorized(request,env)) return json({},401);
      if (url.pathname==="/stats" && request.method==="GET") return json(await stats(env.DB,url.searchParams.get("days")==="7"?7:30));
      if (url.pathname==="/check" && request.method==="POST") {
        const marker="check-"+crypto.randomUUID();
        const [,read]=await env.DB.batch([
          env.DB.prepare(insert).bind(new Date().toISOString(),marker,null,null,null),
          env.DB.prepare("SELECT path FROM page_events WHERE path=?").bind(marker),
          env.DB.prepare("DELETE FROM page_events WHERE path=?").bind(marker)
        ]);
        return json({verified:read.results[0]?.path===marker});
      }
      return json({},405);
    } catch { return json({error:"Collector unavailable"},503); }
  },
  async scheduled(_event, env) {
    await env.DB.prepare("DELETE FROM page_events WHERE visited_at < date('now','-29 days')").run();
  }
};
