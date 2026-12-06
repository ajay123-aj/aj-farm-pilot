import type { MetadataRoute } from "next";
import { SITE, siteUrl } from "@/lib/site";

/** /robots.txt: the public pages may be indexed; the dashboard and API are private. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/"] }],
    sitemap: siteUrl("/sitemap.xml"),
    host: SITE.url,
  };
}
