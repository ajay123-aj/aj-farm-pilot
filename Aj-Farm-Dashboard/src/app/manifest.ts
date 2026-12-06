import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Web app manifest: "Add to home screen" name, colours and icons. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.shortName,
    description: SITE.description,
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f3f5ee",
    theme_color: SITE.themeColor,
    lang: "en-IN",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
