"use client"
import "./list-row.css"
import { LibraryLoading } from "@/components/library-loading"
import { useNextRead } from "@/hooks/use-next-read"
import { nextReadBook, otherQueued } from "@/lib/next-read"
import { NextReadHeader, NextReadChoice, UpNext, NextReadConfirmation } from "@/components/next-read-controls"
import { QueueShuffle } from "@/components/queue-shuffle"
import { shouldShowShuffle, SHUFFLE_MIN_QUEUED } from "@/lib/queue-shuffle"
import { ProgressLine, ReadingProgressProvider } from "@/components/reading-progress"
import { whatsNextVariant } from "@/lib/reading-progress"
import { readingDatesLabel, cardFinishedAt } from "@/lib/reading-dates"
import { showFirstBookPrompt } from "@/lib/library-empty"
import { sameBook } from "@/lib/book-identity"
import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useBooks, mapTabToStatus } from "@/lib/book-context"
import BookCard, { menuOpensUp, isAlsoRecommended, RecommendedMark } from "@/components/book-card"
import BookSearch from "@/components/book-search"
import { SHELF_LABEL, TAB_FOR_STATUS, TAB_LABEL } from "@/lib/shelf-labels"
import { StarterBooksLine } from "@/components/starter-books"
import type { Book } from "@/types"
import { Sidebar } from "@/components/sidebar"
import { LayoutGrid, List } from "lucide-react"
import { BookDetailsDialog } from "@/components/book-details-dialog"
import { getAIBookRecommendations } from "@/app/actions/ai-recommendations"
import { getCatalogueMatches } from "@/app/actions/catalogue-matches"
import { addCatalogueRow, isCurrentVisit } from "@/lib/discover-session"
import { mergeSearchRow } from "@/lib/discover-search-row"
import type { BookSearchResult } from "@/types"
import { Textarea } from "@/components/ui/textarea"
import { useBooks as useBooksContext, type BookStatus } from "@/lib/book-context"
import { useAuth } from "@/components/auth/auth-provider"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { prefetchAmazonDomain, getAmazonSearchUrl } from "@/lib/amazon-link"
import { useAmazonUrl } from "@/hooks/use-amazon-url"
import { fetchDiscoverCandidates } from "@/app/actions/discover-rows"
import { getFreeSpiritCandidates } from "@/app/actions/free-spirit"
import { buildRowSpecs, assembleRows, takeTopPick, specsSignature, loadDismissals, bookKey, type Candidate, type Dismissed } from "@/lib/discover-rows"
import { mergeRefreshCandidates, refreshStatus } from "@/lib/discover-refresh"
import { ShareButton } from "@/components/share-button"
import { ConfirmRemoveBook } from "@/components/confirm-remove-book"
import { CollectionSharePopup } from "@/components/collection-share-popup"
import { FULL_LIBRARY, type ShareSource } from "@/lib/collection-share"
import { DiscoverRowView, TopPickCard } from "@/components/discover-carousel"
import { FirstRunSurvey } from "@/components/first-run-survey"
import { GuestWelcome } from "@/components/guest-name-prompt"
import { EmailPreferencePrompt } from "@/components/email-preference-prompt"
import { parsePreference, promptToShow, surveyShowsEmailChoice, type MarketingPreference, type PromptVariant } from "@/lib/marketing-consent"
import { StatsTab } from "@/components/stats-tab"
import { GoalCard, GoalLine } from "@/components/reading-goal"
import { useReadingGoal } from "@/hooks/use-reading-goal"
import { GOAL_LINE_MIN_BOOKS } from "@/lib/reading-goal"
import { readingStats } from "@/lib/reading-stats"
import { shouldShowSurvey, isSurveyEligibleUser, latestAnswers, provenanceLine, buildSurveySpecs, type SurveyEvent, type SurveyAnswers } from "@/lib/survey"
import { track, trackDailyOpen } from "@/lib/usage"
import { recordSignupSource } from "@/lib/signup-source"
import { useDemoAccount } from "@/hooks/use-demo-account"
import { DemoBanner } from "@/components/demo-banner"
import { AI_MAX_QUERY_CHARS } from "@/lib/ai-bounds"

const DEMO_LIMIT_MSG = "This demo has used its 15 AI requests for today. They reset daily. Create your own free BookLog account to keep exploring."
// Production builds hide server error text from the browser, so after a failed Ask AI request a demo account asks
// the database whether today's cap is used up. Any problem with that check keeps the normal error text.
async function demoFailureMessage(isDemo: boolean | null, normal: string): Promise<string> {
  if (isDemo !== true) return normal
  try {
    const { data, error } = await createClientSupabaseClient().rpc("demo_ai_left")
    return !error && data === 0 ? DEMO_LIMIT_MSG : normal
  } catch {
    return normal
  }
}
const serif = { fontFamily: "Georgia, 'Times New Roman', serif" }
const sans  = { fontFamily: "'DM Sans', sans-serif" }

function BookListRow({ book, removeBook }: { book: Book; removeBook: (id: string, status: BookStatus, rowId?: string) => void }) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  // List menu: opens upward only when the whole menu (up to 8 items, one can wrap) does not fit below
  // but does fit above. Decided when it opens. Otherwise it opens downward exactly as before.
  const LIST_MENU_HEIGHT = 330
  const listMenuButtonRef = React.useRef<HTMLButtonElement>(null)
  const [menuUp, setMenuUp] = useState(false)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [rating, setRating] = useState<number>(book.selfRating || 0)
  useEffect(() => { setRating(book.selfRating || 0) }, [book.selfRating])
  const { moveBook: moveStoredBook, updateRating, books: shelves } = useBooksContext()
  const alsoRecommended = isAlsoRecommended(book, shelves)
  const amazonUrl = useAmazonUrl(book.title, book.author)

  const handleStarClick = async (star: number) => {
    setWriteError(null)
    try { await updateRating(book.id, star); setRating(star) }
    catch { setWriteError("Rating was not saved. Please try again.") }
  }

  const moveBook = async (status: BookStatus) => {
    if (book.status === status) return
    setWriteError(null)
    try { await moveStoredBook(book, status) }
    catch { setWriteError("Book was not moved. Please try again.") }
    setDropdownOpen(false)
  }

  return (
    <>
      {writeError && <p role="alert" className="col-span-full text-sm text-red-600 dark:text-red-300">{writeError}</p>}
      <div
        data-book-id={book.id}
        className={`bl-list-row flex items-center gap-4 bg-card rounded-lg shadow-sm px-4 py-3 cursor-pointer hover:shadow-md transition-shadow ${(book.status === "completed" || book.status === "recommended") ? "bl-list-row-rated" : ""}`}
        onClick={() => setDialogOpen(true)}
      >
        <div className="w-10 h-14 flex-shrink-0 bg-muted rounded overflow-hidden">
          {book.cover ? (
            <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400 text-xs">?</div>
          )}
        </div>
        <div className="bl-list-details flex-1 min-w-0">
          <p className="bl-list-title font-semibold text-sm truncate" style={sans}>{book.title}</p>
          <p className="bl-list-author text-xs text-muted-foreground truncate" style={sans}>{book.author}</p>
          {readingDatesLabel(book.startedAt, cardFinishedAt(book), book.startedPrecision, book.finishedPrecision) && <p className="bl-list-date text-xs text-gray-400 truncate" style={sans}>{readingDatesLabel(book.startedAt, cardFinishedAt(book), book.startedPrecision, book.finishedPrecision)}</p>}
          {book.genre && (
            <span className="bl-list-genre" style={{
              display: "inline-block",
              maxWidth: "100%",
              overflowWrap: "anywhere",
              verticalAlign: "top",
              fontSize: "10px",
              fontWeight: 500,
              color: "var(--bl-8a5a1e)",
              background: "var(--bl-f5ede0)",
              border: "0.5px solid var(--bl-d4a96a)",
              borderRadius: "10px",
              padding: "2px 7px",
              marginTop: "3px",
              fontFamily: "'DM Sans', sans-serif",
            }}>
              {book.genre}
            </span>
          )}
          <div className="max-w-[260px]"><ProgressLine book={book} compact /></div>
          {alsoRecommended && <RecommendedMark />}
        {(book.status === "queued" || book.status === "recommended") && (
          <a
            className="bl-list-amazon"
            href={amazonUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => { e.stopPropagation(); track("amazon.clicked", { from: "list_row" }, book.id) }}
            style={{
              display: "block",
              fontSize: "11px",
              color: "var(--bl-c17f3e)",
              fontWeight: 500,
              textDecoration: "none",
              marginTop: "5px",
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            Find on Amazon →
          </a>
        )}
        </div>
        {(book.status === "completed" || book.status === "recommended") && (
          <div className="bl-list-stars flex items-center flex-shrink-0" onClick={(e) => e.stopPropagation()}>
            {[1, 2, 3, 4, 5].map((star) => (
              <span
                key={star}
                className={`cursor-pointer text-base md:text-lg ${star <= rating ? "text-amber-400" : "text-muted-foreground/40"}`}
                onClick={() => handleStarClick(star)}
              >
                ★
              </span>
            ))}
          </div>
        )}

        <div className="bl-list-menu relative flex-shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            ref={listMenuButtonRef}
            className="p-1 rounded hover:bg-accent text-muted-foreground"
            onClick={() => { if (!dropdownOpen && listMenuButtonRef.current) setMenuUp(menuOpensUp(listMenuButtonRef.current.getBoundingClientRect(), window.innerHeight, LIST_MENU_HEIGHT)); setDropdownOpen(!dropdownOpen) }}
          >
            •••
          </button>
          {dropdownOpen && (
            <div className={`absolute right-0 ${menuUp ? "bottom-full mb-1" : "mt-1"} w-44 bg-card rounded-md shadow-lg border border-border py-1 z-50`} style={sans}>
              <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={()=>{setDropdownOpen(false); setEditOpen(true); setDialogOpen(true)}}>Edit details</div>
              {book.status !== "reading"     && <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("reading")}>Move to Reading</div>}
              {book.status !== "queued"      && <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("queued")}>Move to Want to Read</div>}
              {book.status !== "completed"   && <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("completed")}>Move to Completed</div>}
              {book.status !== "recommended" && !alsoRecommended && <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" title="Adds this book to My Recommendations" onClick={() => moveBook("recommended")}>&#9733; Recommend</div>}
              {book.status !== "onHold"      && <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("onHold")}>Move to On Hold</div>}
              <div
                className="px-4 py-2 text-sm hover:bg-accent cursor-pointer"
                style={{ color: "var(--bl-c17f3e)" }}
                onClick={(e) => { e.stopPropagation(); track("amazon.clicked", { from: "list_menu" }, book.id); window.open(amazonUrl, "_blank", "noopener,noreferrer"); setDropdownOpen(false) }}
              >Find on Amazon</div>
              <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer text-red-500" onClick={() => { setDropdownOpen(false); setConfirmRemove(true) }}>Remove</div>
            </div>
          )}
          <ConfirmRemoveBook open={confirmRemove} title={book.title} status={book.status} from="list_menu" onCancel={() => setConfirmRemove(false)} onConfirm={async () => { setConfirmRemove(false); setWriteError(null); try { await removeBook(book.id, book.status as BookStatus, book.rowId) } catch { setWriteError("Book was not removed. Please try again.") } }} />
        </div>
      </div>
      <BookDetailsDialog book={book} open={dialogOpen} onClose={() => {setDialogOpen(false); setEditOpen(false)}} mode="view" initialEdit={editOpen} />
    </>
  )
}

