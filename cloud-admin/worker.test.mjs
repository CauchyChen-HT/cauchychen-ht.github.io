import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import worker,{ORIGIN,validateDocuments} from "./worker.mjs";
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
  assert.equal((await req("/api/ready",{headers:sessionHeader})).status,200);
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
