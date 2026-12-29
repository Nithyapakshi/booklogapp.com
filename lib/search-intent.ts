// Guest catalogue search: does the words in the box read like a description of a book rather than a title or
// an author? The Find-a-book box matches titles and authors only, so a phrase like "books about lighthouses and
// the sea" finds nothing there. When that happens the find page points the reader to Ask AI, which does
// understand a description. Deliberately conservative: only a multi-word request carrying a "what I want" word
// counts, so a mistyped title keeps the plain "check the spelling" note.

const REQUEST_WORDS = new Set([
  "about", "book", "books", "novel", "novels", "story", "stories", "fiction", "nonfiction", "non-fiction",
  "read", "reads", "reading", "something", "anything", "recommend", "recommends", "recommendation",
  "recommendations", "suggest", "suggests", "suggestion", "suggestions", "similar", "like", "mood", "feel",
  "feeling", "want", "looking", "themed", "vibe", "vibes",
])

export function readsLikePhrase(query: string): boolean {
  const words = (query || "").toLowerCase().replace(/[^a-z0-9\s'-]+/g, " ").split(/\s+/).filter(Boolean)
  if (words.length < 3) return false
  return words.some(w => REQUEST_WORDS.has(w))
}
