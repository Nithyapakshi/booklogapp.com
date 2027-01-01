export interface BookSearchResult {
  id: string
  title: string
  author: string
  cover: string
  genre?: string
  description?: string
  publishedYear?: number
}

// Function to clean text from HTML tags and special characters
function cleanText(text: string): string {
  if (!text) return ""

  try {
    // First remove HTML tags
    let cleaned = text.replace(/<\/?[^>]+(>|$)/g, " ")

    // Replace common problematic characters
    cleaned = cleaned.replace(/\*/g, " ")
    cleaned = cleaned.replace(/\n/g, " ")
    cleaned = cleaned.replace(/\r/g, " ")
    cleaned = cleaned.replace(/\t/g, " ")

    // Fix common formatting issues
    cleaned = cleaned.replace(/([a-z])([A-Z])/g, "$1 $2") // Add space between camelCase

    // Replace multiple spaces with a single space
    cleaned = cleaned.replace(/\s+/g, " ")

    // Fix specific patterns
    cleaned = cleaned.replace(/Bestseller More/g, "Bestseller. More")
    cleaned = cleaned.replace(/sold One/g, "sold. One")
    cleaned = cleaned.replace(/year Selected/g, "year. Selected")

    return cleaned.trim()
  } catch (error) {
    console.error("Error cleaning text:", error)
    return text || ""
  }
}

export function normaliseGenre(categories: string[] | undefined): string {
  if (!categories || categories.length === 0) return "General"
  const raw = categories[0].toLowerCase()
  if (raw.includes("fiction") && !raw.includes("non")) return "Fiction"
  if (raw.includes("non-fiction") || raw.includes("nonfiction")) return "Non-fiction"
  if (raw.includes("biograph") || raw.includes("memoir")) return "Biography"
  if (raw.includes("histor")) return "History"
  if (raw.includes("business") || raw.includes("econom") || raw.includes("finance")) return "Business"
  if (raw.includes("science") || raw.includes("technology") || raw.includes("nature")) return "Science"
  if (raw.includes("self-help") || raw.includes("self help") || raw.includes("personal development") || raw.includes("body, mind") || raw.includes("psychology")) return "Self-help"
  if (raw.includes("mystery") || raw.includes("thriller") || raw.includes("crime")) return "Mystery & Thriller"
  if (raw.includes("fantasy") || raw.includes("sci-fi") || raw.includes("science fiction") || raw.includes("speculative")) return "Fantasy & Sci-fi"
  if (raw.includes("romance") || raw.includes("love")) return "Romance"
  if (raw.includes("child") || raw.includes("juvenile") || raw.includes("young adult") || raw.includes("ya")) return "Children's"
  if (raw.includes("philosoph") || raw.includes("religion") || raw.includes("spiritual")) return "Philosophy"
  return "General"
}

// True when `a` is a newer edition of the same book than `b`. A cover matters most (a wrong or missing cover is worse
// than an old year), then the later publication year, then the richer record.
export function isNewerEdition(a: { cover?: string; publishedYear?: number }, b: { cover?: string; publishedYear?: number }, qualityA = 0, qualityB = 0): boolean {
  if (!!a.cover !== !!b.cover) return !!a.cover
  const ya = a.publishedYear || 0, yb = b.publishedYear || 0
  if (ya !== yb) return ya > yb
  return qualityA > qualityB
}

// Books made about another book. They never sit behind an exact title match, unless the reader typed the word.
const DERIVATIVE = /\b(?:workbook|journal|tracker|planner|log ?book|notebook|cheat sheet|quiz|summary|summaries|summarized|study guide|reading guide|companion guide|unofficial|analysis of|notes on|trivia|cliffsnotes|sparknotes|conversation starters|key takeaways|box set|boxed set|collection set)\b/

// "The Reluctant Spy" finds "A Reluctant Spy" by Caldwell and by Goodman: up to this many authors for such a title.
const SAME_TITLE_AUTHORS = 3

