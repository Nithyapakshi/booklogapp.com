import type { MetadataRoute } from "next"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Search crawlers follow the same public-only policy. This is not access control.
// No private libraries, user profiles, named snapshots, or auth URLs in discovery.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: ["/", "/home", "/book/", "/goodreads-alternative", "/best-goodreads-alternatives", "/storygraph-alternative", "/bookmory-alternative", "/best-book-tracker-app", "/share-book-recommendations", "/free-book-tracker", "/track-books-i-have-read", "/book-tracker-import-export", "/contact", "/privacy"],
      disallow: ["/actions", "/api", "/auth", "/books", "/dashboard", "/demo", "/feedback", "/forgot-password", "/login", "/profile", "/reset-password", "/s/", "/settings", "/signup", "/u/", "/unsubscribe"],
    }],
    sitemap: `${PUBLIC_ORIGIN}/sitemap.xml`,
  }
}
