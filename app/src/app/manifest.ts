import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lode",
    short_name: "Lode",
    description: "Lecture notes, a study plan and exam practice from your own course.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff9f0",
    theme_color: "#1a1424",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
