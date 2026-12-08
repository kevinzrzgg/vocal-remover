"use client";

import { useEffect } from "react";
import { isPreviewDeployment, siteConfig } from "@/lib/site-config";

type AnalyticsTagIds = Partial<Record<"ga4" | "clarity" | "gtm" | "cloudflare", string>> & {
  plausible?: { src?: string; domain?: string };
};

declare global {
  interface Window {
    dataLayer: unknown[] & IArguments[];
    gtag: (...args: unknown[]) => void;
    clarity: ((...args: unknown[]) => void) & { q?: IArguments[] };
    __shipsiteAnalyticsLoaded?: boolean;
  }
}

function appendScript(src: string, attrs: Record<string, string> = {}) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

function loadGA4(id: string) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id);
  appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

function loadClarity(id: string) {
  window.clarity =
    window.clarity ||
    function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
  appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(id)}`);
}

function loadGTM(id: string) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`);
}

function loadCloudflare(token: string) {
  appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
    "data-cf-beacon": JSON.stringify({ token }),
  });
}

function loadPlausible(p: { src?: string; domain?: string }) {
  if (!p.src) return;
  appendScript(p.src, p.domain ? { "data-domain": p.domain } : {});
}

/** The owner's analytics tags from lib/site-config.json (analyticsTags),
 *  loaded on the production build only, never on a preview. Each vendor's
 *  bootstrap runs as ordinary code here, never as script text. */
export function AnalyticsTags() {
  const production = !isPreviewDeployment();

  useEffect(() => {
    if (!production || window.__shipsiteAnalyticsLoaded) return;
    window.__shipsiteAnalyticsLoaded = true;
    const tags: AnalyticsTagIds = siteConfig.analyticsTags || {};
    if (typeof tags.ga4 === "string" && tags.ga4) loadGA4(tags.ga4);
    if (typeof tags.clarity === "string" && tags.clarity) loadClarity(tags.clarity);
    if (typeof tags.gtm === "string" && tags.gtm) loadGTM(tags.gtm);
    if (typeof tags.cloudflare === "string" && tags.cloudflare) loadCloudflare(tags.cloudflare);
    if (tags.plausible && typeof tags.plausible === "object") loadPlausible(tags.plausible);
  }, [production]);

  return null;
}