// Catalogues spell one author many ways ("Tolkien", "J. R. R. Tolkien", with or without a co-writer or illustrator).
// Same surname and same first initial, or a surname alone, counts as one person. A missing author matches anyone.
function sameAuthor(a: string, b: string): boolean {
  const names = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(",").map(n => n.replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ")).filter(n => n[0])
  const as = names(a), bs = names(b)
  const unknown = (n: string[][]) => !n.length || n[0].join(" ") === "unknown author"
  if (unknown(as) || unknown(bs)) return true
  return as.some(x => bs.some(y => x[x.length - 1] === y[y.length - 1] && (x.length === 1 || y.length === 1 || x[0][0] === y[0][0])))
}

export function rankSearchResults(query: string, books: BookSearchResult[]): BookSearchResult[] {
  const normalise = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  const baseTitle = (s: string) => normalise(s.split(":")[0].replace(/\s*\([^)]*(?:edition|anniversary)[^)]*\)\s*/gi, ""))
  // "The Reluctant Spy" must find "A Reluctant Spy": a leading the / a / an never decides a match. A title that is
  // only an article ("A") is left alone.
  const core = (s: string) => s.replace(/^(?:the|an?) (?=.)/, "")
  const hasPhrase = (text: string, phrase: string) => (" " + text + " ").includes(" " + phrase + " ")
  const q = normalise(query)
  if (!q) return []
  const qCore = core(q)
  const words = qCore.split(" ")
  const ranked = books.map((book, index) => {
    const title = normalise(book.title), base = baseTitle(book.title), author = normalise(book.author)
    const haystack = (title + " " + author).split(" ")
    const coverage = words.filter(w => haystack.some(t => t === w || (w.length >= 3 && t.startsWith(w)))).length / words.length
    const typedTitle = title === q || base === q
    const exactTitle = typedTitle || core(title) === qCore || core(base) === qCore
    const exactAuthor = author === q
    const phrase = title.includes(q) || author.includes(q)
    // The title exactly as typed stays ahead of one that differs only by its article. A reader who typed an article
    // more likely has the wrong one ("A" for "The") than one too many.
    const swapped = qCore !== q && core(base) !== base
    const score = typedTitle ? 120 : exactTitle ? (swapped ? 117 : 115) : exactAuthor ? 110 : phrase ? 85 : Math.round(coverage * 70)
    return { book, index, title, base, author, exactTitle, exactAuthor, score, coverage, quality: Number(!!book.cover) * 4 + Number(!!book.description) * 2 + Number(!!book.publishedYear) }
  }).filter(x => x.score >= 55 && x.coverage >= 0.75)
  const hasExactAuthor = ranked.some(x => x.score === 110)
  const hasExactTitle = !hasExactAuthor && ranked.some(x => x.exactTitle)
  const exactAuthors = ranked.filter(x => x.exactTitle).map(x => normalise(x.book.author.split(",")[0])).filter(a => a && a !== "unknown author")
  // An exact match leads, and other strong matches follow it. Strong means the typed words appear together, as whole
  // words: in the author for an author search (never a biography titled with the name), in the title for a title
  // search. Translations, workbooks and books about the matched book are still left out.
  const strong = (x: typeof ranked[number]) => {
    if (hasExactAuthor) return hasPhrase(x.author, q)
    // Brackets hold a language or a series name, and " / " joins the titles of a bundle: neither is the title itself.
    const plain = normalise(x.book.title.replace(/\([^)]*\)/g, " "))
    if (!hasPhrase(plain, words.length > 1 ? qCore : q) || core(plain) === qCore || x.book.title.includes(" / ")) return false
    if (DERIVATIVE.test(x.title) && !DERIVATIVE.test(q)) return false
    return !exactAuthors.some(a => hasPhrase(x.title, a))
  }
  const isExact = (x: typeof ranked[number]) => hasExactTitle ? x.exactTitle : hasExactAuthor && x.score === 110
  const finalists = hasExactTitle || hasExactAuthor ? ranked.filter(x => isExact(x) || strong(x)) : ranked
  const unique = new Map<string, typeof ranked[number]>()
  const sameTitle: typeof ranked = []
  for (const result of finalists) {
    // An exact title has one lead result whoever the author is (other authors are added below); otherwise different
    // authors are never merged.
    const key = hasExactTitle && isExact(result) ? result.base : core(result.base) + "|" + result.author
    const prev = unique.get(key)
    // Editions of the same title collapse to one result, and the newest edition wins (a cover beats no cover,
    // then the later publication year).
    if (!prev || result.score > prev.score || (result.score === prev.score && result.author === prev.author && isNewerEdition(result.book, prev.book, result.quality, prev.quality))) unique.set(key, result)
    if (hasExactTitle && isExact(result) && result.score < 120) sameTitle.push(result)
  }
  // When the title differs from the typed one by its article, we cannot tell which book is meant, so other authors
  // follow the lead. A title exactly as typed still shows one book: copycats reuse famous titles. Summaries and workbooks under the same title,
  // and other spellings of an author already listed, do not count as different books.
  for (const x of sameTitle) {
    const listed = [...unique.values()].filter(y => y.base === x.base && isExact(y))
    const twin = listed.find(y => sameAuthor(y.book.author, x.book.author))
    if (twin) {
      if (twin !== unique.get(x.base) && twin.author === x.author && isNewerEdition(x.book, twin.book, x.quality, twin.quality)) unique.set(x.base + "|" + x.author, { ...x, index: twin.index })
      continue
    }
    if (listed.length >= SAME_TITLE_AUTHORS || x.book.title.includes(" / ")) continue
    if (DERIVATIVE.test(x.title + " " + x.author) && !DERIVATIVE.test(q)) continue
    if (exactAuthors.some(a => a !== normalise(x.book.author.split(",")[0]) && hasPhrase(x.title, a))) continue
    // Never ahead of the lead, even when the lead is a newer edition found further down.
    unique.set(x.base + "|" + x.author, { ...x, index: Math.max(x.index, unique.get(x.base)!.index + 0.5) })
  }
  const rank = (x: typeof ranked[number]) => isExact(x) ? x.score : Math.min(x.score, 85)
  const sorted = [...unique.values()].sort((a,b) => rank(b)-rank(a) || a.index-b.index)
    // The same book catalogued both with and without its article ("The Hobbit", "Hobbit") shows once.
    .filter((x, i, all) => !all.slice(0, i).some(y => core(y.base) === core(x.base) && y.author === x.author))
  const cutoff = hasExactTitle || hasExactAuthor || !sorted.length ? 55 : Math.max(55, sorted[0].score - 25)
  return sorted.filter(x => x.score >= cutoff).slice(0,5).map(x => ({ ...x.book, title: x.book.title.replace(/\s*\([^)]*(?:edition|anniversary)[^)]*\)\s*/gi, " ").trim() || x.book.title }))
}

