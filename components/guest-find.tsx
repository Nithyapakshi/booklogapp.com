"use client"

// Find a book first (/home/find): search and look without an account, tap Save, then sign in.
// After sign-in the reader returns to /home/find?resume=<nonce> and the one requested save finishes here,
// once, to Want to Read, only when lib/guest-save.ts matchGuestSave says the request belongs to this account.
// Otherwise the book is shown with a Save button (one tap), or the search box when the book is not known.

import type React from "react"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { useBooks } from "@/lib/book-context"
import { sameBook } from "@/lib/book-identity"
import { searchGuestBooks, type BookSearchResult } from "@/lib/google-books-api"
import { readsLikePhrase } from "@/lib/search-intent"
import { getGuestAIBookRecommendations, guestAILeft } from "@/app/actions/ai-recommendations"
import { guestDeviceId } from "@/lib/guest-ai"
import { track } from "@/lib/usage"
import { guestNonceFromReturn, guestReturnPath, matchGuestSave, newNonce, readGuestSave, writeGuestSave, type GuestBook } from "@/lib/guest-save"

const AMBER = "var(--bl-c17f3e)", INK = "var(--bl-1a1208)", MUTED = "var(--bl-6b5c42)", LINE = "var(--bl-e0d5c4)"
const sans = { fontFamily: "'DM Sans', sans-serif" }
const serif = { fontFamily: "Georgia, serif" }
const primary: React.CSSProperties = { display: "block", width: "100%", minHeight: 48, border: 0, borderRadius: 8, background: AMBER, color: "var(--bl-primary-ink)", fontSize: 15, fontWeight: 600, cursor: "pointer", textAlign: "center", textDecoration: "none", lineHeight: "48px", ...sans }
const secondary: React.CSSProperties = { ...primary, background: "var(--bl-fff)", color: INK, border: "1px solid var(--bl-d4c5a9)", lineHeight: "46px" }
const linkStyle: React.CSSProperties = { color: AMBER, fontWeight: 600 }
const tones = {
  ok: { background: "var(--bl-eef4ea, #eef4ea)", border: "1px solid #b9cfae", color: "#2f5226" },
  info: { background: "var(--bl-f5ede0)", border: "1px solid var(--bl-e0c9a8)", color: "var(--bl-7a5530)" },
  bad: { background: "var(--bl-fdf2f2)", border: "1px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)" },
}
function Note({ tone, title, children }: { tone: keyof typeof tones; title: string; children?: React.ReactNode }) {
  return <div role={tone === "bad" ? "alert" : "status"} style={{ ...tones[tone], borderRadius: 8, padding: "12px 14px", fontSize: 14, lineHeight: 1.45 }}><strong>{title}</strong>{children && <><br />{children}</>}</div>
}
const httpsCover = (c?: string) => (c || "").replace(/^http:\/\//, "https://")
const toGuestBook = (b: BookSearchResult): GuestBook => ({ id: b.id, title: b.title, author: b.author, cover: httpsCover(b.cover), description: b.description || undefined, publishedYear: b.publishedYear, genre: (b as any).genre || undefined })

function Cover({ book, width }: { book: GuestBook; width: number }) {
  const h = Math.round(width * 1.45)
  return book.cover
    ? <img src={book.cover} alt="" width={width} height={h} style={{ width, height: h, objectFit: "cover", borderRadius: 3, flexShrink: 0, boxShadow: width > 60 ? "0 10px 18px rgba(0,0,0,.16)" : undefined }} />
    : <span aria-hidden="true" style={{ width, height: h, borderRadius: 3, flexShrink: 0, background: "var(--bl-f5ede0)", border: `1px solid ${LINE}`, display: "grid", placeItems: "center", padding: 6, fontSize: 10, textAlign: "center", ...serif }}>{width > 60 ? book.title : ""}</span>
}
function BigBook({ book }: { book: GuestBook }) {
  return <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
    <Cover book={book} width={150} />
    <div><h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.2, fontWeight: 400, color: INK, ...serif }}>{book.title}</h1>
      <p style={{ margin: "6px 0 0", fontSize: 15, color: MUTED }}>{book.author}</p></div>
  </div>
}


