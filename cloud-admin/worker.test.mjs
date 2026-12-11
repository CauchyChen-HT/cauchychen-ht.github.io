import test from "node:test";
import assert from "node:assert/strict";
import {verifyAccess} from "./worker.mjs";
const enc=value=>Buffer.from(typeof value==="string"?value:JSON.stringify(value)).toString("base64url");

test("verifies Access signature, issuer, audience, time and email claims",async t=>{
  const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  const jwk=await crypto.subtle.exportKey("jwk",pair.publicKey);jwk.kid="key-1";
  t.mock.method(globalThis,"fetch",async()=>Response.json({keys:[jwk]}));
  const env={ACCESS_TEAM_DOMAIN:"https://team.cloudflareaccess.com",ACCESS_AUD:"aud-1"};
  async function token(overrides={}){const header=enc({alg:"RS256",kid:"key-1",typ:"JWT"}),payload=enc({iss:env.ACCESS_TEAM_DOMAIN,aud:[env.ACCESS_AUD],type:"app",email:"owner@example.com",iat:Math.floor(Date.now()/1000)-1,nbf:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+60,...overrides}),input=header+"."+payload,signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,Buffer.from(input));return input+"."+Buffer.from(signature).toString("base64url");}
  const request=async overrides=>new Request("https://example.test",{headers:{"Cf-Access-Jwt-Assertion":await token(overrides)}});
  assert.equal((await verifyAccess(await request(),env)).email,"owner@example.com");
  await assert.rejects(verifyAccess(await request({aud:["wrong"]}),env));
  await assert.rejects(verifyAccess(await request({iss:"https://attacker.example"}),env));
  await assert.rejects(verifyAccess(await request({exp:1}),env));
  const forged=(await token()).replace(/.$/,"A");
  await assert.rejects(verifyAccess(new Request("https://example.test",{headers:{"Cf-Access-Jwt-Assertion":forged}}),env));
});
