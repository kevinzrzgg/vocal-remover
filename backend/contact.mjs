// The contact form: the site's own Worker stores each message in D1
// (shipsite_contact_messages), rate-limited per network.
import { json } from "./auth.mjs";

const WINDOW = 60; // seconds
const MAX_PER_WINDOW = 5;

export async function rateLimited(env, key) {
  if (!env.RATE_LIMIT) return false;
  const now = Date.now();
  const bucket = Math.floor(now / 1000 / WINDOW);
  const k = `${key}:${bucket}`;
  const n = Number((await env.RATE_LIMIT.get(k)) || 0);
  if (n >= MAX_PER_WINDOW) return true;
  await env.RATE_LIMIT.put(k, String(n + 1), { expirationTtl: WINDOW * 2 });
  return false;
}

export async function contact(request, env) {
  if (!env.DB) return json({ error: "not_connected" }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (await rateLimited(env, `contact:${ip}`)) return json({ error: "rate_limited" }, 429);
  let form;
  try { form = await request.formData(); } catch { return json({ error: "bad_request" }, 400); }
  const email = String(form.get("email") || "").trim();
  const message = String(form.get("message") || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || message.length < 5) return json({ error: "invalid" }, 422);
  const id = crypto.getRandomValues(new Uint8Array(16)).toHex();
  await env.DB.prepare("INSERT INTO shipsite_contact_messages (id, name, email, subject, message, page, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, String(form.get("name") || "").slice(0, 200) || null, email.slice(0, 200), String(form.get("subject") || "").slice(0, 200) || null, message.slice(0, 10000), String(form.get("page") || "/contact/").slice(0, 200), Math.floor(Date.now() / 1000)).run();
  return json({ ok: true, id });
}

export async function contactRoute(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  return contact(request, env);
}
