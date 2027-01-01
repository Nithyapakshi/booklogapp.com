import type { BookSearchResult } from "@/types"
import { bookKey } from "@/lib/discover-rows"

// One row for a Discover search (owner, 1 Jan 2027): the catalogue's real title and author matches lead, then the AI
// picks follow in the same carousel. A book that lands in both is shown once, where the catalogue put it, so the most
// literal match is never pushed down by a suggestion.
export function mergeSearchRow(catalogue: BookSearchResult[] | null, picks: BookSearchResult[] | null): BookSearchResult[] {
  const out: BookSearchResult[] = []
  const seen = new Set<string>()
  for (const book of [...(catalogue || []), ...(picks || [])]) {
    const key = bookKey(book.title, book.author)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(book)
  }
  return out
}
