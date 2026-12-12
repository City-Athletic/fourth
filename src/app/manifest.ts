import type { MetadataRoute } from "next";

// Lets people add Fourth to their home screen (needed for push on iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fourth",
    short_name: "Fourth",
    description: "Your padel group's concierge.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f3ec",
    theme_color: "#1e4d3b",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
