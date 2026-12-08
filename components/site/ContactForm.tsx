"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export function ContactForm({ ui }: { ui: UiStrings }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(e: FormEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const data = new FormData(form);
    setBusy(true);
    setStatus(ui.contactSending);
    try {
      const res = await fetch("/api/_site/contact", { method: "POST", body: data });
      const j = await res.json().catch(() => ({}));
      if (res.ok) { setStatus(ui.contactSent); form.reset(); }
      else setStatus(j.error === "rate_limited" ? ui.contactRateLimited : ui.contactFailed);
    } catch { setStatus(ui.contactFailed); }
    setBusy(false);
  }
  return (
    <form className="contact-form" data-shipsite-contact onSubmit={send}>
      <label>{ui.contactName}<input name="name" autoComplete="name" /></label>
      <label>{ui.contactEmail}<input type="email" name="email" required autoComplete="email" /></label>
      <label>{ui.contactMessage}<textarea name="message" required rows={7} /></label>
      <button className="btn btn--primary" type="submit" aria-busy={busy}>{busy ? ui.contactSending : ui.contactSend}</button>
      <p className="form-status" data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}
