import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import worker,{COLLECTOR,ORIGIN,validateDocuments} from "./worker.mjs";
import {verifyGoogleToken} from "./auth.mjs";
import {loadAssets} from "./assets.mjs";

const env = {
  GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture",
  ADMIN_SESSION_KEY: "5a".repeat(32), ADMIN_EMAIL: "owner-fixture@gmail.com", GITHUB_TOKEN: "test-only"
};
const enc = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const cookieValue = setCookie => setCookie.split(";")[0];

test("Google login verifies signed identity, binds the browser and restricts protected routes",async t=>{
  const pair = await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  const publicKey = {...await crypto.subtle.exportKey("jwk",pair.publicKey), kid:"test-rsa-key", alg:"RS256"};
  const req = (path, init) => worker.fetch(new Request(ORIGIN + path, init), env);
  const signIn = await req("/auth/login");
  assert.equal(signIn.status,303);
  const loginCookie = signIn.headers.get("Set-Cookie");
  assert.match(loginCookie,/Secure; HttpOnly; SameSite=Lax/);
  const login = new URL(signIn.headers.get("Location"));
  const state = login.searchParams.get("state"), nonce = login.searchParams.get("nonce");
  assert.equal(login.origin,"https://accounts.google.com");
  assert.equal(login.searchParams.get("scope"),"openid email");
  assert.equal(login.searchParams.get("redirect_uri"),ORIGIN+"/auth/callback");
  assert.equal(login.searchParams.get("code_challenge_method"),"S256");
  const token = async (changes={}) => {
    const now = Math.floor(Date.now()/1000);
    const unsigned = `${enc({alg:"RS256",kid:publicKey.kid})}.${enc({iss:"https://accounts.google.com",sub:"sample-id",aud:env.GOOGLE_CLIENT_ID,nonce,email:env.ADMIN_EMAIL,email_verified:true,iat:now-1,exp:now+60,...changes})}`;
    return `${unsigned}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,Buffer.from(unsigned))).toString("base64url")}`;
  };
  let exchanges = 0;
  t.mock.method(globalThis,"fetch",async (url, options)=>{
    if (url==="https://www.googleapis.com/oauth2/v3/certs") return Response.json({keys:[publicKey]});
    assert.equal(url,"https://oauth2.googleapis.com/token");
    assert.equal(options.body.get("code"),"test-code");
    const challenge=await crypto.subtle.digest("SHA-256",Buffer.from(options.body.get("code_verifier")));
    assert.equal(Buffer.from(challenge).toString("base64url"),login.searchParams.get("code_challenge"));
    exchanges++;
    return Response.json({id_token:await token()});
  });
  for (const claims of [{aud:"wrong"},{iss:"https://other.example"},{nonce:"wrong"},{email:"other@gmail.com"},{email_verified:false},{exp:1}]) {
    assert.equal(await verifyGoogleToken(await token(claims),env,nonce),null);
  }
  const [head,payload,sig]=(await token()).split(".");
  const wrong=(sig.startsWith("A")?"B":"A")+sig.slice(1);
  assert.equal(await verifyGoogleToken([head,payload,wrong].join("."),env,nonce),null);
  assert.equal((await req("/api/site",{headers:{"Cf-Access-Authenticated-User-Email":env.ADMIN_EMAIL}})).status,401);
  const callback = path => req(path,{headers:{Cookie:cookieValue(loginCookie)}});
  assert.equal((await callback("/auth/callback?code=test-code&state=wrong")).headers.get("Location"),"/?login=denied&reason=callback");
  assert.equal(exchanges,0);
  const response=await callback(`/auth/callback?code=test-code&state=${state}`);
  assert.equal(response.headers.get("Location"),"/");
  const signedCookie=response.headers.getSetCookie().find(value=>value.startsWith("__Host-ke-session="));
  assert.ok(signedCookie);
  const sessionHeader={Cookie:cookieValue(signedCookie)};
  const ready=await req("/api/ready",{headers:sessionHeader});
  assert.equal(ready.status,200);
  const policy=ready.headers.get("Content-Security-Policy").split(";").map(d=>d.trim());
  assert.deepEqual(policy.filter(d=>d.startsWith("img-src ")),["img-src 'self' data: https://cauchychen-ht.github.io"]);
  assert.equal((await req("/api/ready",{headers:{Cookie:sessionHeader.Cookie+"X"}})).status,401);
  assert.equal((await req("/api/logout",{method:"POST",headers:{...sessionHeader,Origin:"https://other.example","Content-Type":"application/json"}})).status,403);
  const logout=await req("/api/logout",{method:"POST",headers:{...sessionHeader,Origin:ORIGIN,"Content-Type":"application/json"},body:"{}"});
  assert.equal(logout.status,200);
  assert.match(logout.headers.get("Set-Cookie"),/^__Host-ke-session=; .+Max-Age=0$/);
  assert.equal((await req("/api/ready",{headers:{Cookie:cookieValue(logout.headers.get("Set-Cookie"))}})).status,401);
});

