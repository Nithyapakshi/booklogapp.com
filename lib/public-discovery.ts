// Only the public product-information pages belong in discovery feeds.
// robots.txt is crawl guidance, not authorization or a substitute for access controls.
export const PUBLIC_ORIGIN = "https://www.booklogapp.com"
export const HOME_TITLE = "BookLog | Book Tracker & Reading Log"
export const HOME_DESCRIPTION = "BookLog is a free web app to track the books you read, keep ratings and notes, share recommendations, and get picks based on your library and mood."
export const PUBLIC_DISCOVERY_PATHS = ["/home", "/goodreads-alternative", "/best-goodreads-alternatives", "/storygraph-alternative", "/bookmory-alternative", "/best-book-tracker-app", "/share-book-recommendations", "/free-book-tracker", "/track-books-i-have-read", "/book-tracker-import-export", "/contact", "/privacy"] as const

// Sitemap lastmod: the date each page's content last changed (YYYY-MM-DD).
// Update the date in the same PR whenever a page's text or structured data changes.
export const PUBLIC_LAST_MODIFIED: Record<(typeof PUBLIC_DISCOVERY_PATHS)[number], string> = {
  "/home": "2026-12-29",
  "/goodreads-alternative": "2026-12-29",
  "/storygraph-alternative": "2026-12-01",
  "/bookmory-alternative": "2026-12-01",
  "/best-goodreads-alternatives": "2026-12-31",
  "/best-book-tracker-app": "2026-12-29",
  "/share-book-recommendations": "2026-12-29",
  "/free-book-tracker": "2026-12-31",
  "/track-books-i-have-read": "2026-12-31",
  "/book-tracker-import-export": "2026-12-31",
  "/contact": "2026-12-31",
  "/privacy": "2026-11-28",
}
