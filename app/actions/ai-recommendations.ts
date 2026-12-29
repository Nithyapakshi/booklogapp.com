"use server"

import Anthropic from "@anthropic-ai/sdk"
import { createClient } from "@supabase/supabase-js"
import { AI_MAX_RETRIES, AI_MAX_TOKENS_LARGE, AI_MAX_TOKENS_SMALL, boundExclude, checkQuery, previewStubText } from "@/lib/ai-bounds"
import { GUEST_AI_LIMIT_MESSAGE, isDeviceId } from "@/lib/guest-ai"


// The model sometimes returns a title a word off the real one: on 29 Dec it gave "The Lighthouse" for Virginia
// Woolf, whose book is "To the Lighthouse", and the exact-title rule left that card with no cover on both lookups.
// These normalise a title to its significant words and let a title that lost or gained a short word still match,
// while the author gate stays exactly as strict as it was. Two multi-word titles must still agree word for word.
const COVER_TITLE_STOPWORDS = new Set(["the", "a", "an", "to", "of", "and", "in", "on", "for", "with", "at", "by"])
const coverTitleWords = (v: string) => (v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter((w) => w && !COVER_TITLE_STOPWORDS.has(w))
function coverTitleClose(candidate: string, want: string): boolean {
  if (candidate === want) return true
  const c = coverTitleWords(candidate), w = coverTitleWords(want)
  if (!c.length || !w.length || Math.min(c.length, w.length) > 1) return false
  const shared = w.filter((x) => c.includes(x)).length
  return shared === Math.min(c.length, w.length) && Math.max(c.length, w.length) <= shared + 1
}

// Function to get a book cover image URL and Google Books ID
async function googleBookCover(title: string, author: string): Promise<{ cover: string; googleId: string; matchedTitle: string }> {
  try {
    const query = encodeURIComponent(`${title} ${author}`)
    const url = `https://www.googleapis.com/books/v1/volumes?q=${query}&maxResults=10&key=${process.env.GOOGLE_BOOKS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY}`
    // Google Books intermittently answers 503; retry a few times. A 429 is the daily quota, so retrying is pointless: give up and let Open Library answer.
    // Each cover lookup gets about 2 seconds in total, so a slow Google never holds up the recommendations.
    const deadline = Date.now() + 2000
    const get = () => fetch(url, { signal: AbortSignal.timeout(Math.max(deadline - Date.now(), 200)) })
    let response = await get()
    for (let attempt = 1; attempt < 4 && (response.status === 503 || response.status >= 500) && Date.now() + 400 * attempt < deadline; attempt++) {
      await new Promise((r) => setTimeout(r, 400 * attempt))
      response = await get()
    }

    if (!response.ok) {
      throw new Error(`Google Books API error: ${response.status}`)
    }

    const data = await response.json()

    if (data.items && data.items.length > 0) {
      // Several editions of the same title come back; use the newest edition of THIS book (same title and author),
      // preferring one that has a cover. Fall back to the first hit when nothing matches cleanly.
      const norm = (v: string) => (v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
      const base = (v: string) => norm(String(v || "").split(":")[0].replace(/\([^)]*\)/g, ""))
      const wantTitle = base(title), wantAuthors = norm(author).split(" ").filter((w) => w.length > 2)
      const matches = data.items.filter((it: any) => {
        const info = it.volumeInfo || {}
        const authors = norm((info.authors || []).join(" "))
        return coverTitleClose(base(info.title), wantTitle) && (!wantAuthors.length || wantAuthors.every((w) => authors.split(" ").includes(w)))
      })
      const year = (it: any) => Number.parseInt(String(it.volumeInfo?.publishedDate || "").slice(0, 4)) || 0
      const pool = matches
      if (!pool.length) return { cover: "", googleId: "", matchedTitle: "" }
      const item = [...pool].sort((a: any, b: any) =>
        Number(!!b.volumeInfo?.imageLinks?.thumbnail) - Number(!!a.volumeInfo?.imageLinks?.thumbnail) || year(b) - year(a))[0]
      return {
        cover: item.volumeInfo.imageLinks?.thumbnail ?? "",
        googleId: item.id ?? "",
        // The catalogue's own title is what the card should show: the model answered "The Lighthouse" for Virginia
        // Woolf, and the edition that matched is "To the Lighthouse" (owner, 29 Dec).
        matchedTitle: typeof item.volumeInfo.title === "string" ? item.volumeInfo.title : "",
      }
    }

    return { cover: "", googleId: "", matchedTitle: "" }
  } catch (error) {
    console.error("Error fetching book cover:", error)
    return { cover: "", googleId: "", matchedTitle: "" }
  }
}

const normText = (v: string) => (v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

// Free fallback. Identity is checked on an English edition, not the work's canonical title.
async function openLibraryCover(title: string, author: string): Promise<string> {
  const deadline = Date.now() + 4000
  let requests = 0
  const authorCache = new Map<string, Promise<boolean>>()
  const base = (v: string) => normText(String(v || '').split(':')[0].replace(/\([^)]*\)/g, ''))
  const authorWords = normText(author).split(' ').filter(w => w.length > 2)
  const matchesAuthor = (v: string) => authorWords.length > 0 && authorWords.every(w => normText(v).split(' ').includes(w))
  const read = async (path: string): Promise<any | null> => {
    if (++requests > 12 || Date.now() >= deadline) return null
    try {
      const res = await fetch(`https://openlibrary.org${path}`, {signal: AbortSignal.timeout(Math.max(1, deadline - Date.now()))})
      return res.ok ? await res.json() : null
    } catch { return null }
  }
  const authorIdMatches = (key: string): Promise<boolean> => {
    if (!/^\/authors\/OL\d+A$/.test(key)) return Promise.resolve(false)
    if (!authorCache.has(key)) authorCache.set(key, read(`${key}.json`).then(a => !!a && [a.name, ...(Array.isArray(a.alternate_names) ? a.alternate_names : [])].some(n => typeof n === 'string' && matchesAuthor(n))))
    return authorCache.get(key)!
  }
  const editionCover = async (e: any, d: any): Promise<string> => {
    if (!e || !coverTitleClose(base(e.title), base(title))) return ''
    const languages = Array.isArray(e.languages) ? e.languages.map((l: any) => l?.key?.split('/').pop()) : e.language
    const cover = Array.isArray(e.covers) ? e.covers.find((n: any) => Number.isSafeInteger(n) && n > 0) : e.cover_i
    if (!Array.isArray(languages) || !languages.includes('eng') || !Number.isSafeInteger(cover) || cover <= 0) return ''
    // A full edition's author IDs take precedence over a work-level display name.
    if (Array.isArray(e.authors) && e.authors.length > 0) {
      const ids = e.authors.slice(0, 4).map((a: any) => a?.key || a?.author?.key)
      if (!(await Promise.all(ids.map(authorIdMatches))).some(Boolean)) return ''
    } else if (!(d.author_name || []).some(matchesAuthor)) {
      const ids = (d.author_key || []).slice(0, 4).map((k: string) => `/authors/${k}`)
      if (!(await Promise.all(ids.map(authorIdMatches))).some(Boolean)) return ''
    }
    return `https://covers.openlibrary.org/b/id/${cover}-M.jpg`
  }
  const fields = 'key,title,author_name,author_key,editions,editions.key,editions.title,editions.language,editions.cover_i'
  const inspect = async (docs: any[]): Promise<string> => {
    for (const d of docs.slice(0, 5)) {
      for (const e of (d.editions?.docs || []).slice(0, 5)) {
        const cover = await editionCover(e, d)
        if (cover) return cover
      }
      // The search embeds only its first edition. Look beyond it only after binding the author.
      const known = (d.author_name || []).some(matchesAuthor) || (await Promise.all((d.author_key || []).slice(0, 4).map((k: string) => authorIdMatches(`/authors/${k}`)))).some(Boolean)
      if (!known || !/^\/works\/OL\d+W$/.test(d.key)) continue
      const editions = await read(`${d.key}/editions.json?limit=100`)
      for (const e of (editions?.entries || []).slice(0, 100)) {
        const cover = await editionCover(e, d)
        if (cover) return cover
      }
    }
    return ''
  }
  try {
    const q = `title:"${title.replace(/"/g, '')}" author:"${author.replace(/"/g, '')}" language:eng`
    const exact = await read(`/search.json?${new URLSearchParams({q, lang:'en', limit:'5', fields})}`)
    const found = await inspect(exact?.docs || [])
    if (found) return found
    // A transliterated author can be absent from search's display name. Resolve aliases by ID.
    const broad = await read(`/search.json?${new URLSearchParams({title, lang:'en', limit:'5', fields})}`)
    return await inspect(broad?.docs || [])
  } catch { return '' }
}

async function getBookCoverUrl(title: string, author: string): Promise<{ cover: string; googleId: string; matchedTitle: string }> {
  const g = await googleBookCover(title, author)
  if (g.cover) return g
  return { cover: await openLibraryCover(title, author), googleId: g.googleId, matchedTitle: g.matchedTitle }
}

type MessagesClient = { messages: { create: (args: any) => Promise<{ content: { type: string; text?: string }[] }> } }

// Preview never reaches the paid API: it gets a stand-in client that returns a fixed, valid model reply, so the
// whole flow (parse, filters, covers, rendering) can be tested with zero spend. The real client is built only
// outside preview, with retries fixed in code.
function aiClient(): MessagesClient {
  if (process.env.VERCEL_ENV === "preview") {
    return { messages: { create: async () => ({ content: [{ type: "text", text: previewStubText() }] }) } }
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("Anthropic API key is missing. Please add it to your environment variables.")
  }
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: AI_MAX_RETRIES }) as unknown as MessagesClient
}