test("packages the Chinese dashboard and accepts existing site data",async()=>{
  const assets=await loadAssets();
  assert.match(assets["/"].body,/lang="zh-CN" data-auth="google"/);
  assert.match(assets["/login"].body,/href="\/auth\/login"/);
  for(const route of ["/app.js","/dashboard.js","/style.css"]){
    assert.ok(assets["/"].body.includes(`"${route}"`));
    assert.ok(assets[route].body.length>0);
  }
  const names=["portfolio","experience","patents"];
  const documents=Object.fromEntries(await Promise.all(names.map(async name=>[name,JSON.parse(await readFile(new URL(`../data/${name}.json`,import.meta.url),"utf8"))])));
  const paths=new Set((await readdir(new URL("../figures/",import.meta.url))).map(file=>`figures/${file}`));
  assert.doesNotThrow(()=>validateDocuments(documents,documents,paths));
});

// Deliberately omit every optional homepage setting, independent of the live data.
const legacy={
  portfolio:{
    collectorUrl:COLLECTOR,
    profile:{name:"Researcher",scholar:"https://scholar.google.com/",role:"",affiliation:"",location:"",intro:"",email:"",background:"",orcid:""},
    topics:[{id:"heat",name:"Heat transfer"}],
    papers:["a","b","c","d"].map(id=>({id,title:id,authors:"Researcher",year:"2026",topic:"heat",source:"https://example.org/"+id,figures:[]}))
  },
  experience:[],patents:[]
};
function validateHomepage({profile,topic,...portfolio}={}){
  const documents=structuredClone(legacy);
  Object.assign(documents.portfolio.profile,profile);
  Object.assign(documents.portfolio.topics[0],topic);
  Object.assign(documents.portfolio,portfolio);
  validateDocuments(documents,legacy,new Set());
}

test("accepts legacy data, optional profile fields and credential-free HTTPS links",()=>{
  assert.doesNotThrow(()=>validateHomepage());
  assert.doesNotThrow(()=>validateHomepage({profile:{github:"",avatar:"",chineseName:"",discipline:""}}));
  assert.doesNotThrow(()=>validateHomepage({profile:{
    github:"https://github.com/example",avatar:"https://example.org/avatar.jpg?v=1",chineseName:"陈科",discipline:"Heat transfer"
  }}));
  for(const key of ["github","avatar"]){
    for(const value of [null,42,"http://example.org","//example.org","/image.jpg","https:example.org","https:///example.org","https://bad host","https://example.org:99999","https://name@example.org","https://:pass@example.org","https://name:pass@example.org"]){
      assert.throws(()=>validateHomepage({profile:{[key]:value}}),{status:422,message:/HTTPS/});
    }
  }
  for(const profile of [{chineseName:42},{discipline:null}]){
    assert.throws(()=>validateHomepage({profile}),{status:422,message:/文本/});
  }
});

test("supports legacy portfolios and requires a boolean heat autoplay preference when set",()=>{
  assert.doesNotThrow(()=>validateHomepage());
  for(const heatAutoplay of [true,false])assert.doesNotThrow(()=>validateHomepage({heatAutoplay}));
  for(const heatAutoplay of [0,1,null,"false","true","",[],{}]){
    assert.throws(()=>validateHomepage({heatAutoplay}),{status:422,message:/热扩散模型/});
  }
});

