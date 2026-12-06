// Public site details for SEO (titles, share cards, sitemap, structured data).
// SITE_URL = the address people open, e.g. https://ajfarm.in (no trailing slash). Set it in .env.local
// for production: canonical links, the sitemap and share images use it.

const raw = process.env.SITE_URL?.trim() || "http://localhost:3000";

export const SITE = {
  name: "AJ Farm Pilot",
  shortName: "AJ Farm",
  url: raw.replace(/\/+$/, ""),
  locale: "en_IN",
  title: "Smart Farm Automation & Mobile Pump Controller | AJ Farm Pilot",
  description:
    "Control farm lights and water pumps from your phone. Soil moisture based irrigation, automatic tank level control, drip schedules, dry-run protection and power cut alerts. Built for Indian farms.",
  keywords: [
    "smart farm automation",
    "farm automation India",
    "mobile pump controller",
    "water pump controller app",
    "borewell motor control from mobile",
    "automatic water level controller",
    "tank level sensor",
    "drip irrigation timer",
    "soil moisture sensor",
    "soil moisture based irrigation",
    "automatic irrigation system",
    "smart irrigation controller",
    "soil moisture controller for pump",
    "irrigation automation",
    "dry run protection pump",
    "power cut alert",
    "ESP32 farm controller",
    "IoT agriculture",
    "smart agriculture",
  ],
  themeColor: "#15803d",
} as const;

/** Absolute URL for a path on this site. */
export const siteUrl = (path = "/") => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;