function generateBookColor(title: string): string {
  let hash = 0
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash)
  }
  return `hsl(${Math.abs(hash) % 360}, 70%, 80%)`
}

// Ask AI needs the reader's current sign-in, read at click time (refreshed by the client when needed).
async function aiToken(): Promise<string> {
  try {
    const { data } = await createClientSupabaseClient().auth.getSession()
    return data.session?.access_token || ""
  } catch {
    return ""
  }
}

const ASK_AI_COUNT = 8
const ASK_AI_SLOW_MS = 20000

function DiscoverTab() {
  const [prompt, setPrompt] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(false)
  const [recommendations, setRecommendations] = React.useState<BookSearchResult[] | null>(null)
  // Real catalogue matches for the same words, kept apart from the picks so the reader can tell what the model
  // chose from what the catalogues actually hold (owner, 1 Jan 2027).
  const [catalogue, setCatalogue] = React.useState<BookSearchResult[] | null>(null)
  // Which search the catalogue row belongs to, so an answer that arrives late for an older search is dropped.
  const catalogueRun = React.useRef(0)
  // The words the books on screen were asked with. The field can be emptied or edited while they stay, so "Show me
  // more" and the reason shown on a pick go by these, not by the field.
  const askedFor = React.useRef("")
  // Bumped when a new search starts, and again when catalogue matches actually land in front of the picks, so the
  // carousel returns to its start instead of staying where scroll snapping left it. An answer with no matches changes
  // nothing, so it does not bump.
  const [searchRowSeq, setSearchRowSeq] = React.useState(0)
  const [matchRowSeq, setMatchRowSeq] = React.useState(0)
  const [selectedBook, setSelectedBook] = React.useState<BookSearchResult | null>(null)
  const [selectedBookInLibrary, setSelectedBookInLibrary] = React.useState(false)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [isLoadingMore, setIsLoadingMore] = React.useState(false)
  // Ask AI usually answers in 10 to 20 seconds; after 20 s the wait message changes so the reader knows it is still working.
  const [askSlow, setAskSlow] = React.useState(false)
  React.useEffect(() => {
    if (!isLoading) { setAskSlow(false); return }
    const t = setTimeout(() => setAskSlow(true), ASK_AI_SLOW_MS)
    return () => clearTimeout(t)
  }, [isLoading])
  const { user: discoverUser } = useAuth()
  const isDemo = useDemoAccount(discoverUser?.id)
  const discoverKey = discoverUser?.id ? `booklog.discover:${discoverUser.id}` : ""
  const restoredRef = React.useRef("")

  // Restore the last Discover search (words + every book shown) when coming back during the same visit: opening a book
  // or switching tabs keeps it. A later visit starts fresh (owner, 1 Jan 2027). Kept per browser tab, and dropped after
  // an hour because phones keep a tab open for days.
  React.useEffect(() => {
    if (!discoverKey || restoredRef.current === discoverKey) return
    restoredRef.current = discoverKey
    // A link from Find a book carries the reader's words (/books?section=discover&ask=...). They win over the
    // restored last session, so the box holds what they just typed and no stale results sit under it (owner, 30 Dec 2026).
    let carried = ""
    try { carried = (new URLSearchParams(window.location.search).get("ask") || "").trim() } catch {}
    if (carried) { setPrompt(carried.slice(0, AI_MAX_QUERY_CHARS)); setRecommendations(null); return }
    try {
      localStorage.removeItem(discoverKey) // searches saved before 1 Jan 2027 had no end date
    } catch {}
    try {
      const raw = sessionStorage.getItem(discoverKey)
      if (!raw) return
      const saved = JSON.parse(raw)
      if (!isCurrentVisit(saved?.savedAt, Date.now())) { sessionStorage.removeItem(discoverKey); return }
      if (typeof saved?.prompt === "string") setPrompt(saved.prompt)
      askedFor.current = typeof saved?.asked === "string" ? saved.asked : typeof saved?.prompt === "string" ? saved.prompt : ""
      if (Array.isArray(saved?.recommendations) && saved.recommendations.length) setRecommendations(saved.recommendations)
      if (Array.isArray(saved?.catalogue) && saved.catalogue.length) setCatalogue(saved.catalogue)
    } catch {}
  }, [discoverKey])

  const saveDiscover = (nextPrompt: string, nextRecs: BookSearchResult[] | null, nextCatalogue: BookSearchResult[] | null = catalogue) => {
    if (!discoverKey) return
    try {
      const recs = nextRecs && nextRecs.length ? nextRecs.slice(0, 60) : null
      const cat = nextCatalogue && nextCatalogue.length ? nextCatalogue.slice(0, 20) : null
      if (!recs && !cat) sessionStorage.removeItem(discoverKey)
      else sessionStorage.setItem(discoverKey, JSON.stringify({ prompt: nextPrompt, asked: askedFor.current, recommendations: recs, catalogue: cat, savedAt: Date.now() }))
    } catch {}
  }

  // The catalogue answer can land after the reader has already changed the picks, so it is written by adding its row to
  // what is stored rather than by writing back the list it started with.
  const saveCatalogueRow = (found: BookSearchResult[]) => {
    if (!discoverKey) return
    try {
      const next = addCatalogueRow(sessionStorage.getItem(discoverKey), found, prompt)
      if (!next) sessionStorage.removeItem(discoverKey)
      else sessionStorage.setItem(discoverKey, JSON.stringify(next))
    } catch {}
  }

  const { books } = useBooksContext()
  const allMyBooks = React.useMemo(() => Object.values(books).flat(), [books])

  const findInLibrary = (id: string, title: string, author: string) => allMyBooks.find(b => sameBook(b, {id, title, author}))

  const [selectedReason, setSelectedReason] = React.useState<string | undefined>(undefined)
  const [desktop, setDesktop] = React.useState(true)
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)")
    const apply = () => setDesktop(mq.matches)
    apply(); mq.addEventListener("change", apply)
    return () => mq.removeEventListener("change", apply)
  }, [])

  // "Not interested" is remembered on this device and feeds every row (and the AI "show more").
  const dismissKey = discoverUser?.id ? `booklog.discover.dismissed:${discoverUser.id}` : ""
  const [dismissed, setDismissed] = React.useState<Dismissed[]>([])
  React.useEffect(() => {
    if (!dismissKey) return
    try { setDismissed(loadDismissals(localStorage.getItem(dismissKey))) } catch {}
  }, [dismissKey])
  const dismissBook = (title: string, author: string) => {
    track("discover.dismissed")
    const next = [...dismissed.filter(d => d.key !== bookKey(title, author)), { key: bookKey(title, author), author }].slice(-300)
    setDismissed(next)
    try { if (dismissKey) localStorage.setItem(dismissKey, JSON.stringify(next)) } catch {}
  }

  // Personalised rows: which rows qualify comes from the library; candidates come from Google Books (cached 3 days per row set; failed fetches retry after 1h).
  const libForRows = React.useMemo(() => allMyBooks.map(b => ({ id: b.id, title: b.title, author: b.author, status: b.status, selfRating: b.selfRating, genre: b.genre })), [allMyBooks])
  const specs = React.useMemo(() => buildRowSpecs(libForRows), [libForRows])
  const specsSig = specsSignature(specs)
  const [candidates, setCandidates] = React.useState<Record<string, Candidate[]>>({})
  const [rowsLoading, setRowsLoading] = React.useState(false)
  const [rowsTimedOut, setRowsTimedOut] = React.useState(false)
  const [rowsFailed, setRowsFailed] = React.useState(false)
  const [rowsRetry, setRowsRetry] = React.useState(0)
  const rowsOwnerRef = React.useRef("")
  const rowsCacheKey = discoverUser?.id ? `booklog.discover.rows:${discoverUser.id}` : ""
  React.useEffect(() => {
    if (rowsOwnerRef.current !== rowsCacheKey) {
      rowsOwnerRef.current = rowsCacheKey
      setCandidates({}); setRowsLoading(false); setRowsTimedOut(false); setRowsFailed(false)
    }
    if (!rowsCacheKey) return
    if (specs.length === 0) { setCandidates({}); setRowsLoading(false); setRowsFailed(false); return }
    try {
      const saved = JSON.parse(localStorage.getItem(rowsCacheKey) || "null")
      // Cached rows are good for 3 days; the library signature still refreshes them on any shelf change.
      // A partial fetch (some specs came back empty, e.g. a Google Books outage) expires after 1 hour instead.
      const ttl = saved && saved.partial ? 3600 * 1000 : 3 * 24 * 3600 * 1000
      // Restore stale same-user candidates too, but always filter them against the current library/specs.
      if (saved?.candidates) setCandidates(saved.candidates)
      if (!rowsRetry && saved && saved.sig === specsSig && Date.now() - saved.savedAt < ttl && saved.candidates) { setRowsLoading(false); setRowsFailed(!!saved.partial); return }
    } catch {}
    let cancelled = false
    setRowsLoading(true); setRowsTimedOut(false); setRowsFailed(false)
    // A slow request is still loading, not an empty result or a failure.
    const limit = setTimeout(() => { if (!cancelled) setRowsTimedOut(true) }, 10000)
    const t = setTimeout(async () => {
      try {
        // Fetch only the first 6 non-rated specs: 3 visible rows (MAX_ROWS) plus headroom for rows that hide. Raise this slice if MAX_ROWS grows past 3.
        const free = fetchDiscoverCandidates(specs.filter(s => s.kind !== "rated").slice(0, 6), (key, list) => { if (!cancelled && list.length >= 4) setCandidates(prev => ({ ...prev, [key]: list })) })
        const spirit = createClientSupabaseClient().auth.getSession().then(({data}) => getFreeSpiritCandidates(data.session?.access_token || "", specs.filter(s => s.kind === "rated")).then(c => ({ c, failed: false }))).catch(() => ({ c: {} as Record<string, Candidate[]>, failed: true }))
        const [freeRes, spiritRes] = await Promise.all([free, spirit])
        const got = { ...freeRes.candidates, ...spiritRes.c }
        if (cancelled) return
        const partial = freeRes.failed.length > 0 || spiritRes.failed
        const failedKeys = [...freeRes.failed, ...(spiritRes.failed ? specs.filter(s => s.kind === "rated").map(s => s.key) : [])]
        setRowsFailed(partial)
        setCandidates(prev => mergeRefreshCandidates(specs.map(s => s.key), prev, got, failedKeys))
        // Only complete successful refreshes replace the working cache. Failed/partial
        // refreshes keep the last usable cache for a later visit or retry.
        if (!partial) { try { localStorage.setItem(rowsCacheKey, JSON.stringify({ sig: specsSig, savedAt: Date.now(), partial, candidates: got })) } catch {} }
      } catch { if (!cancelled) setRowsFailed(true) }
      finally { if (!cancelled) { setRowsLoading(false); clearTimeout(limit) } }
    }, 400)
    return () => { cancelled = true; clearTimeout(t); clearTimeout(limit) }
  }, [rowsCacheKey, specsSig, rowsRetry])


  // Welcome-survey rows: only when the library yields no row specs at all (a brand-new or tiny library).
  // Answers come from the newest completed survey_events row; candidates from the same subject feed as genre rows.
  const [surveyAnswers, setSurveyAnswers] = React.useState<SurveyAnswers | null>(null)
  const [surveyEditOpen, setSurveyEditOpen] = React.useState(false)
  const [surveyReload, setSurveyReload] = React.useState(0)
  React.useEffect(() => {
    if (!discoverUser?.id) return
    let cancelled = false
    createClientSupabaseClient().from("survey_events").select("event_type,genres,mood,favorite_author,created_at").order("created_at", { ascending: false }).limit(10)
      .then(({ data, error: surveyReadError }) => { if (!cancelled && !surveyReadError) setSurveyAnswers(latestAnswers((data || []) as SurveyEvent[])) })
    return () => { cancelled = true }
  }, [discoverUser?.id, surveyReload])

  const surveySpecs = React.useMemo(() => (specs.length === 0 && surveyAnswers ? buildSurveySpecs(surveyAnswers) : []), [specs.length, surveyAnswers])
  const surveySig = JSON.stringify(surveySpecs.map(s => s.key))
  const surveyCacheKey = discoverUser?.id ? `booklog.discover.surveyrows:${discoverUser.id}` : ""
  const [surveyCandidates, setSurveyCandidates] = React.useState<Record<string, Candidate[]>>({})
  React.useEffect(() => {
    if (!surveyCacheKey || surveySpecs.length === 0) { setSurveyCandidates({}); return }
    try {
      const saved = JSON.parse(localStorage.getItem(surveyCacheKey) || "null")
      const ttl = saved && saved.partial ? 3600 * 1000 : 3 * 24 * 3600 * 1000
      if (saved && saved.sig === surveySig && Date.now() - saved.savedAt < ttl && saved.candidates) { setSurveyCandidates(saved.candidates); return }
    } catch {}
    let cancelled = false
    setSurveyCandidates({})
    const t = setTimeout(async () => {
      try {
        const res = await fetchDiscoverCandidates(surveySpecs.slice(0, 3), (key, list) => { if (!cancelled) setSurveyCandidates(prev => ({ ...prev, [key]: list })) })
        if (cancelled) return
        setSurveyCandidates(res.candidates)
        const partial = res.failed.length > 0
        if (Object.values(res.candidates).some(list => list.length > 0)) { try { localStorage.setItem(surveyCacheKey, JSON.stringify({ sig: surveySig, savedAt: Date.now(), partial, candidates: res.candidates })) } catch {} }
      } catch { if (!cancelled) setSurveyCandidates({}) }
    }, 400)
    return () => { cancelled = true; clearTimeout(t) }
  }, [surveyCacheKey, surveySig])

  // Survey rows skip books already on a shelf and anything dismissed, same as library rows.
  const surveyRows = React.useMemo(() => surveySpecs.map(s => ({
    ...s,
    books: (surveyCandidates[s.key] || [])
      .filter(c => !libForRows.some(lb => bookKey(lb.title, lb.author) === bookKey(c.title, c.author)))
      .filter(c => !dismissed.some(d => d.key === bookKey(c.title, c.author)))
      .slice(0, 15),
  })).filter(r => r.books.length >= 4), [surveySpecs, surveyCandidates, dismissed, libForRows])

  const aiKeys = (recommendations || []).map(r => bookKey(r.title, r.author))
  const builtRows = React.useMemo(() => assembleRows(specs, candidates, libForRows, dismissed, aiKeys), [specs, candidates, libForRows, dismissed, recommendations])
  const { pick: topPick, rows: shownRows } = desktop ? { pick: null, rows: builtRows } : takeTopPick(builtRows)
  const openCandidate = (c: { id: string; title: string; author: string; cover?: string; description?: string; publishedYear?: number; genre?: string }, reason?: string) => {
    const match = findInLibrary(c.id, c.title, c.author)
    setSelectedBook(match ? { ...(c as any), ...match } : (c as any))
    setSelectedBookInLibrary(!!match)
    setSelectedReason(match ? undefined : reason)
    setDialogOpen(true)
  }

  const statusLabel: Record<string, string> = SHELF_LABEL

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim()) return
    const asked = prompt
    const run = ++catalogueRun.current
    setIsLoading(true)
    setError(null)
    // The books from the last search stay on screen while this one runs (owner, 1 Jan 2027): they are replaced the
    // moment the new picks arrive, so asking again never leaves the reader staring at an empty page.
    track("discover.ask_ai")
    try {
      // The picks are the answer the reader is waiting for, so nothing else is allowed in front of them: the AI
      // request goes first, and the catalogue is asked only once the picks are on screen, so a slow catalogue can
      // never hold the loading state or the picks back. It fills in its row when it arrives, and an answer for an
      // older search is dropped.
      const results = await getAIBookRecommendations(await aiToken(), asked, [], ASK_AI_COUNT)
      if (run !== catalogueRun.current) return // cleared while it was running
      askedFor.current = asked
      setRecommendations(results)
      // The old catalogue row belonged to the old words, so it goes with them, and the new books put the row back to
      // its start to show themselves.
      setCatalogue(null)
      setSearchRowSeq(n => n + 1)
      saveDiscover(asked, results, null)
      getCatalogueMatches(asked)
        .then(found => {
          if (run !== catalogueRun.current) return
          setCatalogue(found)
          // Real matches arrive in front of the picks, so the row goes back to its start to show them. An empty answer
          // has nothing to show and leaves the row where it is.
          if (found.length) setMatchRowSeq(n => n + 1)
          saveCatalogueRow(found)
        })
        .catch(() => {})
    } catch (err) {
      if (run !== catalogueRun.current) return
      setError(await demoFailureMessage(isDemo, "Sorry, we couldn't generate recommendations. Please try again."))
    } finally {
      if (run === catalogueRun.current) setIsLoading(false)
    }
  }

  const handleShowMore = async () => {
    const words = askedFor.current || prompt
    if (!words.trim() || !recommendations || isLoadingMore || isLoading) return
    const run = catalogueRun.current
    setIsLoadingMore(true)
    setError(null)
    try {
      const seen = recommendations.map(r => `${r.title} by ${r.author}`)
      track("discover.ask_ai_more")
      const more = await getAIBookRecommendations(await aiToken(), words, [...seen, ...dismissed.slice(-40).map(d => d.key.split("|")[0])], 8)
      if (run !== catalogueRun.current) return // cleared while it was running
      const have = new Set(recommendations.map(r => `${r.title}|${r.author}`.toLowerCase()))
      const fresh = more.filter((r: BookSearchResult) => !have.has(`${r.title}|${r.author}`.toLowerCase()))
      const merged = [...recommendations, ...fresh]
      setRecommendations(merged)
      saveDiscover(prompt, merged, catalogue)
    } catch (err) {
      if (run !== catalogueRun.current) return
      setError(await demoFailureMessage(isDemo, "Sorry, we couldn't load more recommendations. Please try again."))
    } finally {
      if (run === catalogueRun.current) setIsLoadingMore(false)
    }
  }

  // The x in the field empties the words and nothing else (owner, 1 Jan 2027): the books stay on screen until the next
  // search replaces them, so the reader can retype without losing what they were looking at.
  const handleClearField = () => {
    setPrompt("")
    saveDiscover("", recommendations, catalogue)
  }

  // The Clear link clears the words, the books and the saved search, and an answer still on its way is dropped.
  const handleClearHistory = () => {
    if (recommendations || catalogue) track("discover.cleared", { from: "link" })
    catalogueRun.current++
    setRecommendations(null)
    setCatalogue(null)
    setPrompt("")
    setError(null)
    setIsLoading(false)
    setIsLoadingMore(false)
    saveDiscover("", null, null)
  }

  const submitBtn = (label: string) => (
    <button type="submit" disabled={isLoading || !prompt.trim()}
      style={{ padding: "7px 16px", background: isLoading || !prompt.trim() ? "var(--bl-d4a574)" : "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "12px", fontWeight: "500", cursor: isLoading || !prompt.trim() ? "not-allowed" : "pointer", fontFamily: "'DM Sans', sans-serif", whiteSpace: "nowrap" }}>
      {isLoading ? "Generating..." : label}
    </button>
  )
  // A small x inside the field, shown only when there is something to clear. Tapping it empties the
  // field, including a query typed but not yet run, and never submits the form.
  const clearField = (label: string) => prompt ? (
    <button type="button" onClick={() => handleClearField()} aria-label={label}
      style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", display: "grid", placeItems: "center", width: 22, height: 22, padding: 0, border: "none", background: "none", color: "var(--bl-8a7560)", cursor: "pointer" }}>
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  ) : null

  const linkBtn: React.CSSProperties = { fontSize: 11, color: "var(--bl-8a7560)", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", fontFamily: "'DM Sans', sans-serif" }
  // One row for the search: the catalogue's real matches lead, the AI picks follow. A book in both shows once.
  const searchBooks = mergeSearchRow(catalogue, recommendations)
  const searchCards = searchBooks.map((b: BookSearchResult) => ({ id: b.id, title: b.title, author: b.author, cover: b.cover, badge: findInLibrary(b.id, b.title, b.author) ? "In library" : undefined }))
  const hasAnything = !!recommendations || shownRows.length > 0 || !!topPick || surveyRows.length > 0 || searchCards.length > 0
  const rowStatus = refreshStatus(rowsLoading, rowsTimedOut, rowsFailed)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {desktop ? (
        <div style={{ background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "1.25rem" }}>
          <h2 style={{ fontFamily: "Georgia, serif", fontSize: "15px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "0.75rem" }}>Tell us what you like</h2>
          <form onSubmit={handleSubmit}>
            <div style={{ position: "relative", marginBottom: "0.625rem" }}>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="I enjoy literary fiction with strong character development..."
                maxLength={AI_MAX_QUERY_CHARS}
                style={{ width: "100%", minHeight: "70px", maxHeight: "70px", fontSize: "13px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", background: "var(--bl-faf7f2)", color: "var(--bl-1a1208)", resize: "none", paddingRight: prompt ? "28px" : undefined }}
              />
              {clearField("Clear the search")}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>{submitBtn("Get Recommendations")}</div>
          </form>
        </div>
      ) : (
        <form onSubmit={handleSubmit} data-testid="ai-bar" style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--bl-fff)", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: 24, padding: "6px 6px 6px 14px" }}>
          <span style={{ color: "var(--bl-c17f3e)" }}>✦</span>
          <div style={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "center" }}>
            <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Tell us what you are in the mood for" style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 13, color: "var(--bl-1a1208)", fontFamily: "'DM Sans', sans-serif", paddingRight: prompt ? "26px" : undefined }} />
            {clearField("Clear the search")}
          </div>
          {submitBtn("Find me a book")}
        </form>
      )}

      {isDemo === true && (
        <p style={{ fontSize: 11, color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif", margin: "0.25rem 0 0" }}>15 AI requests a day, shared across this demo.</p>
      )}

      {isLoading && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "1rem 0" }}>
          <div style={{ width: "22px", height: "22px", border: "2.5px solid var(--bl-e0d5c4)", borderTopColor: "var(--bl-c17f3e)", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
          <p role="status" style={{ fontSize: "13px", color: "var(--bl-8a7560)" }}>{askSlow ? "Still working, almost there" : "Searching"}</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}
      {error && !isLoading && (
        <div style={{ background: "var(--bl-fdf2f2)", border: "0.5px solid var(--bl-e8c4c4)", borderRadius: "10px", padding: "1.25rem", marginTop: 14 }}>
          <p style={{ fontSize: "13px", color: "var(--bl-a04040)" }}>{error}</p>
        </div>
      )}

      {!isLoading && !error && recommendations && recommendations.length === 0 && searchCards.length === 0 && (
        <div role="status" style={{ background: "var(--bl-f5f0e8)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "1.25rem", marginTop: 14 }}>
          <p style={{ fontSize: "13px", color: "var(--bl-8a7560)" }}>No matches found for this request. Try a different description of what you want to read.</p>
        </div>
      )}

      {searchCards.length > 0 && (
        <DiscoverRowView
          rowKey="search" title="Books matching your search" resetToken={searchRowSeq} revealToken={matchRowSeq}
          books={searchCards} mobile={!desktop} expandable={false}
          onOpen={(b) => {
            // A catalogue match opens as itself, with no AI reason attached; a pick keeps its reason.
            const key = bookKey(b.title, b.author)
            const pick = (recommendations || []).find((x: BookSearchResult) => bookKey(x.title, x.author) === key)
            if (pick) { const words = askedFor.current.trim(); openCandidate(pick, words ? `It matches what you asked for: "${words.slice(0, 120)}".` : undefined); return }
            const match = (catalogue || []).find((x: BookSearchResult) => bookKey(x.title, x.author) === key)
            if (match) openCandidate(match)
          }}
          onDismiss={(b) => {
            // The x removes that one book whichever list it came from, and the saved session follows both lists.
            dismissBook(b.title, b.author)
            const key = bookKey(b.title, b.author)
            const recs = (recommendations || []).filter((x: BookSearchResult) => bookKey(x.title, x.author) !== key)
            const matches = (catalogue || []).filter((x: BookSearchResult) => bookKey(x.title, x.author) !== key)
            setRecommendations(recs.length ? recs : null); setCatalogue(matches.length ? matches : null)
            saveDiscover(prompt, recs.length ? recs : null, matches.length ? matches : null)
          }}
          actions={<>
            <button type="button" style={linkBtn} onClick={handleShowMore} disabled={isLoadingMore || isLoading}>{isLoadingMore ? "Finding more..." : "Show me more"}</button>
            <button type="button" style={linkBtn} onClick={() => handleClearHistory()}>Clear</button>
          </>}
        />
      )}

      {topPick && (
        <TopPickCard book={topPick} reason={topPick.reason}
          onOpen={() => openCandidate(topPick, topPick.reason)}
          onDismiss={() => dismissBook(topPick.title, topPick.author)} />
      )}

      {shownRows.map(r => (
        <DiscoverRowView key={r.key} rowKey={r.key} title={r.title} subtitle={r.subtitle} books={r.books} mobile={!desktop}
          onOpen={(b) => { const c = r.books.find(x => x.id === b.id && x.title === b.title); if (c) openCandidate(c, r.reason) }}
          onDismiss={(b) => dismissBook(b.title, b.author)} />
      ))}

      {surveyAnswers && surveyRows.length > 0 && (
        <p style={{ fontSize: 11, color: "var(--bl-8a7560)", marginTop: 18, fontFamily: "'DM Sans', sans-serif" }}>
          {provenanceLine(surveyAnswers)}{" "}
          <button type="button" style={linkBtn} onClick={() => setSurveyEditOpen(true)}>Edit answers</button>
        </p>
      )}
      {surveyRows.map(r => (
        <DiscoverRowView key={r.key} rowKey={r.key} title={r.title} subtitle={r.subtitle} books={r.books} mobile={!desktop}
          onOpen={(b) => { const c = r.books.find(x => x.id === b.id && x.title === b.title); if (c) openCandidate(c, r.reason) }}
          onDismiss={(b) => dismissBook(b.title, b.author)} />
      ))}
      {surveyEditOpen && discoverUser && (
        <FirstRunSurvey userId={discoverUser.id} initial={surveyAnswers} onFinished={() => { setSurveyEditOpen(false); setSurveyReload(n => n + 1) }} />
      )}

      {rowsLoading && (
        <p style={{ fontSize: 12, color: "var(--bl-8a7560)", marginTop: 18, fontFamily: "'DM Sans', sans-serif" }} role="status">{rowStatus === "slow" ? (shownRows.length || topPick ? "Still loading suggestions. Your earlier picks stay here while we refresh." : "Still loading suggestions. The book sources are taking longer than usual.") : "Finding picks from your library..."}</p>

      )}
      {rowsFailed && !rowsLoading && (
        <div role="status" style={{ fontSize: 12, color: "var(--bl-8a7560)", marginTop: 18 }}>
          {shownRows.length || topPick ? "Some suggestions could not be refreshed. Your earlier picks are still shown. " : "Suggestions could not be loaded. Please try again. "}
          <button type="button" style={linkBtn} onClick={() => setRowsRetry(n => n + 1)}>Retry</button>
        </div>
      )}
      {!hasAnything && !isLoading && !rowsLoading && !rowsFailed && specs.length > 0 && (
        <div style={{ background: "var(--bl-f3ede3)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "1.25rem", marginTop: 14 }}>
          <p role="status" style={{ fontSize: "12px", color: "var(--bl-8a7560)", lineHeight: "1.65" }}>
            Picks from your library appear as you add and rate more books. For now, tell us what you are in the mood for in the box above.
          </p>
        </div>
      )}
      {!hasAnything && !rowsLoading && !isLoading && specs.length === 0 && (
        <div style={{ background: "var(--bl-f3ede3)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "1.25rem", marginTop: 14 }}>
          <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", lineHeight: "1.65" }}>
            Describe what you enjoy above for AI recommendations. Picks based on your library show up here as you read more books by the same author, rate favourites 5 stars, and build up a favourite genre.
          </p>
        </div>
      )}
      <BookDetailsDialog book={selectedBook} open={dialogOpen} onClose={() => setDialogOpen(false)} mode={selectedBookInLibrary ? "view" : "add"} reason={selectedReason} source="discover" />
    </div>
  )
}

const GENRES_INITIAL_COUNT = 5

function GenreFilterRow({ selected, onSelect, expanded, onToggleExpand, genres }: {
  selected: string
  onSelect: (g: string) => void
  expanded: boolean
  onToggleExpand: () => void
  genres: string[]
}) {
  const visibleGenres = expanded ? genres : genres.slice(0, GENRES_INITIAL_COUNT)
  const pillStyle = (g: string): React.CSSProperties => ({
    padding: "4px 12px",
    borderRadius: "20px",
    fontSize: "11px",
    fontWeight: 500,
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontFamily: "'DM Sans', sans-serif",
    background: selected === g ? "var(--bl-f5ede0)" : "transparent",
    color: selected === g ? "var(--bl-8a5a1e)" : "var(--bl-8a7560)",
    border: selected === g ? "1px solid var(--bl-c17f3e)" : "0.5px solid var(--bl-d4c5a9)",
    flexShrink: 0,
  })
  const morePillStyle: React.CSSProperties = {
    padding: "4px 12px",
    borderRadius: "20px",
    fontSize: "11px",
    fontWeight: 500,
    whiteSpace: "nowrap",
    cursor: "pointer",
    fontFamily: "'DM Sans', sans-serif",
    background: "var(--bl-e8e0d5)",
    color: "var(--bl-5a4a38)",
    border: "0.5px solid var(--bl-c8b89a)",
    flexShrink: 0,
  }
  return (
    <>
      {/* Desktop: wrap + More */}
      <div className="hidden md:flex flex-wrap gap-2 items-center" style={{ borderTop: "0.5px solid var(--bl-e0d5c4)", paddingTop: "10px", marginBottom: "12px" }}>
        <span title="Genres come from the books in your library" style={{ fontSize: "11px", color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif", marginRight: "2px" }}>Genre:</span>
        {visibleGenres.map(g => (
          <span key={g} style={pillStyle(g)} onClick={() => onSelect(g)}>{g}</span>
        ))}
        {genres.length > GENRES_INITIAL_COUNT && (
          !expanded
            ? <span style={morePillStyle} onClick={onToggleExpand}>+ More</span>
            : <span style={{ ...morePillStyle, marginLeft: "4px" }} onClick={onToggleExpand}>− Less</span>
        )}
      </div>
      {/* Mobile: horizontal scroll */}
      <div className="md:hidden flex gap-2 overflow-x-auto pb-1 items-center" style={{ borderTop: "0.5px solid var(--bl-e0d5c4)", paddingTop: "10px", marginBottom: "12px", scrollbarWidth: "none" }}>
        <span style={{ fontSize: "11px", color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif", flexShrink: 0 }}>Genre:</span>
        {genres.map(g => (
          <span key={g} style={pillStyle(g)} onClick={() => onSelect(g)}>{g}</span>
        ))}
      </div>
    </>
  )
}

// True when the viewport is at least `px` wide. Starts false on the server and first render.
function useMinWidth(px: number) {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${px}px)`)
    const update = () => setMatches(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [px])
  return matches
}

// Width at which the list view wraps into columns of cards (keep in step with list-row.css).
const LIST_WRAP_MIN_WIDTH = 900

function BooksLibraryContent() {
  const [activeTab, setActiveTab]   = useState("Reading")
  const [sidebarTab, setSidebarTab] = useState("my-books")
  const [viewMode, setViewMode]     = useState<"grid" | "list">("grid")
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState<number | "all">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("booklog-page-size")
      if (saved === "all") return "all"
      const n = parseInt(saved || "")
      if (!isNaN(n)) return n
    }
    return 10
  })
  const [listSearch, setListSearch] = useState("")
  const [myBooksGenreFilter, setMyBooksGenreFilter]               = useState<string>("All")
  const [recommendedGenreFilter, setRecommendedGenreFilter]       = useState<string>("All")
  const [myBooksGenreExpanded, setMyBooksGenreExpanded]           = useState(false)
  const [recommendedGenreExpanded, setRecommendedGenreExpanded]   = useState(false)

  useEffect(() => {
    const savedTab = localStorage.getItem("booklog-active-tab")
    if (savedTab) { setActiveTab(savedTab); localStorage.removeItem("booklog-active-tab") }
    const savedView = localStorage.getItem("booklog-view-mode")
    if (savedView === "list" || savedView === "grid") setViewMode(savedView)
    const section = new URLSearchParams(window.location.search).get("section")
    const linkParams = new URLSearchParams(window.location.search)
    if (linkParams.get("from") === "email") track("email.clicked", { campaign: (linkParams.get("campaign") || "").slice(0, 40), version: (linkParams.get("v") || "").slice(0, 2) })
    if (section === "discover" || section === "recommended" || section === "stats") { setSidebarTab(section); track("nav.opened", { tab: section, via: "link" }) }
    prefetchAmazonDomain()
    trackDailyOpen()
  }, [])

  const { getBooksByStatus, getBookCountByStatus, removeBook, books, loadError, reloadBooks, loading, moveBook } = useBooks()
  const libraryEmpty = showFirstBookPrompt({ loading, loadError, bookCount: Object.values(books).flat().length })
  const searchParams = useSearchParams()
  const requestedBookId = searchParams.get("book")
  // Arrived from a find-a-book-first save (/books?show=<id>&welcome=guest): show the success line and the
  // optional name box, and hold the welcome survey and email card until a later visit. Latched for this page load.
  const guestWelcomeRef = React.useRef(false)
  if (searchParams.get("welcome") === "guest") guestWelcomeRef.current = true
  const guestWelcome = guestWelcomeRef.current
  const [linkedBookId, setLinkedBookId] = useState<string | null>(null)
  useEffect(() => {
    setLinkedBookId(requestedBookId)
  }, [requestedBookId])
  const linkedBook = linkedBookId ? Object.values(books).flat().find(b => b.id === linkedBookId) : null
  // /books?show=<id> (from a shared book's "In your library"): open the shelf and page holding the book, then scroll to it.
  // Separate from ?book=, which opens the details dialog and is used by duplicate warnings.
  const [locateId, setLocateId] = useState<string | null>(null)
  const [locateStage, setLocateStage] = useState<"tab" | "page" | "scroll" | null>(null)
  useEffect(() => { const id = new URLSearchParams(window.location.search).get("show"); if (id) { setLocateId(id); setLocateStage("tab") } }, [])


  const userGenres = React.useMemo(() => {
    const allBooks = Object.values(books).flat()
    const genres = Array.from(new Set(allBooks.map(b => b.genre).filter(Boolean))) as string[]
    genres.sort()
    return ["All", ...genres]
  }, [books])
  const [shareUsername, setShareUsername] = useState("")
  const [sharingOn, setSharingOn]         = useState(false)
  const [shareMode, setShareMode]         = useState<"recommendations" | "full_library">("recommendations")
  const [collectionShareOpen, setCollectionShareOpen] = useState(false)
  const router = useRouter()
  const { user } = useAuth()
  const nextRead = useNextRead(user?.id)
  // Demo libraries (booklogapp.com/demo/<slug>): banner on My Books; no welcome survey, email prompt or signup-source
  // record. The signup-source record would also clear the visitor's stored demo source before they sign up.
  const isDemo = useDemoAccount(user?.id)
  // Yearly reading goal: not for demo libraries (one login shared by every visitor).
  const readingGoal = useReadingGoal(isDemo === false ? user?.id : undefined)
  // The same count the Stats goal card uses, from the books already on the page.
  const goalDone = React.useMemo(() => readingGoal.target === null ? 0 : readingStats(books).finishedThisYear, [books, readingGoal.target])
  // New accounts only: record once which link or site brought them (lib/signup-source.ts).
  useEffect(() => { if (user && isDemo === false) recordSignupSource(user) }, [user?.id, isDemo])
  const [choosingNext, setChoosingNext] = useState(false)
  const [pendingNext, setPendingNext] = useState<string | null>(null)
  const [nextBusy, setNextBusy] = useState(false)
  const [nextError, setNextError] = useState("")
  const pinnedNext = nextReadBook(books.queued, nextRead.id)
  const queuedTab = sidebarTab === "my-books" && activeTab === "Queued"
  useEffect(() => {
    if (!loading && !loadError && nextRead.id && !books.queued.some(book => book.id === nextRead.id)) nextRead.forgetLocally()
  },[loading,loadError,books.queued,nextRead.id])
  const beginNextChoice = () => { setPendingNext(pinnedNext?.id ?? null); setNextError(""); setChoosingNext(true) }
  useEffect(() => { setChoosingNext(false); setPendingNext(null); setNextError("") },[activeTab,sidebarTab,user?.id])
  const saveNextChoice = async () => {
    if (nextBusy || !pendingNext || !books.queued.some(b => b.id === pendingNext)) return
    setNextBusy(true); setNextError("")
    try { await nextRead.save(pendingNext); setChoosingNext(false) }
    catch { setNextError("Next read was not saved. Try again. Your books have not moved.") }
    finally { setNextBusy(false) }
  }
  const makeNextFromShuffle = async (book: Book) => {
    if (nextBusy || !books.queued.some(b => b.id === book.id)) return
    setNextBusy(true); setNextError("")
    try { await nextRead.save(book.id); track("queue.shuffle_next_read",{queued:books.queued.length},book.id) }
    catch { setNextError("Next read was not saved. Try again. Your books have not moved.") }
    finally { setNextBusy(false) }
  }
  const startNext = async () => {
    if (!pinnedNext || nextBusy) return
    setNextBusy(true); setNextError("")
    try {
      const result = await moveBook(pinnedNext,"reading")
      if (result !== "moved") throw new Error("Book was not moved")
      nextRead.forgetLocally()
      setListSearch(""); setMyBooksGenreFilter("All"); setActiveTab("Reading")
    } catch { setNextError("Book was not started. Try again. Your next-read choice is unchanged.") }
    finally { setNextBusy(false) }
  }
  // Wide list view: Up next becomes the first card in the wrapping list instead of a full-width row above it.
  const wideList = useMinWidth(LIST_WRAP_MIN_WIDTH)
  const upNextInList = wideList && viewMode === "list" && queuedTab && !!pinnedNext && !choosingNext
  const upNextCard = upNextInList && pinnedNext ? <UpNext card book={pinnedNext} busy={nextBusy} onStart={() => void startNext()} onChange={beginNextChoice}/> : undefined

  // "What's next?": shown once on the Reading tab after a book is finished from its progress line.
  // Reuses Up next, the queue shuffle, the Queued tab and Discover. Nothing here changes how books move.
  const [whatsNext, setWhatsNext] = useState<{ title: string } | null>(null)
  const chooseOnArrive = React.useRef(false)
  const finishFromProgress = async (book: Book) => {
    const result = await moveBook(book, "completed")
    if (result !== "moved") throw new Error("Book was not moved")
    setNextError("")
    setWhatsNext({ title: book.title })
  }
  const nextVariant = whatsNextVariant(!!pinnedNext, books.queued.length, SHUFFLE_MIN_QUEUED)
  const shownVariant = React.useRef<string | null>(null)
  useEffect(() => {
    if (!whatsNext || nextRead.loading) { if (!whatsNext) shownVariant.current = null; return }
    if (shownVariant.current === nextVariant) return
    shownVariant.current = nextVariant
    track("next.shown", { variant: nextVariant, queued: books.queued.length })
  }, [whatsNext, nextVariant, nextRead.loading, books.queued.length])
  useEffect(() => {
    if (queuedTab && chooseOnArrive.current) { chooseOnArrive.current = false; beginNextChoice() }
  }, [queuedTab])
  const closeWhatsNext = (how: string) => { track("next.dismissed", { how, variant: nextVariant }); setWhatsNext(null) }
  const whatsNextBox = whatsNext && sidebarTab === "my-books" && activeTab === "Reading" && !loading && !loadError && !nextRead.loading ? (
    <section aria-label="What's next?" className="rounded-xl border border-border bg-card px-4 py-3 mt-4 max-w-2xl">
      <div className="flex items-baseline justify-between gap-3">
        <h2 style={{ fontFamily: "Georgia, serif", fontSize: 16 }}>What&apos;s next?</h2>
        <button type="button" className="text-xs text-muted-foreground underline underline-offset-2 min-h-8" onClick={() => closeWhatsNext("not_now")}>Not now</button>
      </div>
      <p className="text-xs text-muted-foreground break-words">You finished {whatsNext.title}.</p>
      {nextVariant === "up_next" && pinnedNext && <div className="[&>section]:border-b-0 [&>section]:mt-3 [&>section]:pb-1">{/* Existing Up next card, without its own bottom rule inside this box */}<UpNext book={pinnedNext} busy={nextBusy} onStart={() => { track("next.started", { variant: "up_next" }, pinnedNext.id); setWhatsNext(null); void startNext() }} onChange={() => { track("next.change", {}); chooseOnArrive.current = true; setWhatsNext(null); setActiveTab("Queued") }}/></div>}
      {nextVariant === "shuffle" && !nextRead.error && <div className="border-t border-border mt-3 [&>section]:border-0 [&>section]:bg-transparent [&>section]:px-0 [&>section]:pb-1 [&>section]:mt-1"><QueueShuffle books={books.queued} busy={nextBusy} onMakeNext={book => void makeNextFromShuffle(book)}/></div>}
      {nextVariant === "choose" && <div className="border-t border-border mt-3 pt-3 text-sm text-muted-foreground">You have {books.queued.length} {books.queued.length === 1 ? "book" : "books"} in Want to Read.<br/><button type="button" className="mt-1 min-h-11 underline underline-offset-2" style={{ color: "var(--bl-c17f3e)" }} onClick={() => { track("next.open_queue", {}); setWhatsNext(null); setActiveTab("Queued") }}>Choose from Want to Read →</button></div>}
      {nextVariant === "discover" && <div className="border-t border-border mt-3 pt-3 text-sm text-muted-foreground">Your queue is empty.<br/><button type="button" className="mt-1 min-h-11 underline underline-offset-2" style={{ color: "var(--bl-c17f3e)" }} onClick={() => { track("next.open_discover", {}); setWhatsNext(null); handleSidebarTab("discover") }}>Find your next book in Discover →</button></div>}
      {nextError && <p role="alert" className="text-sm mt-2 text-red-600 dark:text-red-300">{nextError}</p>}
    </section>
  ) : null

  // Welcome survey: new accounts only, over My Books only; completed/skipped never ask again, the X asks again after 7 days.
  // If the table is missing (migration not applied), the read errors and the survey simply never pops.
  const [surveyEvents, setSurveyEvents] = useState<SurveyEvent[] | null>(null)
  const [surveyOpen, setSurveyOpen] = useState(false)
  const surveyAskedRef = React.useRef(false)
  useEffect(() => {
    if (!user) return
    createClientSupabaseClient().from("survey_events").select("event_type,genres,mood,favorite_author,created_at").order("created_at", { ascending: false }).limit(10)
      .then(({ data, error: surveyReadError }) => { if (!surveyReadError) setSurveyEvents((data || []) as SurveyEvent[]); setSurveyChecked(true) }, () => setSurveyChecked(true))
  }, [user])
  useEffect(() => {
    if (surveyAskedRef.current || surveyEvents === null || isDemo !== false) return
    if (guestWelcomeRef.current) return
    if (sidebarTab === "my-books" && isSurveyEligibleUser(user?.created_at) && shouldShowSurvey(surveyEvents)) { surveyAskedRef.current = true; setSurveyOpen(true) }
  }, [surveyEvents, sidebarTab, isDemo])

  // One-time email preference card (lib/marketing-consent.ts). Over My Books only, once per page load,
  // and never in the same visit as the welcome survey or a shared-book dialog: it waits for a later visit.
  // If the read fails (for example the migration is not applied yet), nothing shows.
  const [surveyChecked, setSurveyChecked] = useState(false)
  const [marketingPref, setMarketingPref] = useState<MarketingPreference | null>(null)
  const [emailPrompt, setEmailPrompt] = useState<PromptVariant | null>(null)
  const emailPromptAskedRef = React.useRef(false)
  useEffect(() => {
    if (!user) return
    createClientSupabaseClient().rpc("get_marketing_preference")
      .then(({ data, error: prefError }) => { if (!prefError) setMarketingPref(parsePreference(data)) }, () => {})
  }, [user])
  useEffect(() => {
    if (emailPromptAskedRef.current) return
    if (guestWelcomeRef.current) return
    const surveyWillShow = surveyEvents !== null && isSurveyEligibleUser(user?.created_at) && shouldShowSurvey(surveyEvents)
    const variant = promptToShow({
      pref: marketingPref, user, onMyBooks: sidebarTab === "my-books",
      otherPopupPending: !surveyChecked || surveyOpen || surveyWillShow || surveyAskedRef.current || !!linkedBook || isDemo !== false,
    })
    // Counted here, where it can only run once per page load, so yes / no / closed rates read true.
    if (variant) { emailPromptAskedRef.current = true; setEmailPrompt(variant); track("email.prompt_shown", { source: variant }) }
  }, [marketingPref, surveyChecked, surveyEvents, surveyOpen, sidebarTab, user, linkedBook, isDemo])

  useEffect(() => {
    async function fetchShareProfile() {
      if (!user) return
      const supabase = createClientSupabaseClient()
      const { data } = await supabase
        .from("profiles")
        .select("username, profile_visibility, share_mode")
        .eq("user_id", user.id)
        .single()
      if (data) {
        setShareUsername(data.username || "")
        setSharingOn(data.profile_visibility === "public")
        setShareMode(data.share_mode === "full_library" ? "full_library" : "recommendations")
      }
    }
    fetchShareProfile()
  }, [user])

  // Share opens one popup (boards 3 and 9). Existing sharers start from their saved choice;
  // their old profile link is left exactly as it is (decision D2), explained in Settings.
  const TAB_SOURCE: Record<string, ShareSource> = { Reading: "reading", Queued: "queued", Completed: "completed" }
  const shareInitialSources: ShareSource[] = sharingOn
    ? (shareMode === "full_library" ? [...FULL_LIBRARY] : ["recommended"])
    : sidebarTab === "recommended" ? ["recommended"] : [TAB_SOURCE[activeTab] || "recommended"]



  const filteredBooks = React.useMemo(() => {
    const genreFilter = sidebarTab === "recommended" ? recommendedGenreFilter : myBooksGenreFilter
    const raw = sidebarTab === "recommended"
      ? getBooksByStatus("recommended")
      : getBooksByStatus(mapTabToStatus(activeTab))
    const visible = activeTab === "Queued" && sidebarTab === "my-books" && !choosingNext ? otherQueued(raw, pinnedNext) : raw
    const byGenre = genreFilter === "All" ? visible : visible.filter(b => b.genre === genreFilter)
    const q = listSearch.trim().toLowerCase()
    return q ? byGenre.filter(b => `${b.title} ${b.author}`.toLowerCase().includes(q)) : byGenre
  }, [activeTab, sidebarTab, books, myBooksGenreFilter, recommendedGenreFilter, listSearch, choosingNext, pinnedNext?.id])
  useEffect(() => { setCurrentPage(1) }, [activeTab, sidebarTab, myBooksGenreFilter, recommendedGenreFilter, listSearch, choosingNext, pinnedNext?.id])

  const tabs = [
    { name: "Reading",   count: getBookCountByStatus("reading")   },
    { name: "Queued",    count: getBookCountByStatus("queued")    },
    { name: "Completed", count: getBookCountByStatus("completed") },
    { name: "On Hold",   count: getBookCountByStatus("onHold")   },
  ]

  const toggleView = (mode: "grid" | "list") => {
    if (mode !== viewMode) track("view.changed", { mode })
    setViewMode(mode)
    localStorage.setItem("booklog-view-mode", mode)
  }

  // A book just added from My Books search or barcode: open the shelf and page holding it and scroll to it
  // (the same locate path as /books?show=<id>), so a new reader sees where it went.
  const openAddedBook = (_status: string, bookId: string) => { setLocateId(bookId); setLocateStage("tab") }

  const handleSidebarTab = (tab: string) => {
    track("nav.opened", { tab })
    setSidebarTab(tab)
    if (tab === "my-books") setActiveTab("Reading")
  }

  const recommendedCount = getBookCountByStatus("recommended")
  const pageTitle =
    sidebarTab === "recommended" ? "My Recommendations" :
    sidebarTab === "discover"    ? "Discover"           :
    sidebarTab === "stats"       ? "Your reading life"  :
    "My Books"

  const viewToggle = (
    <div className="flex items-center gap-1">
      <button onClick={() => toggleView("grid")} className={`p-2 rounded ${viewMode === "grid" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted"}`} title="Grid view"><LayoutGrid size={15} /></button>
      <button onClick={() => toggleView("list")} className={`p-2 rounded ${viewMode === "list" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted"}`} title="List view"><List size={15} /></button>
    </div>
  )

  const totalPages = pageSize === "all" ? 1 : Math.max(1, Math.ceil(filteredBooks.length / (pageSize as number)))
  // Clamp during render, not one effect later: deleting the last item on a
  // later page must immediately show the last remaining valid page.
  const effectivePage = Math.max(1, Math.min(currentPage, totalPages))
  const paginatedBooks = pageSize === "all"
    ? filteredBooks
    : filteredBooks.slice((effectivePage - 1) * (pageSize as number), effectivePage * (pageSize as number))
  useEffect(() => { if (currentPage !== effectivePage) setCurrentPage(effectivePage) }, [currentPage, effectivePage])
  // Declared after the tab-change page reset so the located page wins in the same commit.
  useEffect(() => {
    if (locateStage !== "tab" || !locateId || loading || loadError) return
    const status = (Object.keys(books) as BookStatus[]).find(st => books[st]?.some(x => x.id === locateId))
    if (!status) { setLocateStage(null); window.history.replaceState(null, "", "/books"); return }
    setListSearch(""); setChoosingNext(false)
    if (status === "recommended") { setSidebarTab("recommended"); setRecommendedGenreFilter("All") }
    else { setSidebarTab("my-books"); setMyBooksGenreFilter("All"); setActiveTab(TAB_FOR_STATUS[status] || "Reading") }
    setLocateStage("page")
  }, [locateStage, locateId, loading, loadError, books])
  useEffect(() => {
    if (locateStage !== "page" || !locateId) return
    const index = filteredBooks.findIndex(x => x.id === locateId)
    if (index >= 0 && pageSize !== "all") setCurrentPage(Math.floor(index / pageSize) + 1)
    setLocateStage("scroll")
  }, [locateStage, locateId, filteredBooks, pageSize])
  useEffect(() => {
    if (locateStage !== "scroll" || !locateId) return
    setLocateStage(null)
    window.history.replaceState(null, "", "/books")
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-book-id="${CSS.escape(locateId)}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: "smooth", block: "center" })
      el.style.outline = "2px solid var(--bl-c17f3e)"; el.style.outlineOffset = "3px"
      window.setTimeout(() => { el.style.outline = ""; el.style.outlineOffset = "" }, 2500)
    }, 80)
  }, [locateStage, locateId])

  const handlePageSizeChange = (val: string) => {
    const next = val === "all" ? "all" : parseInt(val)
    setPageSize(next)
    setCurrentPage(1)
    localStorage.setItem("booklog-page-size", val)
  }

  const PaginationBar = () => {
    if (filteredBooks.length === 0) return null
    const start = pageSize === "all" ? 1 : (effectivePage - 1) * (pageSize as number) + 1
    const end   = pageSize === "all" ? filteredBooks.length : Math.min(effectivePage * (pageSize as number), filteredBooks.length)
    const showPages = totalPages > 1

    const pageButtons = () => {
      if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1)
      if (effectivePage <= 3) return [1, 2, 3, null, totalPages]
      if (effectivePage >= totalPages - 2) return [1, null, totalPages - 2, totalPages - 1, totalPages]
      return [1, null, effectivePage - 1, effectivePage, effectivePage + 1, null, totalPages]
    }

    const btnBase: React.CSSProperties = {
      width: "28px", height: "28px", borderRadius: "6px",
      border: "0.5px solid var(--bl-e0d5c4)", background: "transparent",
      display: "flex", alignItems: "center", justifyContent: "center",
      cursor: "pointer", fontSize: "11px", fontFamily: "'DM Sans', sans-serif",
      color: "var(--bl-6b5c42)",
    }
    const btnActive: React.CSSProperties = { ...btnBase, background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "0.5px solid var(--bl-c17f3e)", fontWeight: 600 }
    const btnDisabled: React.CSSProperties = { ...btnBase, opacity: 0.35, cursor: "default" }

    const sizeSelector = (
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <span style={{ fontSize: "11px", color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif", whiteSpace: "nowrap" }}>Per page</span>
        <select
          value={pageSize === "all" ? "all" : String(pageSize)}
          onChange={e => handlePageSizeChange(e.target.value)}
          style={{
            fontSize: "11px", fontFamily: "'DM Sans', sans-serif",
            border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px",
            padding: "3px 20px 3px 7px", background: "var(--bl-faf7f2)",
            color: "var(--bl-1a1208)", cursor: "pointer", appearance: "none",
            backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%238a7560'/%3E%3C/svg%3E\")",
            backgroundRepeat: "no-repeat", backgroundPosition: "right 6px center",
          }}
        >
          <option value="10">10</option>
          <option value="25">25</option>
          <option value="50">50</option>
          <option value="all">All</option>
        </select>
      </div>
    )

    return (
      <div style={{ borderTop: "0.5px solid var(--bl-e0d5c4)", marginTop: "16px", paddingTop: "12px" }}>
        {/* Mobile: info + selector row, then page buttons centered */}
        <div className="md:hidden">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "11px", color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif" }}>{start}–{end} of {filteredBooks.length}</span>
            {sizeSelector}
          </div>
          {showPages && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
              <button style={effectivePage === 1 ? btnDisabled : btnBase} onClick={() => effectivePage > 1 && setCurrentPage(effectivePage - 1)}>‹</button>
              {pageButtons().map((p, i) =>
                p === null
                  ? <span key={"e"+i} style={{ fontSize: "11px", color: "var(--bl-8a7560)", padding: "0 2px" }}>…</span>
                  : <button key={p} style={p === effectivePage ? btnActive : btnBase} onClick={() => setCurrentPage(p)}>{p}</button>
              )}
              <button style={effectivePage === totalPages ? btnDisabled : btnBase} onClick={() => effectivePage < totalPages && setCurrentPage(effectivePage + 1)}>›</button>
            </div>
          )}
        </div>
        {/* Desktop: single row */}
        <div className="hidden md:flex" style={{ alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "11px", color: "var(--bl-8a7560)", fontFamily: "'DM Sans', sans-serif", flex: 1 }}>Showing {start}–{end} of {filteredBooks.length}</span>
          {showPages && (
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <button style={effectivePage === 1 ? btnDisabled : btnBase} onClick={() => effectivePage > 1 && setCurrentPage(effectivePage - 1)}>‹</button>
              {pageButtons().map((p, i) =>
                p === null
                  ? <span key={"e"+i} style={{ fontSize: "11px", color: "var(--bl-8a7560)", padding: "0 2px" }}>…</span>
                  : <button key={p} style={p === effectivePage ? btnActive : btnBase} onClick={() => setCurrentPage(p)}>{p}</button>
              )}
              <button style={effectivePage === totalPages ? btnDisabled : btnBase} onClick={() => effectivePage < totalPages && setCurrentPage(effectivePage + 1)}>›</button>
            </div>
          )}
          {sizeSelector}
        </div>
      </div>
    )
  }

  const firstBookPrompt = (span: boolean) => (
    <div className={span ? "col-span-full text-center py-12" : "text-center py-12"} style={sans}>
      <p style={{ fontSize: "15px", color: "var(--bl-1a1208)", fontWeight: 600 }}>Your shelf is empty</p>
      <p style={{ fontSize: "13px", color: "var(--bl-6b5c42)", margin: "6px auto 14px", maxWidth: "320px" }}>
        Add your first book - search by title or author above, or scan its barcode.
      </p>
      <button
        type="button"
        onClick={() => {
          window.scrollTo({ top: 0, behavior: "smooth" })
          setTimeout(() => document.querySelector<HTMLInputElement>('input[placeholder="Search books or authors"]')?.focus(), 300)
        }}
        style={{ fontSize: "13px", background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "8px", padding: "9px 20px", fontWeight: 600, cursor: "pointer" }}
      >
        Add your first book
      </button>
      <p style={{ fontSize: "13px", color: "var(--bl-6b5c42)", marginTop: "14px" }}>
        Not sure what to read yet?{" "}
        <Link
          href="/books?section=discover"
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; e.preventDefault(); handleSidebarTab("discover") }}
          style={{ color: "var(--bl-c17f3e)", textDecoration: "underline", textUnderlineOffset: "2px", fontWeight: 500 }}
        >
          Browse Discover
        </Link>{" "}
        - ideas picked for you.
      </p>
      <p style={{ fontSize: "13px", color: "var(--bl-6b5c42)", marginTop: "6px" }}>
        Coming from Goodreads?{" "}
        <Link href="/settings#goodreads-import" onClick={() => track("link.empty_shelf_goodreads")} style={{ color: "var(--bl-c17f3e)", textDecoration: "underline", textUnderlineOffset: "2px", fontWeight: 500 }}>
          Import your library
        </Link>
      </p>
    </div>
  )

  const gridView = (books: Book[]) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mt-4">
      {books.map((book) => <BookCard key={book.id} book={book} removeBook={removeBook} />)}
      {!loading && !loadError && books.length === 0 && (libraryEmpty ? firstBookPrompt(true) : <div className="col-span-full text-gray-400 text-center py-12" style={sans}>No books here yet.</div>)}
    </div>
  )

  const listView = (books: Book[], lead?: React.ReactNode) => (
    <div className="bl-list-grid flex flex-col gap-2 mt-4 min-[900px]:grid min-[900px]:grid-cols-[repeat(auto-fill,minmax(340px,1fr))] min-[900px]:gap-4">
      {lead}
      {books.map((book) => <BookListRow key={book.id} book={book} removeBook={removeBook} />)}
      {!loading && !loadError && books.length === 0 && !lead && (libraryEmpty ? firstBookPrompt(false) : <div className="text-gray-400 text-center py-12" style={sans}>No books here yet.</div>)}
    </div>
  )

  return (
    <ReadingProgressProvider userId={user?.id} readingBooks={books.reading} onFinish={finishFromProgress}>
    <div className="flex min-h-screen" style={{ background: "var(--bl-faf7f2)" }}>
      {linkedBook && <BookDetailsDialog book={linkedBook} open={true} onClose={() => {setLinkedBookId(null); window.history.replaceState(null, "", "/books")}} mode="view" />}
      {surveyOpen && user && <FirstRunSurvey userId={user.id} onFinished={() => setSurveyOpen(false)} emailChoice={surveyShowsEmailChoice(marketingPref, user)} />}
      {emailPrompt && !surveyOpen && <EmailPreferencePrompt variant={emailPrompt} onFinished={() => setEmailPrompt(null)} />}
      {collectionShareOpen && <CollectionSharePopup open={collectionShareOpen} onClose={() => setCollectionShareOpen(false)} books={books} initialSources={shareInitialSources} />}
      <Sidebar activeTab={sidebarTab} onTabChange={handleSidebarTab} />

      <main className="flex-1 overflow-auto pb-20 md:pb-0" style={{ background: "var(--bl-f7f4ef)" }}>
        <div className="px-8 py-8 w-full">
          {loadError && (
            <div role="alert" className="mb-4 rounded-lg border px-4 py-3 text-sm" style={{ background: "var(--bl-fdf3e7)", borderColor: "var(--bl-e8c9a0)", color: "var(--bl-6b4a1f)" }}>
              We could not load your library just now. <button type="button" onClick={reloadBooks} className="underline font-medium">Try again</button>
            </div>
          )}

          {/* Page title + share button */}
          <div className="flex items-center justify-between gap-3 mb-6">
            <h1 className="min-w-0 text-xl font-bold sm:text-2xl" style={{ ...serif, color: "var(--bl-2d2416)" }}>
              {pageTitle}
            </h1>
            {sidebarTab !== "discover" && sidebarTab !== "stats" && <ShareButton onClick={() => setCollectionShareOpen(true)} />}
          </div>

          {/* MY BOOKS */}
          {sidebarTab === "my-books" && (
            <>
              {isDemo === true && <DemoBanner />}
              {guestWelcome && user && <GuestWelcome user={user} />}
              <div className="mb-5">
                <BookSearch onAdded={openAddedBook} />
              </div>
              <StarterBooksLine onAdded={openAddedBook} />
              {user && !guestWelcome && !loading && !loadError && Object.values(books).flat().length >= GOAL_LINE_MIN_BOOKS && <GoalLine goal={readingGoal} done={goalDone} userId={user.id} onOpenStats={() => { track("goal.stats_opened"); handleSidebarTab("stats") }} />}
              <div className="flex items-center justify-between mb-3">
                <ul className="flex gap-2 overflow-x-auto md:flex-wrap" style={{ scrollbarWidth: "none", flexShrink: 1, minWidth: 0 }}>
                  {tabs.map((tab) => (
                    <li
                      key={tab.name}
                      onClick={() => { if (tab.name !== activeTab) track("shelf.opened", { shelf: tab.name }); setActiveTab(tab.name) }}
                      className="cursor-pointer px-4 py-2 rounded-full text-sm transition-colors flex-shrink-0"
                      style={{
                        ...sans,
                        background: activeTab === tab.name ? "var(--bl-c17f3e)" : "var(--bl-ede6dc)",
                        color:      activeTab === tab.name ? "var(--bl-primary-ink)" : "var(--bl-6b5c4e)",
                        fontWeight: activeTab === tab.name ? "600"     : "500",
                      }}
                    >
                      {TAB_LABEL[tab.name] || tab.name}{!loading && !loadError ? ` (${tab.count})` : ""}
                    </li>
                  ))}
                </ul>
                {viewToggle}
              </div>
              {loading ? <LibraryLoading /> : loadError ? null : <>
              <div className="mb-3">
                <input
                  type="search"
                  value={listSearch}
                  onChange={e => { if (!listSearch && e.target.value) track("library.filter_typed"); setListSearch(e.target.value) }}
                  placeholder="Filter this list by title or author..."
                  aria-label="Filter this list by title or author"
                  style={{ width: "100%", maxWidth: "360px", padding: "7px 12px", fontSize: "12px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", background: "var(--bl-fff)", color: "var(--bl-1a1208)", fontFamily: "'DM Sans', sans-serif" }}
                />
              </div>
              <GenreFilterRow
                selected={myBooksGenreFilter}
                onSelect={(g: string) => { track("library.genre_filtered", { shelf: "my_books", all: g === "All" }); setMyBooksGenreFilter(g) }}
                expanded={myBooksGenreExpanded}
                onToggleExpand={() => setMyBooksGenreExpanded(e => !e)}
                genres={userGenres}
              />
              {whatsNextBox}
              {queuedTab && <>
                {!choosingNext && !loading && !loadError && !nextRead.loading && !nextRead.error && shouldShowShuffle(books.queued.length,!!pinnedNext) && <QueueShuffle books={books.queued} busy={nextBusy} onMakeNext={book => void makeNextFromShuffle(book)}/>}
                {!choosingNext && pinnedNext && !upNextInList && <UpNext book={pinnedNext} busy={nextBusy} onStart={() => void startNext()} onChange={beginNextChoice}/>}
                <NextReadHeader choosing={choosingNext} hasChoice={!!pinnedNext} upNextBelow={upNextInList} disabled={loading||loadError||nextRead.loading||nextRead.error||nextBusy||!books.queued.length} onChoose={beginNextChoice} onCancel={() => {if (!nextBusy) {setChoosingNext(false);setNextError("")}}}/>
                {nextRead.error && <p role="alert" className="text-sm mt-2">Could not load your next read. <button type="button" className="underline" onClick={() => void nextRead.read()}>Try again</button></p>}
                {nextError && <p role="alert" className="text-sm mt-2 text-red-600 dark:text-red-300">{nextError}</p>}
              </>}
              {queuedTab && pinnedNext && !choosingNext && (listSearch.trim() || myBooksGenreFilter!=="All") && <p className="text-xs text-muted-foreground mt-2">Up next stays pinned. Filters apply to other queued books.</p>}
              {queuedTab && !choosingNext && pinnedNext && !filteredBooks.length ? <>{upNextInList && listView([], upNextCard)}<p className="text-sm text-muted-foreground py-8">{books.queued.length===1?"No other queued books.":"No other queued books match these filters."}</p></> : queuedTab && choosingNext ? <div role="radiogroup" aria-label="Choose next read" className="flex flex-col gap-2 mt-4">
                {paginatedBooks.map(book => <NextReadChoice key={book.id} book={book} checked={pendingNext===book.id} onSelect={() => {if(!nextBusy)setPendingNext(book.id)}}/>)}
                {!paginatedBooks.length && <p className="text-sm text-muted-foreground py-8">No queued books match these filters.</p>}
              </div> : (viewMode === "grid" ? gridView(paginatedBooks) : listView(paginatedBooks, upNextInList ? upNextCard : undefined))}
              <PaginationBar />
              {queuedTab && choosingNext && <div aria-hidden="true" className="h-28 shrink-0"/>}
              {queuedTab && choosingNext && <NextReadConfirmation selected={!!pendingNext&&books.queued.some(b=>b.id===pendingNext)} busy={nextBusy} onSave={() => void saveNextChoice()}/>}
              </>}

            </>
          )}

          {/* MY RECOMMENDATIONS */}
          {sidebarTab === "recommended" && (
            <>
              <div className="mb-5">
                <BookSearch onAdded={openAddedBook} />
              </div>
              <div className="flex items-center justify-between mb-3">
                <span className="px-4 py-2 rounded-full text-sm" style={{ ...sans, background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", fontWeight: "600" }}>
                  My Recommendations{!loading && !loadError ? ` (${recommendedCount})` : ""}
                </span>
                {viewToggle}
              </div>
              {loading ? <LibraryLoading /> : loadError ? null : <>
              <div className="mb-3">
                <input
                  type="search"
                  value={listSearch}
                  onChange={e => { if (!listSearch && e.target.value) track("library.filter_typed"); setListSearch(e.target.value) }}
                  placeholder="Filter this list by title or author..."
                  aria-label="Filter this list by title or author"
                  style={{ width: "100%", maxWidth: "360px", padding: "7px 12px", fontSize: "12px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", background: "var(--bl-fff)", color: "var(--bl-1a1208)", fontFamily: "'DM Sans', sans-serif" }}
                />
              </div>
              <GenreFilterRow
                selected={recommendedGenreFilter}
                onSelect={(g: string) => { track("library.genre_filtered", { shelf: "recommendations", all: g === "All" }); setRecommendedGenreFilter(g) }}
                expanded={recommendedGenreExpanded}
                onToggleExpand={() => setRecommendedGenreExpanded(e => !e)}
                genres={userGenres}
              />
              {viewMode === "grid" ? gridView(paginatedBooks) : listView(paginatedBooks)}
              <PaginationBar />
              </>}
            </>
          )}

          {/* DISCOVER */}
          {sidebarTab === "discover" && (
            <DiscoverTab />
          )}

          {/* STATS (read-only) */}
          {sidebarTab === "stats" && (
            <StatsTab onOpenCompleted={() => { setSidebarTab("my-books"); setActiveTab("Completed") }} goalCard={done => user && <GoalCard goal={readingGoal} done={done} userId={user.id} />} />
          )}

        </div>
      </main>
    </div>
    </ReadingProgressProvider>
  )
}

function BooksLibrary() {
  return <React.Suspense fallback={<main className="container px-4 py-8">Loading your library...</main>}><BooksLibraryContent /></React.Suspense>
}

export default function BooksPage() {
  const { user, isLoading } = useAuth()
  if (isLoading) return <main className="container px-4 py-8">Loading your library...</main>
  if (!user) return (
    <main className="container px-4 py-8">
      <h1 className="text-2xl font-bold mb-4">Log in to view your library</h1>
      <p className="mb-4">Your books are saved. Log in to see them.</p>
      <a href="/login" className="text-blue-600 underline">Log in</a>
    </main>
  )
  return <BooksLibrary />
                     }
