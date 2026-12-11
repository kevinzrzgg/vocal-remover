"use client";

import { useEffect, useState } from "react";

/** Real result rows from shipsite_events for the last 7 days. 0 until the count arrives. */
export function ResultsThisWeek({ label }: { label: string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let gone = false;
    fetch("/api/_site/results-week")
      .then((r) => (r.ok ? r.json() : { results: 0 }))
      .then((body: { results?: number }) => {
        if (gone) return;
        const v = Number(body?.results);
        setN(Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
      })
      .catch(() => {
        if (!gone) setN(0);
      });
    return () => {
      gone = true;
    };
  }, []);
  return <p className="plan-results">{label.replace("{n}", String(n))}</p>;
}