// Every check that can refuse runs BEFORE the model is called: input bounds, then ask_ai_allow through the
// database. PostgREST checks the token's signature and expiry; the function checks the token's session still exists
// (revoked or signed-out sessions are refused at once), that the user is not banned, and the demo cap (real readers
// are never capped). Nothing is cached. No Auth-server call, so the server's /auth/v1/user rate-limit bucket is
// not used by Ask AI.
// If the gate function cannot be called: fail closed, except when the demo_accounts table itself does not exist
// (code released before its migration). Only then is the old Auth-server check used, and no demo account can exist.
const MISSING_TABLE = new Set(["42P01", "PGRST205"])
async function allowedToAsk(accessToken: unknown): Promise<boolean> {
  if (typeof accessToken !== "string" || !accessToken || accessToken.length > 10000) return false
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return false
  const db = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${accessToken}` } } })
  const { data: allowed, error: gateError } = await db.rpc("ask_ai_allow")
  if (!gateError) return allowed === true
  const { error: markerError } = await db.from("demo_accounts").select("user_id").limit(1)
  if (!markerError || !MISSING_TABLE.has(String(markerError.code))) return false
  const { data: auth, error: authError } = await db.auth.getUser(accessToken)
  return !authError && !!auth?.user
}

export async function getAIBookRecommendations(accessToken: string, query: string, exclude: string[] = [], count: number = 5) {
  const howMany = Math.min(Math.max(Math.floor(Number(count)) || 5, 1), 15)
  try {
    const request = checkQuery(query)
    if (request === null) throw new Error("Ask AI request is empty or too long.")
    if (!(await allowedToAsk(accessToken))) throw new Error("Sign in to use Ask AI.")
    return await recommendBooks(request, howMany, boundExclude(exclude))
  } catch (error) {
    console.error("Error getting AI recommendations:", error instanceof Error ? error.message : String(error), error)
    throw error
  }
}

// The model call itself, shared by signed-in readers and signed-out guests. Each caller has already passed its own
// gate, and every input is bounded above, so one call still has a fixed ceiling.
async function recommendBooks(request: string, howMany: number, exclude: string[]): Promise<any[]> {
  const client = aiClient()

  const message = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: howMany > 5 ? AI_MAX_TOKENS_LARGE : AI_MAX_TOKENS_SMALL,
    system: "You are a literary expert who creates accurate book recommendations. You never pad a list with loosely related books.",
    messages: [
      {
        role: "user",
        content: `Recommend up to ${howMany} books for the request below.

How to read the request:
- Mood/genre phrases such as "books about dark literary fiction" are taste requests, not named subjects.
- If it names a person, company, event or topic ("books about X"), recommend only books that are directly ABOUT that subject (biographies, histories, accounts of it). Do not recommend books about other people or companies, even similar ones, and do not recommend what readers of such books also like.
- If it describes a taste, mood or a book the reader liked, recommend books that truly match its themes, tone and style.
- Return fewer books rather than padding the list with weak matches. Every book must be a real, published book.

For each book give:
- title
- author
- description (2-3 sentences max, well-written, capturing the essence of the book)
- genre
- on_topic: true only if the book is directly about the named subject, or genuinely matches the described taste; otherwise false

Request: ${request}
${exclude.length ? `\nDo not recommend any of these books, the user has already seen them: ${exclude.join('; ')}\n` : ''}

Format the response as a JSON array of objects with title, author, description, genre and on_topic.
Do not include any text outside the JSON array.`,
      },
    ],
  })

  const responseText = message.content[0]?.type === "text" ? message.content[0].text || "" : ""

  // Parse the JSON response
  try {
    // Find the JSON part of the response (in case there's any extra text)
    const jsonMatch = responseText.match(/\[[\s\S]*\]/)
    const jsonText = jsonMatch ? jsonMatch[0] : responseText

    // Drop anything the model itself marked as off-topic, and strip the flag before returning.
    const parsed = JSON.parse(jsonText)
    if (!Array.isArray(parsed)) throw new Error("AI response is not a list")
    // An explicit "about X" request must mention X in title or description as well.
    // Taste/mood queries do not use this subject gate.
    const requestText = request.split(/[.!?]\s+(?=(?:give|include|exclude|avoid|do not|don't|return|show|provide|explain|list|limit|use|please)\b)/i)[0].trim()
    const subject = requestText.match(/\b(?:books?\s+)?(?:about|on)\s+(.+?)[.!?]*$/i)?.[1]?.trim()
    // Genre and mood requests remain taste even when phrased "books about ...".
    // A named subject ("Bezos", "Dark Matter", "J. R. R. Tolkien") is capitalised by the reader and keeps the
    // literal mention gate below. A description ("lighthouses and the sea", "alien societies and gender") is
    // written in lower case and is a taste request: demanding every one of its words in each blurb emptied the
    // list for those, so the model's own on-topic answer stands instead.
    const isNamedSubject = !!subject && /[A-Z]/.test(subject)
    const isTaste = !!subject && (!isNamedSubject || /^(?:(?:dark|literary|uplifting|heartwarming|feel good|character driven|slow burn|historical|psychological|gothic|romantic|dystopian|contemporary|epic|cozy)\s+)*(?:fiction|novels?|romance|fantasy|thrillers?|mystery|horror|comedy|humor|humour|sci fi|science fiction|magical realism)$/i.test(normText(subject)))
    // Filler words carry no subject, and a plural or singular form of the same word still mentions it.
    const subjectStopwords = new Set(["the", "a", "an", "and", "or", "of", "with", "for", "to", "in", "on", "about", "by", "from", "at", "as"])
    const subjectWords = subject && !isTaste ? normText(subject).split(" ").filter(w => w && !subjectStopwords.has(w)) : []
    const mentionsWord = (hay: string[], w: string) => hay.includes(w) || (w.endsWith("s") ? hay.includes(w.slice(0, -1)) : hay.includes(`${w}s`))
    const recommendations = parsed
      .filter((b: any) => b && typeof b.title === "string" && typeof b.author === "string" && b.on_topic === true)
      .filter((b: any) => !subjectWords.length || subjectWords.every(w => mentionsWord(normText(`${b.title} ${b.description || ""}`).split(" "), w)))
      .slice(0, howMany)
      .map(({ on_topic, ...book }: any) => book)

    // Add IDs and fetch cover images for each book, and check the pick is real while we are there. The owner's rule
    // (14 Oct) is that every AI pick's title and author is verified against the catalogue before it renders; it was
    // added after a paid test returned The Kiss Quotient under the wrong author. A Google Books match returns its id
    // even when that edition has no image, and an Open Library match returns a cover only for an English edition of
    // that title by that author. A pick with neither is in neither catalogue, so it is hidden rather than shown: on
    // 29 Dec the model invented "The Eddystone Light" by Susan Cipriano (the real book is by F. Majdalany, 1960).
    const booksWithCovers = (await Promise.all(
      recommendations.map(async (book: any) => {
        const { cover, googleId, matchedTitle } = await getBookCoverUrl(book.title, book.author)
        const stableId = googleId || `ai-rec-${book.title}-${book.author}`.replace(/\s+/g, '-').toLowerCase()
        // Show the catalogue's title when it matched a different one, so a card never carries a title no catalogue has.
        const shownTitle = matchedTitle && matchedTitle.trim() ? matchedTitle : book.title
        return { ...book, title: shownTitle, id: stableId, cover, verified: !!googleId || !!cover }
      }),
    )).filter((book: any) => book.verified || process.env.VERCEL_ENV === "preview").map(({ verified, ...book }: any) => book)
    // Preview never reaches the model: its stand-in client returns a fixed list of real books, so there is nothing to
    // verify and no reason to spend a catalogue lookup on it. The rule applies wherever a model answer is real.

    return booksWithCovers
  } catch (parseError) {
    console.error("Failed to parse AI response:", parseError)
    console.log("Raw response:", responseText)
    throw new Error("Failed to parse AI recommendations")
  }
}

// Signed-out Ask AI. The owner's decision on 29 December 2026 supersedes the 29 November rule that Ask AI needs a
// sign-in: a phrase typed into the guest Find-a-book box is answered without an account, because that dead end
// lands exactly when a visitor has shown intent. Cost is bounded four ways - the same 1000-character input cap as
// signed in, one retry in the client (AI_MAX_RETRIES), five books per request, and a small per-device daily cap
// enforced in the database. The provider's own daily spend limit stays the backstop.

function guestDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return null
  return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
}

// Fail closed: if the cap cannot be checked, no model call is made.
async function guestAllowedToAsk(device: string): Promise<boolean> {
  const db = guestDb()
  if (!db) return false
  const { data, error } = await db.rpc("guest_ai_allow", { p_device: device })
  if (error) {
    console.error("Guest Ask AI cap check failed:", error.message)
    return false
  }
  return data === true
}

export async function getGuestAIBookRecommendations(device: string, query: string) {
  try {
    const request = checkQuery(query)
    if (request === null) throw new Error("Ask AI request is empty or too long.")
    if (!isDeviceId(device)) throw new Error("Ask AI is not available here.")
    if (!(await guestAllowedToAsk(device))) throw new Error(GUEST_AI_LIMIT_MESSAGE)
    return await recommendBooks(request, 5, [])
  } catch (error) {
    console.error("Guest Ask AI failed:", error instanceof Error ? error.message : String(error))
    throw error
  }
}

// Production builds hide server error text from the browser, so after a failure the page asks how much of today's
// allowance is left and words the message from that. Never counts or records anything.
export async function guestAILeft(device: string): Promise<number | null> {
  const db = guestDb()
  if (!db || !isDeviceId(device)) return null
  const { data, error } = await db.rpc("guest_ai_left", { p_device: device })
  return error || typeof data !== "number" ? null : data
}