// Google Books intermittently answers 503 (and occasionally 429). Retry once so a single bad
// response does not surface as "Search is unavailable" - but when it keeps failing, stop paying
// the retry cost on every search and click: skip Google for 5 minutes (circuit breaker) and let
// the Open Library fallback serve the gap.
let googleDownUntil = 0
const googleDown = () => Date.now() < googleDownUntil
// Marker for the deliberate short-circuit throw: it must never re-arm the breaker, or every
// search during the window would push recovery another 5 minutes out.
const CIRCUIT_OPEN_ERROR = "Google Books circuit open"
async function fetchWithRetry(url: string, attempts = 2): Promise<Response> {
  let last: Response | undefined
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url)
      if (res.ok || (res.status < 500 && res.status !== 429)) return res
      last = res
    } catch (error) {
      if (i === attempts - 1) throw error
    }
    await new Promise((r) => setTimeout(r, 300 * (i + 1) + Math.floor(Math.random() * 200)))
  }
  return last as Response
}

// A search work's cover can belong to a different book. For guest discovery, use only
// the cover of a matching edition returned for that work. With no match, show the placeholder.
function openLibraryCover(doc: { title: string; cover_i?: unknown; editions?: { docs?: unknown } }, editionOnly: boolean): string {
  const normalize = (title: string) => title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  const candidates = Array.isArray(doc.editions?.docs) ? doc.editions.docs : []
  const match = editionOnly ? candidates.find(e =>
    typeof e?.title === "string" && normalize(e.title) === normalize(doc.title) &&
    typeof e.key === "string" && /^\/books\/OL\d+M$/.test(e.key) && Number.isSafeInteger(e.cover_i) && e.cover_i > 0,
  ) : null
  const id = editionOnly ? match?.cover_i : doc.cover_i
  return Number.isSafeInteger(id) && Number(id) > 0 ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : ""
}

