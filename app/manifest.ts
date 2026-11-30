import type { MetadataRoute } from "next"

// Web app manifest, served at /manifest.webmanifest. Makes BookLog installable (Chrome/Android).
// No service worker: the installed app is the live website, so updates show on the next open.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BookLog",
    short_name: "BookLog",
    description: "Keep track of your books, organize your collection, and share recommendations with friends.",
    // The library. Signed-in readers land on their shelves; signed-out visitors see the log-in prompt.
    start_url: "/books",
    scope: "/",
    display: "standalone",
    // Light theme --background (hsl 38 44% 96%) and the amber primary from globals.css.
    background_color: "#f9f6f0",
    theme_color: "#c17f3e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
