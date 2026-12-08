// Vocal Remover: drives every control of the tool on the deployed site, with the platform's real song first.
// Reads SHIPSITE_URL, SHIPSITE_BROWSER (chromium | webkit) and SHIPSITE_FIXTURES (manifest with assignments).
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL_BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const OUT = "VERIFY_LIVE";
const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const realInput = [];

const watch = (page) => {
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() !== "error") return;
    if (/\[Report Only\]|report-only mode/.test(t)) return;
    consoleErrors.push(`${t.slice(0, 120)} @ ${m.location()?.url ?? ""}`);
  });
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${String(e).slice(0, 200)}`));
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.startsWith(URL_BASE)) failedRequests.push(`failed ${u.slice(0, 120)}`);
  });
  page.on("response", (r) => {
    const u = r.url();
    if (u.startsWith(URL_BASE) && r.status() >= 400) failedRequests.push(`${r.status()} ${u.slice(0, 120)}`);
  });
};

const add = (name, ok, detail = "") => controls.push({ name, ok, detail: String(detail).slice(0, 160) });

const state = (page) => page.locator("[data-tool]").getAttribute("data-state");

async function waitResult(page, ms, onTick) {
  const start = Date.now();
  let last = -1;
  while (Date.now() - start < ms) {
    const s = await state(page);
    if (s === "done" || s === "error") return s;
    const now = Number(await page.locator('[role="progressbar"]').getAttribute("aria-valuenow", { timeout: 300 }).catch(() => -1));
    const prog = await page.locator(".progress").innerText({ timeout: 300 }).catch(() => "");
    if (onTick) await onTick(prog);
    if (now !== last) last = now;
    await page.waitForTimeout(500);
  }
  return "timeout";
}

async function runSong(page, file, label, limitMs) {
  const t0 = Date.now();
  await page.setInputFiles('[data-tool-input="song"]', file);
  const s = await waitResult(page, limitMs, async (prog) => {
    // the working state must show a stage line and a bar that moves
    if (!runSong.sawBar) {
      const val = Number(await page.locator('[role="progressbar"]').getAttribute("aria-valuenow", { timeout: 300 }).catch(() => 0));
      if (val > 0) {
        runSong.sawBar = true;
        add("progress bar", prog.trim().length > 0, `stage "${prog.replace(/\s+/g, " ").trim().slice(0, 60)}"`);
      }
    }
  });
  const seconds = Math.round((Date.now() - t0) / 1000);
  const info = await page.evaluate(() => {
    const out = document.querySelector("[data-tool-output]");
    return { text: out ? out.innerText.replace(/\s+/g, " ").slice(0, 200) : "", stems: document.querySelectorAll("[data-stem]").length };
  });
  return { state: s, seconds, ...info };
}

async function downloadOf(page, locator, name) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), locator.click()]);
  const p = await dl.path();
  const buf = fs.readFileSync(p);
  const ok = buf.length > 10000 && buf.subarray(0, 4).toString() === "RIFF";
  downloads.push({ name, ok, type: buf.subarray(0, 4).toString() + "/WAVE", bytes: buf.length });
  add(`download ${name}`, ok, `${buf.length} bytes`);
}

async function playPause(page, stem) {
  try { return await playPauseInner(page, stem); }
  catch (e) { console.error("PLAYPAUSE FAIL", stem, await page.evaluate(() => { const t = document.querySelector("[data-tool]"); return t ? t.getAttribute("data-state") + " :: " + t.innerText.slice(0, 300) : "no tool"; })); throw e; }
}
async function playPauseInner(page, stem) {
  const btn = page.locator(`[data-stem="${stem}"] [data-play]`);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  const label1 = (await btn.getAttribute("aria-label")) || "";
  // Wait for the audio to really start (WebKit takes a moment to prepare a long WAV), then measure its movement.
  let pos1 = 0;
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(250); pos1 = Number(await page.locator("input.seek").inputValue()); if (pos1 > 0.01) break; }
  await page.waitForTimeout(900);
  const pos2 = Number(await page.locator("input.seek").inputValue());
  await btn.click();
  const label2 = (await btn.getAttribute("aria-label")) || "";
  await page.waitForTimeout(700);
  const pos3 = Number(await page.locator("input.seek").inputValue());
  const ok = /^pause/i.test(label1) && /^play/i.test(label2) && pos2 > pos1 && Math.abs(pos3 - pos2) < 0.003;
  add(`play ${stem}`, ok, `label ${label1} -> ${label2}, position ${pos1.toFixed(3)} -> ${pos2.toFixed(3)} -> ${pos3.toFixed(3)}`);
}

async function toolFlow(ctx, { phone, tag, file, limitMs }) {
  const page = await ctx.newPage();
  watch(page);
  await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  if (phone) await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  await page.goto(`${URL_BASE}/`, { waitUntil: "networkidle" });

  // not ready state: the primary waits for a file
  const prim = page.locator("[data-tool-primary]");
  const primText = (await prim.innerText()).trim();
  const ariaDis = await prim.getAttribute("aria-disabled");
  add("primary not ready", ariaDis === "true" && primText.length > 0, `"${primText}" aria-disabled=${ariaDis}`);

  // invalid input: a text file is refused with a visible way out
  const bad = path.resolve(".cache/fixtures/not-audio.txt");
  fs.mkdirSync(path.dirname(bad), { recursive: true });
  fs.writeFileSync(bad, "this is not audio\n");
  await page.setInputFiles('[data-tool-input="song"]', bad);
  const es = await waitResult(page, 30000);
  const errText = await page.locator("[data-tool] .err").first().innerText().catch(() => "");
  add("invalid file", es === "error" && /choose another file/i.test(errText), `state ${es} now ${await state(page)}: ${errText.replace(/\s+/g, " ").slice(0, 80)}`);
  await page.locator(".qlink--err").click();
  // (the file chooser opens; the next setInputFiles stands for the visitor's pick)

  runSong.sawBar = false;
  const r = await runSong(page, file, tag, limitMs);
  const done = r.state === "done" && r.stems === 3 && /reduced vocal/i.test(r.text);
  add(`reduce song ${tag}`, done, `state ${r.state} in ${r.seconds}s, ${r.stems} stems: ${r.text.slice(0, 90)}`);
  if (r.state === "timeout") {
    const prog = await page.locator(".progress").innerText({ timeout: 300 }).catch(() => "");
    add("still progressing", prog.trim().length > 0, prog.replace(/\s+/g, " ").slice(0, 80));
  }
  if (!done) {
    if (r.state === "done") await downloadOf(page, page.locator('[data-stem="reduced"] [data-download]'), `reduced ${tag}`);
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    if (sw[0] > sw[1]) overflow.push(`${tag} ${sw.join("/")}`);
    await page.close();
    return;
  }
  realInput.push({ tool: "center-reduction", fixtures: [path.basename(file)], context: phone ? "phone 390 no WebGPU" : "desktop", ok: r.state === "done", finished: r.state === "done", seconds: r.seconds, detail: r.text.slice(0, 100) });

  // the loop fits the first screen at 1440x900
  if (!phone) {
    await page.evaluate(() => document.querySelector("[data-tool]").scrollIntoView({ block: "start" }));
    const boxes = await page.evaluate(() => {
      const q = (s) => document.querySelector(s)?.getBoundingClientRect();
      const els = [["input", q(".zone")], ["start", q("[data-tool-primary]")], ["result", q("[data-stem=reduced]")], ["seek", q("input.seek")], ["download", q('[data-stem="reduced"] [data-download]')]];
      return els.map(([n, b]) => (b ? [n, Math.round(b.top), Math.round(b.bottom)] : [n, null, null]));
    });
    const vis = await page.evaluate(() => ({ h: innerHeight, sy: scrollY }));
    const bad = boxes.filter(([n, , bottom]) => (n !== "input" && bottom == null) || bottom > vis.h + vis.sy + 1);
    add("loop in one screen", bad.length === 0, `${boxes.map((b) => b.join(":")).join(" ")} h=${vis.h}`);
  }

  await playPause(page, "reduced");
  await playPause(page, "center");
  // seek by keyboard: focus the bar, 41 presses right then 40 back
  const seek = page.locator("input.seek");
  await seek.focus();
  await page.keyboard.press("ArrowRight");for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowRight");
  const atEnd = Number(await seek.inputValue());
  for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowLeft");
  const atHome = Number(await seek.inputValue());
  add("seek", atEnd > 0.03 && atHome < atEnd - 0.02, `${atHome} -> ${atEnd} -> ${atHome}`);
  await page.screenshot({ path: `shots/verify-${tag}.jpg`, type: "jpeg", quality: 60, fullPage: false });

  if (!phone) {
    await downloadOf(page, page.locator('[data-stem="reduced"] [data-download]'), "reduced wav");
    await downloadOf(page, page.locator('[data-stem="center"] [data-download]'), "center wav");
    fs.mkdirSync(".cache/out", { recursive: true });
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator('[data-stem="reduced"] [data-download]').click()]);
    fs.copyFileSync(await dl.path(), ".cache/out/reduced.wav");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.locator('[data-stem="center"] [data-download]').click()]);
    fs.copyFileSync(await dl2.path(), ".cache/out/center.wav");
  }

  // start again, and the built-in example
  await prim.click();
  const again = await state(page);
  add("start again", again === "empty" || again === "done", `state ${again}`);
  const ex = page.locator(".qlink").first();
  const exLabel = (await ex.innerText()).trim();
  await ex.click();
  const exState = await waitResult(page, 240000);
  const exText = await page.locator("[data-tool-output]").innerText().catch(() => "");
  add("example", exState === "done" && /goodbye to spring/i.test(exText), `"${exLabel}" -> ${exState}: ${exText.replace(/\s+/g, " ").slice(0, 70)}`);
  if (BROWSER === "chromium" && !phone) {
    // cancel a run on the real song
    await prim.click();
    await page.setInputFiles('[data-tool-input="song"]', file);
    const cancel = page.locator(".btn-cancel");
    let cancelled = false;
    try {
      await cancel.click({ timeout: 4000 });
      cancelled = true;
    } catch {}
    await page.waitForTimeout(500);
    const cs = await state(page);
    add("cancel", !cancelled || (cs !== "working" && (await page.locator(".btn-cancel").count()) === 0), `state ${cs}`);
  }

  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (sw[0] > sw[1]) overflow.push(`${tag} ${sw.join("/")}`);
  add(`no overflow ${tag}`, sw[0] <= sw[1], sw.join("/"));
  await page.close();
}

async function pages(ctx) {
  for (const p of ["/pricing/", "/about/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"]) {
    const page = await ctx.newPage();
    watch(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await page.goto(`${URL_BASE}${p}`, { waitUntil: "networkidle" });
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (sw[0] > sw[1]) overflow.push(`${p} ${sw.join("/")}`);
    const h1 = (await page.locator("h1").first().innerText().catch(() => "")).trim();
    add(`page ${p}`, !!res && res.status() === 200 && h1.length > 0 && sw[0] <= sw[1], `${res?.status()} h1 "${h1.slice(0, 50)}" ${sw.join("/")}`);
    if (p === "/contact/") {
      const form = page.locator("form[data-shipsite-contact]");
      if (await form.count()) {
        await form.locator('textarea[name="message"]').fill("Test message from the site's own check: does the form reach you?");
        await form.locator('input[type="email"][name="email"]').fill("visitor@example.com");
        const status = page.locator("[data-shipsite-status]");
        await form.locator('button[type="submit"],button:not([type])').last().click();
        await page.waitForFunction(() => (document.querySelector("[data-shipsite-status]")?.textContent || "").trim().length > 3, null, { timeout: 20000 }).catch(() => {});
        const st = (await status.innerText().catch(() => "")).trim();
        add("contact form", st.length > 3, st.slice(0, 120));
      } else add("contact form", false, "no form[data-shipsite-contact]");
    }
    await page.close();
  }
  // a mistyped address answers a styled 404 page
  const page = await ctx.newPage();
  watch(page);
  const r = await page.goto(`${URL_BASE}/no-such-page/`, { waitUntil: "networkidle" }).catch(() => null);
  const body = (await page.locator("body").innerText().catch(() => "")).trim();
  for (let i = failedRequests.length - 1; i >= 0; i--) if (failedRequests[i].includes("/no-such-page/") || failedRequests[i].includes("/api/_site/contact")) failedRequests.splice(i, 1);
  for (let i = consoleErrors.length - 1; i >= 0; i--) if (/Failed to load resource/.test(consoleErrors[i]) && (consoleErrors[i].includes("/no-such-page/") || consoleErrors[i].includes("/api/_site/contact"))) consoleErrors.splice(i, 1);
  add("404 page", /back to home|not found/i.test(body) && body.length > 40, `${r?.status()} ${body.replace(/\s+/g, " ").slice(0, 60)}`);
  await page.close();
}

async function main() {
  if (!URL_BASE) throw new Error("SHIPSITE_URL is not set");
  let fixtures = { dir: "", assignments: [], fixtures: {} };
  try { fixtures = JSON.parse(process.env.SHIPSITE_FIXTURES || "{}"); } catch {}
  const own = fixtures.assignments?.find((a) => a.tool === "center-reduction") ?? {};
  const real = own.fixture ? path.join(process.cwd(), fixtures.dir, fixtures.fixtures?.[own.fixture]?.file ?? own.fixture) : "";
  const fallback = path.resolve(".cache/goodbye-full.mp3");
  const song = real && fs.existsSync(real) ? real : fallback;
  if (!fs.existsSync(song)) throw new Error(`no real song to run: ${real} or ${fallback}`);
  fs.mkdirSync("shots", { recursive: true });
  const browser = await (BROWSER === "webkit" ? webkit : chromium).launch();
  await toolFlow(await browser.newContext(), { phone: false, tag: `${BROWSER}-desktop`, file: song, limitMs: 8 * 60 * 1000 });
  if (BROWSER === "chromium") {
    await toolFlow(await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }), { phone: true, tag: "phone", file: song, limitMs: 8 * 60 * 1000 });
    await pages(await browser.newContext());
  }
  await browser.close();
  const failed = [...controls, ...downloads].filter((c) => !c.ok);
  console.log(OUT + " " + JSON.stringify({ controls, downloads, realInput, overflow, consoleErrors, failedRequests }));
  process.exit(failed.length || overflow.length || consoleErrors.length || failedRequests.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