// Free fallback used only when Google Books keeps failing: Open Library free-text search. Open Library requires every
// word, so "The Reluctant Spy" never returns "A Reluctant Spy". A search that starts with an article also asks without
// it; the results as typed stay first.
async function openLibrarySearch(query: string, editionOnly: boolean): Promise<BookSearchResult[]> {
  const bare = query.trim().replace(/^(?:the|an?)\s+(?=\S)/i, "")
  const [typed, without] = await Promise.all([
    openLibraryQuery(query, editionOnly),
    bare !== query.trim() ? openLibraryQuery(bare, editionOnly) : Promise.resolve([]),
  ])
  const seen = new Set(typed.map(b => b.id))
  return [...typed, ...without.filter(b => !seen.has(b.id))]
}

async function openLibraryQuery(query: string, editionOnly: boolean): Promise<BookSearchResult[]> {
  try {
    const fields = "key,title,author_name,cover_i,first_publish_year,subject" + (editionOnly ? ",editions,editions.key,editions.title,editions.cover_i" : "")
    const u = new URLSearchParams({ q: query, limit: "20", language: "eng", fields })
    const res = await fetch(`https://openlibrary.org/search.json?${u}`, { cache: "no-store", signal: AbortSignal.timeout(10000) })
    if (!res.ok) return []
    const data = await res.json()
    return (Array.isArray(data.docs) ? data.docs : [])
      .filter((d: any) => d?.title && Array.isArray(d.author_name) && d.author_name.length)
      .map((d: any) => ({
        id: `ol:${d.key}`,
        title: String(d.title),
        author: d.author_name.join(", "),
        cover: openLibraryCover(d, editionOnly),
        description: "",
        publishedYear: d.first_publish_year ? Number(d.first_publish_year) : undefined,
        genre: normaliseGenre(Array.isArray(d.subject) ? d.subject.slice(0, 1) : undefined),
      }))
  } catch { return [] }
}

// Function to search for books
export async function searchBooks(query: string, apiKey = process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY): Promise<BookSearchResult[]> {
  if (!query.trim()) return []
  return rankSearchResults(query, await searchBooksRaw(query, apiKey))
}

export async function searchGuestBooks(query: string): Promise<BookSearchResult[]> {
  if (!query.trim()) return []
  return rankSearchResults(query, await searchBooksRaw(query, undefined, true))
}

