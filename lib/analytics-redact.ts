// Vercel Web Analytics: clean every page address before it leaves the browser.
// Keeps only the path and the campaign tags (utm_*). Removes sign-in codes, unsubscribe tokens
// and anything after # (Supabase puts tokens there), and masks share codes and usernames in the path,
// so no private code or person's name is sent to Vercel. Pure function, tested in tests/web-analytics.test.cjs.

// Paths whose segments are private codes or names, rewritten to their route shape.
const MASKS: [RegExp, string][] = [
  [/^\/s\/books\/[^/]+/, "/s/books/[code]"],
  [/^\/s\/[^/]+/, "/s/[token]"],
  [/^\/u\/[^/]+/, "/u/[username]"],
]

// Top-level folders in app/. A two-segment path that starts with anything else is a
// single-book share link (/[bookSlug]/[shareCode]) and is masked.
const KNOWN_TOP = new Set([
  "actions", "api", "auth", "best-book-tracker-app", "best-goodreads-alternatives", "book", "bookmory-alternative", "books", "demo", "feedback",
  "forgot-password", "goodreads-alternative", "home", "learn-more", "login", "privacy", "profile",
  "reset-password", "s", "settings", "share-book-recommendations", "signup", "storygraph-alternative", "u", "unsubscribe",
])

export function cleanAnalyticsUrl(raw: string): string {
  let u: URL
  try { u = new URL(raw) } catch { return raw }
  let path = u.pathname
  const masked = MASKS.find(([re]) => re.test(path))
  if (masked) path = path.replace(masked[0], masked[1])
  else {
    const parts = path.split("/").filter(Boolean)
    if (parts.length === 2 && !KNOWN_TOP.has(parts[0])) path = "/[book]/[share]"
  }
  const keep = new URLSearchParams()
  u.searchParams.forEach((v, k) => { if (k.toLowerCase().startsWith("utm_")) keep.append(k, v) })
  const q = keep.toString()
  return `${u.origin}${path}${q ? `?${q}` : ""}`
}

export function beforeSendAnalytics<T extends { url: string }>(event: T): T {
  return { ...event, url: cleanAnalyticsUrl(event.url) }
}
