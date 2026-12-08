// Google sign-in and sessions for the site's own Worker.
const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const DAY = 86400;

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
}

export function cookieHeader(request) {
  return Object.fromEntries((request.headers.get("Cookie") || "").split(";").map((p) => p.trim().split("=")).filter((p) => p[0]));
}

const randomId = () => crypto.getRandomValues(new Uint8Array(32)).toHex();

export function siteUrl(request) {
  return `${request.url.split("/api/")[0]}`;
}

export function authConfig(env) {
  return { sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) };
}

export async function googleStart(request, env) {
  if (!authConfig(env).sign_in_ready) return json({ error: "google_auth_not_configured" }, 409);
  const returnTo = new URL(request.url).searchParams.get("returnTo") || "/";
  const state = randomId();
  await env.SESSIONS.put(`oauth:${state}`, returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/", { expirationTtl: 600 });
  const redirect = new URL("/api/auth/google/callback", siteUrl(request)).toString();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: "code", scope: "openid email profile", state }).toString();
  return new Response(null, { status: 302, headers: { Location: url.toString(), "Cache-Control": "no-store" } });
}

export async function googleCallback(request, env) {
  const q = new URL(request.url).searchParams;
  const state = q.get("state");
  const returnTo = state ? await env.SESSIONS.get(`oauth:${state}`) : null;
  if (!returnTo || !q.get("code")) return json({ error: "invalid_state" }, 400);
  const token = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: q.get("code"), client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: new URL("/api/auth/google/callback", siteUrl(request)).toString(), grant_type: "authorization_code" }),
  });
  const t = await token.json();
  if (!t.id_token) return json({ error: "token_failed" }, 400);
  const claims = JSON.parse(atob(t.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  const now = Math.floor(Date.now() / 1000);
  const db = env.DB;
  const existing = await db.prepare("SELECT id FROM users WHERE google_sub = ?").bind(claims.sub).first();
  const userId = existing ? existing.id : randomId();
  if (!existing) await db.prepare("INSERT INTO users (id, email, name, google_sub, created_at) VALUES (?, ?, ?, ?, ?)").bind(userId, claims.email || null, claims.name || null, claims.sub, now).run();
  else await db.prepare("UPDATE users SET email = ?, name = ? WHERE id = ?").bind(claims.email || null, claims.name || null, userId).run();
  const sid = randomId();
  await db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(sid, userId, now, now + 30 * DAY).run();
  return new Response(null, { status: 302, headers: { Location: returnTo, "Cache-Control": "no-store", "Set-Cookie": `${SESSION_COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * DAY}, ${HINT_COOKIE}=1; Path=/; Secure; SameSite=Lax; Max-Age=${30 * DAY}` } });
}

export async function currentUser(request, env) {
  const sid = cookieHeader(request)[SESSION_COOKIE];
  if (!sid || !env.DB) return null;
  const row = await env.DB.prepare("SELECT u.id, u.email, u.name, u.customer_id, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?").bind(sid).first();
  if (!row || row.expires_at * 1000 < Date.now()) return null;
  return { id: row.id, email: row.email, name: row.name, customerId: row.customer_id };
}

export async function authMe(request, env) {
  const user = await currentUser(request, env);
  if (!user) return json({ user: null });
  const sub = await env.DB.prepare("SELECT tier_id, period, status FROM subscriptions WHERE customer_id = ? AND status = 'active' ORDER BY updated_at DESC LIMIT 1").bind(user.customerId || "").first();
  return json({ user: { email: user.email, name: user.name }, plan: sub ? { tier: sub.tier_id, period: sub.period, status: sub.status } : { tier: "free", period: null, status: "active" } });
}

export async function logout(request, env) {
  const sid = cookieHeader(request)[SESSION_COOKIE];
  if (sid && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
  return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0, ${HINT_COOKIE}=; Path=/; Max-Age=0` } });
}

export async function authRoute(request, env, url, p) {
  if (p === "/api/auth/config") return json({ sign_in_ready: authConfig(env).sign_in_ready });
  if (p === "/api/auth/google/start") return googleStart(request, env);
  if (p === "/api/auth/google/callback") return googleCallback(request, env);
  if (p === "/api/auth/me") return authMe(request, env);
  if (p === "/api/auth/logout") return logout(request, env);
  return json({ error: "not_found" }, 404);
}