// The Google leg on its own: one retried request, mapped to results. It carries no fallback and no circuit breaker,
// so a caller that must not disturb the shared search path (see searchCatalogueMatches) can decide for itself what a
// refusal means. Every other caller goes through searchBooksRaw below, which adds both.
async function googleVolumes(query: string, apiKey: string | undefined): Promise<BookSearchResult[]> {
  const response = await fetchWithRetry(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=20&orderBy=relevance&printType=books&key=${apiKey}`,
  )

  if (!response.ok) {
    throw new Error(`Google Books API error: ${response.status}`)
  }

  const data = await response.json()

  if (!data.items || !Array.isArray(data.items)) {
    return []
  }

  return data.items.map((item: any) => ({
    id: item.id,
    title: item.volumeInfo.title || "Unknown Title",
    author: item.volumeInfo.authors ? item.volumeInfo.authors.join(", ") : "Unknown Author",
    cover: item.volumeInfo.imageLinks?.thumbnail || "",
    description: cleanText(item.volumeInfo.description || ""),
    publishedYear: item.volumeInfo.publishedDate
      ? Number.parseInt(item.volumeInfo.publishedDate.substring(0, 4))
      : undefined,
    genre: normaliseGenre(item.volumeInfo.categories),
  }))
}

// Unranked Google Books results. Used where the caller does its own (fuzzy) matching.
export async function searchBooksRaw(query: string, apiKey = process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY, editionOnly = false): Promise<BookSearchResult[]> {
  if (!query.trim()) return []
  try {
    if (googleDown()) throw new Error(CIRCUIT_OPEN_ERROR)
    return await googleVolumes(query, apiKey)
  } catch (error) {
    if (!(error instanceof Error && error.message === CIRCUIT_OPEN_ERROR)) {
      googleDownUntil = Date.now() + 5 * 60 * 1000
    }
    const fallback = await openLibrarySearch(query, editionOnly)
    if (fallback.length) return fallback
    throw error instanceof Error ? error : new Error("Book search failed")
  }
}

// Function to get a book by ID
export async function getBookById(id: string, apiKey = process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY): Promise<BookSearchResult | null> {
  if (googleDown()) return null
  try {
    const response = await fetchWithRetry(`https://www.googleapis.com/books/v1/volumes/${id}?key=${apiKey}`)

    if (!response.ok) {
      throw new Error(`Google Books API error: ${response.status}`)
    }

    const item = await response.json()

    if (!item || !item.volumeInfo) {
      return null
    }

    return {
      id: item.id,
      title: item.volumeInfo.title || "Unknown Title",
      author: item.volumeInfo.authors ? item.volumeInfo.authors.join(", ") : "Unknown Author",
      cover: item.volumeInfo.imageLinks?.thumbnail || "",
      description: cleanText(item.volumeInfo.description || ""),
      publishedYear: item.volumeInfo.publishedDate
        ? Number.parseInt(item.volumeInfo.publishedDate.substring(0, 4))
        : undefined,
      genre: normaliseGenre(item.volumeInfo.categories),
    }
  } catch (error) {
    console.error("Error getting book by ID:", error)
    return null
  }
}

// Catalogue matches for one query, for the Discover page's section under the AI picks. Google Books answers first
// (relevance ordered) and Open Library answers alongside it, not only when Google fails: a book can sit in one
// catalogue and be missing from the other, and The Reluctant Spy by David Goodman is in Open Library and absent
// from Google Books (owner, 1 Jan 2027). Both lists are ranked together by the same rules the Find-a-book box
// uses, so the typed title still leads, editions listed twice collapse to one card, and workbooks stay out.
// It runs on the server, so it uses the server key: the browser key is HTTP-referrer locked to the site's own pages
// (CLAUDE.md) and a server call has no referrer to show, so Google would refuse it. It also never arms the shared
// circuit breaker: a catalogue miss is a nice-to-have, and it must not be the thing that hides Google from the
// reader's own Find-a-book search for five minutes.
export async function searchCatalogueMatches(query: string, apiKey = process.env.GOOGLE_BOOKS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY): Promise<BookSearchResult[]> {
  if (!query.trim()) return []
  // An open circuit is respected (no point paying the refusal twice) but never armed here: this call must not be the
  // reason the reader's own search loses Google for five minutes.
  let googleFailed = googleDown()
  const [google, openLibrary] = await Promise.all([
    googleFailed
      ? Promise.resolve([] as BookSearchResult[])
      : googleVolumes(query, apiKey).catch(() => { googleFailed = true; return [] as BookSearchResult[] }),
    openLibrarySearch(query, true).catch(() => [] as BookSearchResult[]),
  ])
  const ranked = rankSearchResults(query, [...google, ...openLibrary])
  // Google refused and Open Library found nothing: that is "we could not look", not "there is nothing". The caller
  // needs the difference, or it remembers a bad minute as an empty catalogue for hours.
  if (!ranked.length && googleFailed) throw new Error("Catalogue lookup failed")
  return ranked
}
