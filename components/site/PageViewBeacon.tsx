"use client";

/**
 * Retired. page_view is recorded only by the site's one helper
 * (lib/shipsite-events, mounted through SiteEvents). This component
 * stays so an old import cannot start a second POST to /api/_site/events.
 */
export function PageViewBeacon() {
  return null;
}
