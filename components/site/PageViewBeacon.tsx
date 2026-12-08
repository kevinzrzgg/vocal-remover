"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isPreviewDeployment } from "@/lib/site-config";

/** First-party page_view beacon. Only a production deployment records visits;
 *  preview never sends one. It never affects rendering and swallows its own
 *  errors. Static exports have no client-side navigation between routes, so a
 *  change of pathname (soft navigation, if one is ever added) is watched too. */
export function PageViewBeacon() {
  const production = !isPreviewDeployment();
  const pathname = usePathname() || "/";
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!production) return;
    const route = pathname || "/";
    const entrance = lastPath.current === null;
    lastPath.current = route;
    try {
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "page_view",
          path: route,
          props: { entrance, environment: "production" },
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never block or alter rendering.
    }
  }, [production, pathname]);

  return null;
}
