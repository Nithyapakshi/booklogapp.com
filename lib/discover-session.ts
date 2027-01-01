import type { BookSearchResult } from "@/types"

// The Discover session kept in the browser, so a reader comes back to the search they left: the words they typed, the
// picks, and the catalogue row. Stored under booklog.discover:<user id>.
export interface DiscoverSession {
  prompt: string
  asked?: string // the words the books were asked with; the field may have been emptied or edited since
  recommendations: BookSearchResult[] | null
  catalogue: BookSearchResult[] | null
  savedAt: number
}

// A saved search belongs to one visit. An hour without a change is a new visit, so Discover starts fresh.
export const DISCOVER_VISIT_MS = 60 * 60 * 1000
export function isCurrentVisit(savedAt: unknown, now: number): boolean {
  return typeof savedAt === "number" && Number.isFinite(savedAt) && now - savedAt < DISCOVER_VISIT_MS
}

// The catalogue answer arrives after the picks, so the reader may already have changed them: removed a pick, asked for
// more, or cleared the search. The answer must never write back the list it started with, so it only ever adds its own
// row to whatever is stored. Whatever the reader did is newer than the answer and stays exactly as it is.
// Returns null when there is nothing worth keeping, so the caller removes the key.
export function addCatalogueRow(stored: string | null, found: BookSearchResult[], prompt: string): DiscoverSession | null {
  let saved: { prompt?: unknown; asked?: unknown; recommendations?: unknown } | null = null
  try {
    saved = stored ? JSON.parse(stored) : null
  } catch {
    saved = null
  }
  const recommendations = Array.isArray(saved?.recommendations) && saved.recommendations.length
    ? (saved.recommendations as BookSearchResult[]).slice(0, 60)
    : null
  const catalogue = found.length ? found.slice(0, 20) : null
  if (!recommendations && !catalogue) return null
  return {
    prompt: typeof saved?.prompt === "string" ? saved.prompt : prompt,
    asked: typeof saved?.asked === "string" ? saved.asked : prompt,
    recommendations,
    catalogue,
    savedAt: Date.now(),
  }
}
