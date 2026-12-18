import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Study Atlas",
    short_name: "Study Atlas",
    description: "A focused workspace for notes, flashcards, revision, and study planning.",
    start_url: absoluteUrl("/account"),
    scope: absoluteUrl("/"),
    display: "standalone",
    background_color: "#dfe2ef",
    theme_color: "#dfe2ef",
    icons: [
      {
        src: "/brand/app-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/app-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