test("accepts the six numeric heat speeds with or without autoplay and supports older profiles",()=>{
  assert.doesNotThrow(()=>validateHomepage());
  for(const heatSpeed of [0.5,0.75,1,1.25,1.5,2]){
    assert.doesNotThrow(()=>validateHomepage({heatSpeed}));
    for(const heatAutoplay of [true,false])assert.doesNotThrow(()=>validateHomepage({heatSpeed,heatAutoplay}));
  }
  for(const heatSpeed of [0,-1,0.25,1.1,1.75,3,null,true,false,"1","0.5","2×",[],[1],{}]){
    assert.throws(()=>validateHomepage({heatSpeed}),{status:422,message:/播放速度/});
  }
});

test("rotation is optional and independent of playback, with five supported periods",()=>{
  assert.doesNotThrow(()=>validateHomepage({heatAutoplay:true,heatSpeed:1}));
  for(const heatAutoRotate of [true,false]){
    assert.doesNotThrow(()=>validateHomepage({heatAutoRotate}));
    for(const heatRotationPeriod of [120,90,60,45,30]){
      assert.doesNotThrow(()=>validateHomepage({heatRotationPeriod}));
      for(const heatAutoplay of [true,false]){
        assert.doesNotThrow(()=>validateHomepage({heatAutoplay,heatSpeed:2,heatAutoRotate,heatRotationPeriod}));
      }
    }
  }
  for(const heatAutoRotate of [0,1,null,"true","false",[],{}]){
    assert.throws(()=>validateHomepage({heatAutoRotate}),{status:422,message:/自动旋转/});
  }
  for(const heatRotationPeriod of [0,-30,1,29,60.5,180,null,true,false,"90","90 秒/圈",[],[90],{}]){
    assert.throws(()=>validateHomepage({heatAutoRotate:false,heatRotationPeriod}),{status:422,message:/旋转速度/});
  }
});

test("model captions can be omitted, hidden or edited up to 180 characters",()=>{
  assert.doesNotThrow(()=>validateHomepage());
  for(const heatCaption of ["","脉冲扩散示意","T".repeat(180)]){
    assert.doesNotThrow(()=>validateHomepage({heatCaption}));
  }
  for(const heatCaption of [null,0,true,[],{},"热".repeat(181)]){
    assert.throws(()=>validateHomepage({heatCaption}),{status:422,message:/模型图注/});
  }
});

test("allows automatic, hidden or up to three distinct existing featured papers",()=>{
  for(const featured of ["auto",[],["b"],["c","b","a"]]){
    assert.doesNotThrow(()=>validateHomepage({featured}));
  }
  for(const featured of [null,false,"a",["a","a"],["a","b","c","d"],["missing"],[{}]]){
    assert.throws(()=>validateHomepage({featured}),{status:422,message:/代表作/});
  }
});

test("restricts topic artwork and homepage visibility to supported choices",()=>{
  for(const art of ["boiling","exchanger","lattice","none"]){
    for(const home of ["yes","no"])assert.doesNotThrow(()=>validateHomepage({topic:{art,home}}));
  }
  for(const topic of [{home:true},{home:"auto"},{art:null},{art:"other"}]){
    assert.throws(()=>validateHomepage({topic}),{status:422,message:/研究方向/});
  }
});

test("can publish one bounded, inline avatar and rejects conflicting sources",async()=>{
  const avatarJpeg=(await readFile(new URL("../theme/scholar-cat.jpg",import.meta.url))).toString("base64");
  assert.doesNotThrow(()=>validateHomepage({avatarJpeg}));
  assert.throws(()=>validateHomepage({avatarJpeg,profile:{avatar:"https://example.org/avatar.jpg"}}),{status:422});
  for(const invalid of [null,"","/9j/AAAA",avatarJpeg.repeat(20),"data:image/jpeg;base64,"+avatarJpeg]){
    assert.throws(()=>validateHomepage({avatarJpeg:invalid}),{status:422});
  }
});
