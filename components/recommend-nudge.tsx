"use client"
// After a reader gives a finished book 5 stars, one small strip offers two actions:
// add it to their Recommendations, or send it to a friend (which also adds it to Recommendations).
// Shown once per book on this device. It only calls actions that already exist, and any failure hides it.
import { useEffect, useState } from "react"
import { X } from "lucide-react"
import { useBooks } from "@/lib/book-context"
import { BookShareControls } from "@/components/book-share-controls"
import { track } from "@/lib/usage"
import type { Book } from "@/types"

export const NUDGE_MIN_RATING = 5
// The "booklog.heal:" prefix is cleared on sign-out (components/auth/auth-provider.tsx), so this marker
// does not stay on a shared device. It holds only a book id, never a name or email.
const nudgeKey = (bookId: string) => `booklog.heal:nudge:${bookId}`

export function shouldNudge(book: { id: string; status: string }, rating: number): boolean {
  if (rating < NUDGE_MIN_RATING || book.status !== "completed") return false
  try { return window.localStorage.getItem(nudgeKey(book.id)) !== "1" } catch { return false }
}

export function markNudged(bookId: string): void {
  try { window.localStorage.setItem(nudgeKey(bookId), "1") } catch { /* the nudge just may show again */ }
}

// A book just marked Completed with 5 stars (through the finish dialog) asks its tile to show the strip.
// Pending ids wait here until the tile for that book is on screen; each book is offered at most once per device.
const NUDGE_EVENT = "booklog:nudge-offer"
const pending = new Set<string>()
export function offerNudge(bookId: string): void {
  try {
    if (window.localStorage.getItem(nudgeKey(bookId)) === "1") return
    pending.add(bookId)
    window.dispatchEvent(new Event(NUDGE_EVENT))
  } catch { /* the offer is optional */ }
}
export function takePendingNudge(bookId: string): boolean {
  if (!pending.delete(bookId)) return false
  markNudged(bookId)
  return true
}
export function onNudgeOffer(handler: () => void): () => void {
  window.addEventListener(NUDGE_EVENT, handler)
  return () => window.removeEventListener(NUDGE_EVENT, handler)
}

type Step = "ask" | "added" | "sending" | "closed"

export function RecommendNudge({ book }: { book: Book }) {
  const { moveBook } = useBooks()
  const [step, setStep] = useState<Step>("ask")
  const [openKey, setOpenKey] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => { track("nudge.shown", {}, book.id) }, [book.id])

  // The books page already holds a recommended copy when this answers "duplicate"; that counts as added.
  async function addToRecommendations(): Promise<boolean> {
    setBusy(true)
    try { await moveBook(book, "recommended", { skipPrompt: true }); return true }
    catch { return false }
    finally { setBusy(false) }
  }
  async function add() {
    if (busy) return
    if (await addToRecommendations()) { track("nudge.added", {}, book.id); setStep("added") } else setStep("closed")
  }
  async function send() {
    if (busy) return
    if (step === "ask" && !(await addToRecommendations())) { setStep("closed"); return }
    track("nudge.send", { added_first: step === "ask" }, book.id)
    setStep("sending")
    setOpenKey(k => k + 1)
  }
  function close() { track("nudge.closed", { step }, book.id); setStep("closed") }

  const button = { fontSize: 11, fontWeight: 600, padding: "6px 4px", borderRadius: 14, width: "100%", minHeight: 34, lineHeight: 1.2, textAlign: "center", overflowWrap: "break-word", cursor: busy ? "default" : "pointer", fontFamily: "'DM Sans', sans-serif" } as const
  const filled = { background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: 0 } as const
  return (
    <>
      {(step === "ask" || step === "added") && (
        <div onClick={(e) => e.stopPropagation()} role="group" className="mt-2 relative flex flex-col gap-2"
          style={{ background: "var(--bl-f5ede0)", border: "0.5px solid var(--bl-e0c9a8)", borderRadius: 8, padding: step === "ask" ? "24px 8px 8px" : "8px" }}>
          {step === "added" && <span style={{ paddingRight: 18, fontSize: 12, fontWeight: 600, color: "var(--bl-7a5530)", fontFamily: "'DM Sans', sans-serif" }}>Added to your recommendations</span>}
          <div style={{ display: "grid", gridAutoRows: "1fr", gap: 8 }}>
            {step === "ask" && <button type="button" disabled={busy} onClick={() => void add()} style={{ ...button, ...filled }}>Add to my recommendations</button>}
            <button type="button" disabled={busy} onClick={() => void send()} style={{ ...button, ...filled }}>Share with a friend</button>
          </div>
          <button type="button" aria-label="Close" onClick={close} className="absolute" style={{ top: 6, right: 6, border: 0, background: "transparent", color: "var(--bl-8a7560)", cursor: "pointer", padding: 2 }}><X size={14} /></button>
        </div>
      )}
      {openKey > 0 && <BookShareControls book={book} hideButton openKey={openKey} />}
    </>
  )
}
