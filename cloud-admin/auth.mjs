const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_KEYS = "https://www.googleapis.com/oauth2/v3/certs";
const LOGIN_COOKIE = "__Host-ke-login";
const SESSION_COOKIE = "__Host-ke-session";
const LOGIN_TTL = 600;
const SESSION_TTL = 1800;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const now = () => Math.floor(Date.now() / 1000);

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decode(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid encoding");
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

function randomToken() {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}

async function key(env) {
  return crypto.subtle.importKey("raw", encoder.encode(env.ADMIN_SESSION_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function sign(env, payload) {
  const value = encode(encoder.encode(JSON.stringify(payload)));
  return `${value}.${encode(await crypto.subtle.sign("HMAC", await key(env), encoder.encode(value)))}`;
}

async function readSigned(req, env, name, type) {
  const prefix = `${name}=`;
  const cookies = (req.headers.get("Cookie") ?? "").split(";").map(item => item.trim()).filter(item => item.startsWith(prefix));
  if (cookies.length !== 1) return null;
  const value = cookies[0].slice(prefix.length);
  const parts = value.split(".");
  if (parts.length !== 2 || value.length > 2048) return null;
  try {
    if (!await crypto.subtle.verify("HMAC", await key(env), decode(parts[1]), encoder.encode(parts[0]))) return null;
    const claims = JSON.parse(decoder.decode(decode(parts[0])));
    return claims.type === type && Number.isSafeInteger(claims.exp) && claims.exp > now() ? claims : null;
  } catch {
    return null;
  }
}

function cookie(name, value, age, sameSite = "Lax") {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${sameSite}; Max-Age=${age}`;
}

function redirect(location, headers, cookies = []) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Location", location);
  for (const value of cookies) responseHeaders.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers: responseHeaders });
}

export function configured(env) {
  return /^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID ?? "") &&
    Boolean(env.GOOGLE_CLIENT_SECRET) && /^[a-f0-9]{64}$/.test(env.ADMIN_SESSION_KEY ?? "") &&
    /^[^@\s]+@gmail\.com$/i.test(env.ADMIN_EMAIL ?? "");
}

export async function session(req, env) {
  if (!configured(env)) return null;
  const claims = await readSigned(req, env, SESSION_COOKIE, "session");
  return claims?.email === env.ADMIN_EMAIL.toLowerCase() && claims.aud === env.GOOGLE_CLIENT_ID && claims.sub ? claims : null;
}

export async function startLogin(env, origin, headers) {
  const flow = { type: "login", exp: now() + LOGIN_TTL, state: randomToken(), nonce: randomToken(), verifier: randomToken() };
  const challenge = encode(await crypto.subtle.digest("SHA-256", encoder.encode(flow.verifier)));
  const target = new URL(GOOGLE_AUTH);
  target.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/auth/callback`,
    response_type: "code", scope: "openid email", access_type: "online", prompt: "select_account",
    state: flow.state, nonce: flow.nonce, code_challenge: challenge, code_challenge_method: "S256"
  });
  return redirect(target.href, headers, [cookie(LOGIN_COOKIE, await sign(env, flow), LOGIN_TTL)]);
}

export async function verifyGoogleToken(token, env, nonce) {
  const parts = typeof token === "string" && token.length <= 12000 ? token.split(".") : [];
  if (parts.length !== 3) return null;
  const header = JSON.parse(decoder.decode(decode(parts[0])));
  const claims = JSON.parse(decoder.decode(decode(parts[1])));
  if (header?.alg !== "RS256" || typeof header.kid !== "string" || !claims) return null;
  if (!["https://accounts.google.com", "accounts.google.com"].includes(claims.iss) ||
    claims.aud !== env.GOOGLE_CLIENT_ID || (claims.azp !== undefined && claims.azp !== env.GOOGLE_CLIENT_ID) ||
    !Number.isSafeInteger(claims.exp) || claims.exp <= now() || !Number.isSafeInteger(claims.iat) || claims.iat > now() + 30 ||
    claims.nonce !== nonce || typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 255 ||
    claims.email_verified !== true || typeof claims.email !== "string" || claims.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return null;
  const response = await fetch(GOOGLE_KEYS, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Google signing keys unavailable");
  const { keys } = await response.json();
  const jwk = keys?.find(candidate => candidate.kid === header.kid && candidate.kty === "RSA" && candidate.alg === "RS256");
  if (!jwk) return null;
  const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decode(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
  if (!valid) return null;
  return { sub: claims.sub, email: claims.email.toLowerCase() };
}

export async function finishLogin(req, env, origin, headers) {
  const cleared = cookie(LOGIN_COOKIE, "", 0);
  const failure = reason => redirect(`/?login=denied&reason=${reason}`, headers, [cleared]);
  let stage = "callback";
  try {
    const flow = await readSigned(req, env, LOGIN_COOKIE, "login");
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    if (searchParams.has("error")) return failure("google-declined");
    if (!flow || !code || searchParams.get("state") !== flow.state) return failure("callback");
    stage = "exchange";
    const response = await fetch(GOOGLE_TOKEN, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: "authorization_code",
        redirect_uri: `${origin}/auth/callback`, code_verifier: flow.verifier
      })
    });
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({}));
      return failure(["invalid_client", "invalid_grant", "unauthorized_client"].includes(error) ? error : "exchange");
    }
    const { id_token } = await response.json();
    stage = "identity";
    const identity = await verifyGoogleToken(id_token, env, flow.nonce);
    if (!identity) return failure("identity");
    stage = "session";
    const signed = await sign(env, { ...identity, type: "session", aud: env.GOOGLE_CLIENT_ID, exp: now() + SESSION_TTL });
    return redirect("/", headers, [cleared, cookie(SESSION_COOKIE, signed, SESSION_TTL)]);
  } catch {
    return failure(stage);
  }
}

export function logoutCookie() {
  return cookie(SESSION_COOKIE, "", 0);
}
