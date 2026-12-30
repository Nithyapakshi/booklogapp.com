import type { MetadataRoute } from "next"
import { PUBLIC_ORIGIN, PUBLIC_DISCOVERY_PATHS, PUBLIC_LAST_MODIFIED } from "@/lib/public-discovery"
import { bookPageUrl } from "@/lib/book-pages"
import { readBookPageSitemap } from "@/lib/book-pages-server"

// Rebuilt hourly, so newly published book pages appear without a release.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = PUBLIC_DISCOVERY_PATHS.map(path => ({ url: `${PUBLIC_ORIGIN}${path}`, lastModified: PUBLIC_LAST_MODIFIED[path] }))
  try {
    const books = await readBookPageSitemap()
    return [...pages, ...books.map(b => ({ url: bookPageUrl(b.slug), lastModified: b.content_updated }))]
  } catch (e) {
    // A release never fails on this list. On a live refresh, throwing keeps the last good sitemap instead.
    if (process.env.NEXT_PHASE === "phase-production-build") return pages
    throw e
  }
}
