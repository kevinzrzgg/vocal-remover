// The contact form: the site's own Worker stores each message in D1
// (shipsite_contact_messages) so the owner's inbox can read it.
// id is "msg_" + 16 lowercase hex; payload is JSON {name, email, message}.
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

async function ensureContactTable(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
      id TEXT PRIMARY KEY,
      path TEXT,
      payload TEXT,
      created_at TEXT
    )`,
  ).run();
  // Older tables stored name, email and message as required columns and
  // created_at as an integer. The inbox reads path + payload JSON, so those
  // constraints have to go. Copy every stored message into the inbox shape
  // first; never drop the live table until the copy has landed.
  const info = await env.DB.prepare("PRAGMA table_info(shipsite_contact_messages)").all();
  const cols = (info.results || []).map((c) => c);
  const names = new Set(cols.map((c) => c.name));
  const created = cols.find((c) => c.name === "created_at");
  const inboxShape = names.has("payload") && names.has("path") && created && String(created.type).toUpperCase() !== "INTEGER" && !created.notnull;
  const leftoverRequired = cols.some((c) => c.notnull && !["id", "path", "payload", "created_at"].includes(c.name));
  if (inboxShape && !leftoverRequired) return;
  await env.DB.prepare("DROP TABLE IF EXISTS shipsite_contact_messages_next").run();
  await env.DB.prepare(
    `CREATE TABLE shipsite_contact_messages_next (
      id TEXT PRIMARY KEY,
      path TEXT,
      payload TEXT,
      created_at TEXT
    )`,
  ).run();
  const old = await env.DB.prepare("SELECT * FROM shipsite_contact_messages").all();
  for (const row of old.results || []) {
    let payload = typeof row.payload === "string" && row.payload.startsWith("{") ? row.payload : "";
    if (!payload) {
      payload = JSON.stringify({
        name: String(row.name || "").slice(0, 200),
        email: String(row.email || "").slice(0, 200),
        message: String(row.message || "").slice(0, 10000),
      });
    }
    const raw = row.created_at;
    const when = typeof raw === "number" && Number.isFinite(raw) && raw > 1e12
      ? new Date(raw).toISOString()
      : typeof raw === "number" && Number.isFinite(raw) && raw > 1e9
        ? new Date(raw * 1000).toISOString()
        : typeof raw === "string" && raw
          ? raw
          : new Date().toISOString();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_contact_messages_next (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
    ).bind(String(row.id), String(row.path || row.page || "/contact/"), payload, when).run();
  }
  await env.DB.prepare("DROP TABLE shipsite_contact_messages").run();
  await env.DB.prepare("ALTER TABLE shipsite_contact_messages_next RENAME TO shipsite_contact_messages").run();
}

function messageId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `msg_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function contact(request, env) {
  if (!env.DB) return json({ error: "not_connected" }, 503);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (await rateLimited(env, `contact:${ip}`)) return json({ error: "rate_limited" }, 429);

  let name = "";
  let email = "";
  let message = "";
  let path = "/contact/";
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) {
    let body;
    try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
    name = String(body.name || "").trim();
    email = String(body.email || "").trim();
    message = String(body.message || "").trim();
    path = String(body.page || body.path || "/contact/").trim() || "/contact/";
  } else {
    let form;
    try { form = await request.formData(); } catch { return json({ error: "bad_request" }, 400); }
    name = String(form.get("name") || "").trim();
    email = String(form.get("email") || "").trim();
    message = String(form.get("message") || "").trim();
    path = String(form.get("page") || form.get("path") || "/contact/").trim() || "/contact/";
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || message.length < 2 || name.length < 1) {
    return json({ error: "invalid" }, 422);
  }
  await ensureContactTable(env);
  const id = messageId();
  const payload = JSON.stringify({
    name: name.slice(0, 200),
    email: email.slice(0, 200),
    message: message.slice(0, 10000),
  });
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(id, path.slice(0, 300), payload, new Date().toISOString())
    .run();
  return json({ ok: true, id });
}

export async function contactRoute(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  return contact(request, env);
}
