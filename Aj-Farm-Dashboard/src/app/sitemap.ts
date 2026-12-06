import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** /sitemap.xml: the public pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: siteUrl("/signup"), changeFrequency: "monthly", priority: 0.7 },
    { url: siteUrl("/login"), changeFrequency: "yearly", priority: 0.3 },
  ];
}