// After the model has failed twice, the catalogue can still answer with the books closest to what was typed: the
// longest meaningful words, tried one at a time, at most three results. It is not a substitute for a real answer,
// it is just something to look at instead of an error message (owner, 29 Dec).
const CLOSE_STOPWORDS = new Set(["the", "and", "for", "with", "that", "this", "about", "book", "books", "novel", "novels", "read", "reading", "like", "some", "from", "have", "want", "story", "stories", "feel", "feels", "something", "anything", "good", "great", "best", "you", "your", "them", "they", "give", "find"])
async function closestBooks(q: string): Promise<BookSearchResult[]> {
  const words = q.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 3 && !CLOSE_STOPWORDS.has(w))
  for (const w of words.slice(0, 3)) {
    try { const found = await searchGuestBooks(w); if (found.length) return found.slice(0, 3) } catch {}
  }
  return []
}

type Phase = "search" | "book" | "checking" | "saving" | "saved" | "already" | "failed" | "resume" | "signed_out_resume"

export function GuestFind() {
  const router = useRouter()
  const params = useSearchParams()
  const q = (params.get("q") || "").slice(0, 200)
  const resumeParam = params.get("resume")
  const nonce = resumeParam ? guestNonceFromReturn(`/home/find?resume=${resumeParam}`) : null
  const { user, isLoading } = useAuth()
  const { books, loading, loadError, createBook, reloadBooks } = useBooks()

  const [query, setQuery] = useState(q)
  const [results, setResults] = useState<BookSearchResult[]>([])
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "empty" | "error" | "ai_failed">("idle")
  const [ai, setAi] = useState(false)              // results came from Ask AI, not the catalogue
  const [aiLeft, setAiLeft] = useState<number | null>(null)
  const [close, setClose] = useState<BookSearchResult[]>([])   // catalogue books shown when the model failed twice
  const [attempt, setAttempt] = useState(0)
  const [book, setBook] = useState<GuestBook | null>(null)
  const [phase, setPhase] = useState<Phase>(nonce ? "checking" : "search")
  const [savedId, setSavedId] = useState<string | null>(null)
  const lock = useRef(false), resumed = useRef(false), claimedElsewhere = useRef(false)

  // Search runs when the reader taps Find a book (the address carries ?q=), not on every keystroke.
  useEffect(() => {
    setQuery(q)
    if (q.trim().length < 2) { setResults([]); setSearchState("idle"); setAi(false); return }
    let active = true
    setSearchState("loading")
    // Signed out, and the box reads like a description rather than a title or an author: ask AI. The catalogue
    // only matches titles and authors, so a phrase there is a dead end, and the dead end lands exactly when the
    // visitor has shown intent. Signed-in readers already have Ask AI on their shelf page.
    if (!user && readsLikePhrase(q)) {
      setAi(true)
      const device = guestDeviceId()
      getGuestAIBookRecommendations(device, q).then(found => {
        if (!active) return
        setResults(found.map((b: any) => ({ id: b.id, title: b.title, author: b.author, cover: b.cover || "", genre: b.genre, description: b.description })))
        setSearchState(found.length ? "done" : "empty")
      }, async () => {
        if (!active) return
        setResults([]); setClose([]); setSearchState("ai_failed")
        const left = await guestAILeft(device)
        if (active) setAiLeft(left)
        // A used-up allowance answers the same way every time, so it is not worth a retry.
        if (left === 0) return
        // One retry, then a few close books from the catalogue rather than an error (owner, 29 Dec).
        try {
          const again = await getGuestAIBookRecommendations(device, q)
          if (!active) return
          if (again.length) {
            setResults(again.map((b: any) => ({ id: b.id, title: b.title, author: b.author, cover: b.cover || "", genre: b.genre, description: b.description })))
            setSearchState("done")
            return
          }
        } catch {}
        if (!active) return
        setClose(await closestBooks(q))
      })
      return () => { active = false }
    }
    setAi(false)
    searchGuestBooks(q).then(found => {
      if (!active) return
      const seen = new Set<string>()
      const unique = found.filter(b => { const k = `${b.title.trim().toLowerCase()}||${b.author.trim().toLowerCase()}`; if (seen.has(k)) return false; seen.add(k); return true })
      setResults(unique); setSearchState(unique.length ? "done" : "empty")
    }, () => { if (active) { setResults([]); setSearchState("error") } })
    return () => { active = false }
  }, [q, attempt, user])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = query.trim()
    if (next.length < 2) return
    setPhase("search"); setBook(null)
    if (next === q) setAttempt(a => a + 1)
    else router.replace(`/home/find?q=${encodeURIComponent(next)}`, { scroll: false })
  }

  async function save(target: GuestBook, fromRequest: boolean) {
    if (lock.current || !user || loading || loadError) return
    lock.current = true
    setBook(target); setPhase("saving")
    try {
      const existing = Object.values(books).flat().find(b => sameBook(b, target))
      if (existing) {
        setSavedId(existing.id)
        setPhase(claimedElsewhere.current && existing.status === "queued" ? "saved" : "already")
        if (fromRequest) writeGuestSave(null)
        return
      }
      const result = await createBook({ id: target.id, title: target.title, author: target.author, cover: target.cover, description: target.description, publishedYear: target.publishedYear, genre: target.genre }, "queued", { skipPrompts: true })
      const row = result.books[0]
      setSavedId(row?.id || target.id)
      if (result.outcome === "duplicate") setPhase(claimedElsewhere.current && row?.status === "queued" ? "saved" : "already")
      else { setPhase("saved"); track("book.added_from", { source: "guest_find", shelf: "queued", resumed: fromRequest }) }
      if (fromRequest) writeGuestSave(null)
    } catch {
      setPhase("failed")
      track("guest.save_failed", { resumed: fromRequest })
    } finally {
      lock.current = false
    }
  }

  // "Find another book" and the address bar both go back to /home/find without the resume nonce. This is the same
  // route, so the component stays mounted and its state survives: without this reset the saved card stays on screen
  // and the link looks dead. Keyed on the nonce, so it never fires while the reader is browsing or saving.
  useEffect(() => {
    if (nonce || lock.current) return
    resumed.current = true
    setPhase("search")
    setBook(null)
    setSavedId(null)
  }, [nonce])

  // Back from sign-in: finish the one save the reader asked for, if it is safely theirs.
  useEffect(() => {
    if (!nonce || resumed.current || isLoading) return
    const request = readGuestSave(nonce)
    if (!user) { resumed.current = true; setBook(request?.book || null); setPhase(request ? "signed_out_resume" : "search"); return }
    if (loading) return
    if (loadError) { setBook(request?.book || null); setPhase(request ? "failed" : "search"); return }
    resumed.current = true
    if (request && matchGuestSave(request, nonce, user)) {
      claimedElsewhere.current = !!request.claimedAt
      if (!request.claimedAt) writeGuestSave({ ...request, claimedAt: Date.now() })
      void save(request.book, true)
    } else {
      track("guest.resume_unmatched", { known_book: !!request })
      setBook(request?.book || null); setPhase(request ? "resume" : "search")
    }
  }, [nonce, user, isLoading, loading, loadError]) // eslint-disable-line react-hooks/exhaustive-deps

  function requestSave(target: GuestBook) {
    if (user) { void save(target, false); return }
    const id = newNonce()
    writeGuestSave({ nonce: id, book: target, createdAt: Date.now() })
    router.push(`/signup?next=${encodeURIComponent(guestReturnPath(id))}`)
  }

  const searchForm = (
    <form onSubmit={submit} role="search" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label htmlFor="find-q" style={{ fontSize: 14, fontWeight: 600, color: INK }}>Title, author or a description</label>
      <input id="find-q" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Try Jane Eyre, or describe what you feel like" autoComplete="off" maxLength={200}
        style={{ height: 52, width: "100%", boxSizing: "border-box", border: `1.5px solid ${AMBER}`, borderRadius: 8, background: "var(--bl-fff)", color: INK, fontSize: 16, padding: "0 14px", ...sans }} />
      <button type="submit" style={primary}>Find a book</button>
    </form>
  )
  const returnNext = nonce ? encodeURIComponent(guestReturnPath(nonce)) : ""
  // A signed-in reader opening a book they already have sees that up front instead of a Save button.
  // Undefined while the shelf is still loading, so the card shows its checking state rather than guessing.
  const owned = user && book && !loading ? Object.values(books).flat().find(b => sameBook(b, book)) : undefined

  let body: React.ReactNode
  if (phase === "checking" || (phase === "saving" && !book)) {
    body = <p role="status" style={{ color: MUTED, fontSize: 14 }}>Checking your account...</p>
  } else if (book && (phase === "saving" || phase === "saved" || phase === "already" || phase === "failed")) {
    body = <>
      <BigBook book={book} />
      {phase === "saving" && <><Note tone="info" title="Saving your book...">This takes a moment.</Note><button type="button" disabled style={{ ...primary, opacity: .75, cursor: "default" }}>Saving...</button></>}
      {phase === "saved" && <><Note tone="ok" title="Saved to your shelf">{book.title} is in Want to Read.</Note>
        <Link href={`/books?show=${encodeURIComponent(savedId || book.id)}&welcome=guest`} style={primary}>View my shelf</Link>
        <p style={{ textAlign: "center", margin: 0 }}><a href="/home/find" style={linkStyle}>Find another book</a></p></>}
      {phase === "already" && <><Note tone="info" title={`${book.title} is in your library`} />
        <Link href={`/books?show=${encodeURIComponent(savedId || book.id)}`} style={primary}>View my shelf</Link>
        <p style={{ textAlign: "center", margin: 0 }}><a href="/home/find" style={linkStyle}>Find another book</a></p></>}
      {phase === "failed" && <><Note tone="bad" title={loadError ? "We could not check your shelf" : "You are signed in, but the book was not saved"}>Your account is fine. Please try again.</Note>
        <button type="button" style={primary} onClick={() => { if (loadError) { void reloadBooks(); resumed.current = false; setPhase("checking") } else void save(book, !!nonce) }}>Try saving again</button>
        <p style={{ textAlign: "center", margin: 0 }}><Link href="/books" style={linkStyle}>Go to my shelf</Link></p></>}
    </>
  } else if (phase === "resume" && book) {
    body = <><BigBook book={book} /><Note tone="info" title="You are signed in">This book is not saved yet.</Note>
      <button type="button" style={primary} onClick={() => void save(book, true)}>Save to my shelf</button>
      <p style={{ textAlign: "center", fontSize: 14, color: MUTED, margin: 0 }}>Goes to Want to Read.</p>
      <p style={{ textAlign: "center", margin: 0 }}><Link href="/books" style={linkStyle}>Go to my shelf</Link></p></>
  } else if (phase === "signed_out_resume" && book) {
    body = <><BigBook book={book} /><Note tone="info" title="Not saved yet">Sign in to keep this book on your shelf.</Note>
      <Link href={`/login?next=${returnNext}`} style={primary}>Log in and save</Link>
      <Link href={`/signup?next=${returnNext}`} style={secondary}>Create account and save</Link></>
  } else if (phase === "book" && book) {
    body = <>
      <button type="button" onClick={() => { setPhase("search"); setBook(null) }} style={{ alignSelf: "flex-start", background: "none", border: 0, padding: 0, minHeight: 44, color: AMBER, fontWeight: 600, fontSize: 14, cursor: "pointer", ...sans }}>&larr; Results</button>
      <BigBook book={book} />
      {owned ? <>
        <Note tone="info" title={`${book.title} is in your library`} />
        <Link href={`/books?show=${encodeURIComponent(owned.id)}`} style={primary}>View my shelf</Link>
      </> : <>
        <button type="button" style={primary} onClick={() => requestSave(book)} disabled={!!user && loading}>{user && loading ? "Checking your shelf..." : "Save to my shelf"}</button>
        <p style={{ textAlign: "center", fontSize: 14, color: MUTED, margin: 0 }}>Goes to Want to Read. You can move it later.</p>
      </>}
      {book.description && <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 16 }}><h2 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600, color: INK }}>About this book</h2>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: MUTED, display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{book.description}</p></div>}
    </>
  } else {
    body = <>
      {nonce && user && <Note tone="info" title="You are signed in">Find your book again to save it.</Note>}
      {searchForm}
      {searchState === "idle" && !nonce && <p style={{ margin: 0, fontSize: 13, color: MUTED }}>No account needed to look.</p>}
      {searchState === "loading" && <p role="status" style={{ margin: 0, fontSize: 14, color: MUTED }}>Searching...</p>}
      {searchState === "empty" && <Note tone="info" title={`No books found for "${q}"`}>Check the spelling, or try the author.</Note>}
      {searchState === "ai_failed" && (aiLeft === 0
        ? <><Note tone="info" title="That is today's free searches used">Sign in and you can keep asking.</Note>
          <Link href="/signup" style={primary}>Create a free account</Link></>
        : close.length
          ? <><Note tone="info" title="No suggestions from that just now">Here are the closest books in BookLog.</Note>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {close.map(r => { const g = toGuestBook(r); return <li key={r.id}>
                <button type="button" onClick={() => { setBook(g); setPhase("book"); window.scrollTo({ top: 0 }) }} style={{ display: "flex", gap: 14, alignItems: "center", width: "100%", textAlign: "left", background: "var(--bl-fff)", border: `1px solid ${LINE}`, borderRadius: 10, padding: 12, cursor: "pointer", color: INK, ...sans }}>
                  <Cover book={g} width={46} />
                  <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><span style={{ fontSize: 18, ...serif }}>{g.title}</span><span style={{ fontSize: 13, color: MUTED }}>{g.author}</span></span>
                </button></li> })}
            </ul>
            <button type="button" style={secondary} onClick={() => setAttempt(a => a + 1)}>Try again</button></>
          : <><Note tone="info" title="No suggestions right now">Your words are still in the box. Please try again in a minute.</Note>
            <button type="button" style={secondary} onClick={() => setAttempt(a => a + 1)}>Try again</button></>)}
      {searchState === "error" && <><Note tone="bad" title="Search is not working right now">Your words are still in the box. Please try again in a minute.</Note>
        <button type="button" style={secondary} onClick={() => setAttempt(a => a + 1)}>Try again</button></>}
      {searchState === "done" && <>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: MUTED }}>{ai ? `${results.length} ${results.length === 1 ? "book" : "books"} to try` : `${results.length} ${results.length === 1 ? "book" : "books"} found`}</h2>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          {results.map(r => { const g = toGuestBook(r); return <li key={r.id}>
            <button type="button" onClick={() => { setBook(g); setPhase("book"); window.scrollTo({ top: 0 }) }} style={{ display: "flex", gap: 14, alignItems: "center", width: "100%", textAlign: "left", background: "var(--bl-fff)", border: `1px solid ${LINE}`, borderRadius: 10, padding: 12, cursor: "pointer", color: INK, ...sans }}>
              <Cover book={g} width={46} />
              <span style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}><span style={{ fontSize: 18, ...serif }}>{g.title}</span><span style={{ fontSize: 13, color: MUTED }}>{g.author}</span></span>
            </button></li> })}
        </ul>
        <p style={{ margin: 0, fontSize: 14, color: MUTED }}>{ai ? "Sign in only when you want to save one." : "Not here? Check the spelling or try the author."}</p>
      </>}
      {!user && searchState !== "idle" && <p style={{ margin: 0, fontSize: 14, color: MUTED }}>Ready to start anyway? <Link href="/signup" style={linkStyle}>Create account</Link></p>}
    </>
  }

  return <div style={{ minHeight: "100vh", background: "var(--bl-faf7f2)", color: INK, ...sans }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 64, padding: "0 20px", borderBottom: `1px solid ${LINE}`, maxWidth: 560, margin: "0 auto" }}>
      <Link href="/home" style={{ color: INK, textDecoration: "none", fontSize: 20, ...serif }}>BookLog</Link>
      {user ? <Link href="/books" style={{ color: INK, fontSize: 14 }}>My books</Link> : <Link href="/login" style={{ color: INK, fontSize: 14 }}>Log in</Link>}
    </header>
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "24px 20px 48px", display: "flex", flexDirection: "column", gap: 18 }}>
      {phase === "search" && !book && !nonce && <h1 style={{ margin: 0, fontSize: 26, fontWeight: 400, ...serif }}>Find a book</h1>}
      {body}
    </main>
  </div>
}
