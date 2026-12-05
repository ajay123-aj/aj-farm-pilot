"use client";

import { useEffect } from "react";

/** Tells the server about this page view once (Leads page of the super admin). Bots are filtered there. */
export function VisitTracker() {
  useEffect(() => {
    const key = `ajf-visit:${location.pathname}`;
    if (sessionStorage.getItem(key)) return;   // once per tab session
    sessionStorage.setItem(key, "1");
    const q = new URLSearchParams(location.search);
    void fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        path: location.pathname,
        referrer: document.referrer || null,
        utmSource: q.get("utm_source"),
        utmCampaign: q.get("utm_campaign"),
        language: navigator.language,
        screen: `${screen.width}x${screen.height}`,
      }),
    }).catch(() => {});
  }, []);
  return null;
}
