"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

// The header and footer every page renders. The platform paints nothing here:
// their look comes from app/globals.css (.site-head, .brand, .nav, .foot).

const LINKS = [
  { label: "About", href: "/about/" },
  { label: "Contact", href: "/contact/" },
];

export function SiteHeader({ config, path, currentPath }: { config: SiteConfig; language?: string; path?: string; currentPath?: string }) {
  // The route the page was rendered for, corrected by the router when the visitor navigates in the app.
  const here = usePathname() || currentPath || path || "/";
  const t = uiStringsFor(config.language || "en");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const logo = config.brandLogo ?? "";
  const groups = config.footerGroups ?? [];
  const links = [...config.nav.filter((n) => n.href !== "/"), ...LINKS];
  return (
    <header className="site-head">
      <div className="wrap head-row">
        <a className="brand" href="/" aria-label={config.brandName}>
          <img className="brand-mark" src={config.brandLogo || ""} alt="" width="28" height="28" />
          <span className="name">{config.brandName}</span>
        </a>
        <nav id="site-nav" className="nav" aria-label={t.menuLabel} data-open={open}>
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={here === l.href ? "page" : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen(!open)}
        >
          {t.menuLabel}
        </button>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig; language?: string }) {
  const t = uiStringsFor(config.language || "en");
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
  const groups = config.footerGroups ?? [];
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <a className="brand" href="/" aria-label={config.brandName}>
              <img className="brand-mark" src={config.brandLogo || ""} alt="" width="28" height="28" />
              <span className="name">{config.brandName}</span>
            </a>
            <p>{t.footerTagline}</p>
          </div>
          {groups.map((g) => (
            <div key={g.title} className="foot-col">
              <p className="foot-title">{g.title}</p>
              <ul>
                {g.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="foot-small">
          <p>{config.footerNote}</p>
          {email ? (
            <p>
              <a href={`mailto:${email}`}>{email}</a>
            </p>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
