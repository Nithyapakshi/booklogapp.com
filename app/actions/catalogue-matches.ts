"use server"

// Real catalogue matches for a Discover query, shown under the AI picks. Display only: the AI pipeline is
// untouched, and nothing here is written anywhere.
import { checkQuery } from "@/lib/ai-bounds"
import { searchCatalogueMatches, type BookSearchResult } from "@/lib/google-books-api"

// One Google Books call on the server key and up to two free Open Library calls per query. Both catalogues are free
// of charge; the Google call draws on the same daily quota the rest of the server's catalogue work already uses.
const TTL_MS = 6 * 60 * 60 * 1000   // a real answer stays good for six hours
const EMPTY_TTL_MS = 5 * 60 * 1000  // "nothing matches" is worth asking again sooner
const MAX_ENTRIES = 500
const cache = new Map<string, { at: number; ttl: number; books: BookSearchResult[] }>()

export async function getCatalogueMatches(query: string): Promise<BookSearchResult[]> {
  const request = checkQuery(query)
  if (request === null) return []
  const key = request.trim().toLowerCase().replace(/\s+/g, " ")
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < hit.ttl) return hit.books
  let books: BookSearchResult[]
  try {
    books = await searchCatalogueMatches(request)
  } catch {
    // Both catalogues failed, so the answer is unknown, not empty. Remember nothing: a bad minute must not leave the
    // section blank for the rest of the evening.
    return []
  }
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest) cache.delete(oldest)
  }
  cache.set(key, { at: Date.now(), ttl: books.length ? TTL_MS : EMPTY_TTL_MS, books })
  return books
}
