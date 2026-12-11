import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/account", "/pomodoro"],
      disallow: [
        "/admin",
        "/api",
        "/calendar",
        "/course-track",
        "/flashcards",
        "/library",
        "/notes",
        "/settings",
        "/summaries",
      ],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
