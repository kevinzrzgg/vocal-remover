// First-party event intake. The page posts one event or a batch to
// POST /api/_site/events; each accepted event is stored in D1 shipsite_events.
// Storage errors are swallowed so a missing table never breaks the page.

export async function ensureShipsiteEvents(env) {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shipsite_events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      path TEXT,
      props TEXT,
      occurred_at TEXT NOT NULL,
      sid TEXT
    )`,
  ).run();
  try {
    await env.DB.prepare("ALTER TABLE shipsite_events ADD COLUMN sid TEXT").run();
  } catch {
    // The column is already there.
  }
}

function eventId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `evt_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Insert one measurement row. Caller swallows errors. */
export async function recordEvent(env, { name, path, props, occurred_at, id }) {
  if (!env.DB || !name) return;
  await ensureShipsiteEvents(env);
  const when = occurred_at || new Date().toISOString();
  const propsText = props == null ? null : typeof props === "string" ? props : JSON.stringify(props);
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(id || eventId(), String(name), path || null, propsText, when, null)
    .run();
}

/** Real result rows in the last 7 days. 0 when the table is empty or missing. */
export async function countResultsThisWeek(env) {
  if (!env?.DB) return 0;
  try {
    await ensureShipsiteEvents(env);
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'result' AND occurred_at >= ?",
    )
      .bind(since)
      .first();
    const n = Number(row?.n ?? 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export async function eventsRoute(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const list = Array.isArray(body) ? body : Array.isArray(body?.events) ? body.events : [body];
  const accepted = list.filter((e) => e && typeof e.name === "string" && e.name.length > 0 && e.name.length < 80);
  if (!accepted.length) return new Response(null, { status: 400 });
  try {
    if (env.DB) {
      await ensureShipsiteEvents(env);
      const stmt = env.DB.prepare(
        "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)",
      );
      await env.DB.batch(
        accepted.map((e) =>
          stmt.bind(
            typeof e.id === "string" && /^evt_[0-9a-f]{16}$/.test(e.id) ? e.id : eventId(),
            e.name,
            typeof e.path === "string" ? e.path.slice(0, 300) : null,
            e.props == null ? null : typeof e.props === "string" ? e.props.slice(0, 4000) : JSON.stringify(e.props).slice(0, 4000),
            typeof e.occurred_at === "string" ? e.occurred_at.slice(0, 40) : new Date().toISOString(),
            typeof e.sid === "string" ? e.sid.slice(0, 80) : null,
          ),
        ),
      );
    }
  } catch {
    // A storage miss must not break the page. The insert target stays shipsite_events.
  }
  return new Response(null, { status: 204 });
}
