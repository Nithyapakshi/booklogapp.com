"use client"
// Yearly reading goal.
// - GoalLine: one closable line on My Books. It asks for a goal while there is none (January to October), and
//   shows progress all year once there is one. Each state is closed separately, so hiding the question never
//   hides progress later.
// - GoalCard: progress at the top of Stats, counted from finish dates already in the library.
// - GoalDialog: the one question, shared by both. Bottom sheet on phones, centred on wider screens.
// Goals live in their own table; nothing here changes a book.
import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { serif, sans, card, muted, nudge, heading, primaryButton } from "@/components/stats-ui"
import { track } from "@/lib/usage"
import type { ReadingGoal } from "@/hooks/use-reading-goal"
import {
  GOAL_MAX, GOAL_MIN, GOAL_PICKS, GOAL_START, cleanGoalInput, goalBooks, goalHighlightKey, goalLineInSeason, goalLineKey, goalProgressKey,
  goalDayOfYear, goalDaysInYear, goalNote, goalPace, goalPercent, goalProgress, goalYearProgress, parseGoal,
} from "@/lib/reading-goal"

const sheet = "top-auto bottom-0 left-0 right-0 translate-x-0 translate-y-0 max-w-none rounded-t-2xl rounded-b-none border-x-0 border-b-0 p-6 pb-[max(20px,env(safe-area-inset-bottom))] max-h-[100dvh] overflow-y-auto md:top-[50%] md:bottom-auto md:left-[50%] md:right-auto md:translate-x-[-50%] md:translate-y-[-50%] md:max-w-[440px] md:rounded-2xl md:border"
const textButton: React.CSSProperties = { ...sans, fontSize: "14px", fontWeight: 600, color: "var(--bl-8a5a1e)", background: "none", border: "none", padding: 0, minHeight: "44px", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: "2px", textAlign: "left" }
const round: React.CSSProperties = { width: "48px", height: "48px", borderRadius: "50%", border: "1px solid var(--bl-d4c5a9)", background: "var(--bl-fff)", color: "var(--bl-2d2416)", fontSize: "24px", lineHeight: 1, flexShrink: 0 }

function GoalDialog({ goal, from, onClose, onSaved }: { goal: ReadingGoal; from: "my_books" | "stats"; onClose: () => void; onSaved?: () => void }) {
  const [text, setText] = useState(String(goal.target ?? GOAL_START))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const value = parseGoal(text)
  useEffect(() => { track("goal.opened", { from }) }, [from])

  const run = async (work: () => Promise<void>, failed: string, done?: () => void) => {
    if (saving) return
    setSaving(true); setError(null)
    try { await work(); done?.(); onClose() }
    catch { setError(failed); setSaving(false) }
  }
  const step = (by: number) => { setText(String(Math.min(GOAL_MAX, Math.max(GOAL_MIN, (value ?? 0) + by)))); setError(null) }

  return (
    <Dialog open onOpenChange={o => { if (!o && !saving) onClose() }}>
      <DialogContent className={sheet} onOpenAutoFocus={e => e.preventDefault()}>
        <DialogHeader className="text-left">
          <DialogTitle className="pr-8" style={{ ...serif, fontSize: "22px", fontWeight: 400, lineHeight: 1.3 }}>How many books do you want to read in {goal.year}?</DialogTitle>
          <DialogDescription className="sr-only">Type a number from {GOAL_MIN} to {GOAL_MAX}, or pick one below.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={e => { e.preventDefault(); if (value !== null) void run(() => goal.save(value), "Your goal was not saved. Please try again.", onSaved) }}>
          <div className="flex items-center justify-center gap-6">
            <button type="button" aria-label="One fewer" disabled={saving || (value ?? 0) <= GOAL_MIN} onClick={() => step(-1)} style={round} className="disabled:opacity-40">−</button>
            <input inputMode="numeric" autoComplete="off" aria-label={`Number of books in ${goal.year}`} aria-describedby="goal-pace" value={text} disabled={saving}
              onFocus={e => e.target.select()} onChange={e => { setText(cleanGoalInput(e.target.value)); setError(null) }}
              style={{ ...serif, width: "124px", height: "68px", textAlign: "center", fontSize: "48px", fontWeight: 700, lineHeight: 1, color: "var(--bl-2d2416)", background: "var(--bl-faf7f2)", border: "1px solid var(--bl-d4c5a9)", borderRadius: "10px", padding: 0 }} />
            <button type="button" aria-label="One more" disabled={saving || (value ?? 0) >= GOAL_MAX} onClick={() => step(1)} style={round} className="disabled:opacity-40">+</button>
          </div>
          <p id="goal-pace" aria-live="polite" style={{ ...sans, ...muted, fontSize: "14px", lineHeight: 1.5, margin: 0, textAlign: "center" }}>
            {goalPace(value)}<br />Tap the number to type your own.
          </p>
          <div className="grid grid-cols-4 gap-2">
            {GOAL_PICKS.map(n => (
              <button key={n} type="button" aria-pressed={value === n} aria-label={goalBooks(n)} disabled={saving} onClick={() => { setText(String(n)); setError(null) }}
                style={{ ...sans, minHeight: "44px", borderRadius: "999px", fontSize: "14px", fontWeight: 600, color: "var(--bl-2d2416)", background: value === n ? "var(--bl-f5ede0)" : "var(--bl-fff)", border: `1px solid ${value === n ? "var(--bl-c17f3e)" : "var(--bl-d4c5a9)"}` }}>{n}</button>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
          <button type="submit" disabled={saving || value === null} className="disabled:opacity-50"
            style={{ ...sans, minHeight: "48px", border: "none", borderRadius: "8px", background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", fontSize: "15px", fontWeight: 600 }}>{saving ? "Saving..." : "Save goal"}</button>
          {goal.target !== null && <button type="button" disabled={saving} onClick={() => void run(goal.remove, "Your goal was not removed. Please try again.")}
            style={{ ...sans, ...muted, minHeight: "44px", marginTop: "-8px", border: "none", background: "none", fontSize: "14px" }}>Remove goal</button>}
        </form>
      </DialogContent>
    </Dialog>
  )
}

// First time a reader sees the goal in a place: an amber outline, drawn without changing any size. It settles when
// they tap or close it, or the next time they come back. If the browser cannot remember it, it is never shown.
const outline: React.CSSProperties = { border: "1px solid var(--bl-c17f3e)", boxShadow: "0 0 0 1px var(--bl-c17f3e)" }
function useFirstView(key: string, place: "line" | "card", shown: boolean): [boolean, () => void] {
  const [first, setFirst] = useState(false)
  useEffect(() => {
    if (!shown) return
    try {
      if (window.localStorage.getItem(key)) return
      window.localStorage.setItem(key, "seen")
    } catch { return }
    setFirst(true)
    track("goal.highlighted", { place })
  }, [key, place, shown])
  return [first, () => setFirst(false)]
}

const line: React.CSSProperties = { ...sans, display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--bl-f3ede3)", border: "1px solid var(--bl-e0d5c4)", borderRadius: "10px", marginBottom: "16px", maxWidth: "560px", minHeight: "48px", paddingLeft: "14px", fontSize: "14px", color: "var(--bl-2d2416)" }
// The goal line as a ring (owner, 1 Jan): the same slim line, now carrying a small ring that fills toward the year's
// goal with the count inside it, a thin outer arc marking how far the year has gone, and the count and pace beside it.
// It works at any goal size, which a row of one box per book could not, and it stays as short as the line it replaced.
const ringLine: React.CSSProperties = { ...line, gap: "12px", paddingLeft: "12px", paddingRight: "4px", paddingTop: "9px", paddingBottom: "9px" }
const ringTap: React.CSSProperties = { ...sans, flex: 1, minWidth: 0, minHeight: "44px", display: "flex", alignItems: "center", gap: "12px", background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer" }
const ringBox: React.CSSProperties = { position: "relative", width: "44px", height: "44px", flexShrink: 0 }
const ringNum: React.CSSProperties = { position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: "14px", fontWeight: 600, color: "var(--bl-2d2416)" }
const ringText: React.CSSProperties = { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" }
const ringTitle: React.CSSProperties = { fontSize: "14px", fontWeight: 600, color: "var(--bl-2d2416)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
const ringOf: React.CSSProperties = { fontWeight: 500, color: "var(--bl-8a7560)" }
const ringPace: React.CSSProperties = { fontSize: "12px", color: "var(--bl-6b5c42)" }
const ringStats: React.CSSProperties = { color: "var(--bl-8a5a1e)", textDecoration: "underline", textUnderlineOffset: "2px" }
const RING_R = 17, RING_YEAR_R = 21.25 // the year arc sits clear of the ring and inside the 44px box
const RING_C = 2 * Math.PI * RING_R, RING_YEAR_C = 2 * Math.PI * RING_YEAR_R

export function GoalLine({ goal, done, userId, onOpenStats }: { goal: ReadingGoal; done: number; userId: string; onOpenStats: () => void }) {
  const [open, setOpen] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // Hidden until the saved choice is read, so a closed line never flashes back.
  const [choice, setChoice] = useState<{ key: string; closed: boolean } | null>(null)
  const key = goal.target === null ? goalLineKey(userId, goal.year) : goalProgressKey(userId, goal.year)
  useEffect(() => {
    try { setChoice({ key, closed: window.localStorage.getItem(key) === "closed" }) } catch { setChoice({ key, closed: false }) }
  }, [key])
  const closed = choice?.key !== key || choice.closed
  const visible = goal.ready && goal.target === null && !closed && goalLineInSeason(new Date())
  // Counted once per reader, year and browser.
  useEffect(() => {
    if (!visible) return
    try {
      if (window.localStorage.getItem(key)) return
      window.localStorage.setItem(key, "seen")
    } catch { return }
    track("goal.line_shown")
  }, [visible, key])
  const progress = goal.ready && goal.target !== null && !closed && !justSaved
  useEffect(() => {
    if (!progress) return
    try {
      if (window.localStorage.getItem(key)) return
      window.localStorage.setItem(key, "seen")
    } catch { return }
    track("goal.progress_shown")
  }, [progress, key])
  const [first, settle] = useFirstView(goalHighlightKey(userId, goal.year, "line"), "line", visible || progress)
  // Where the year has got to, drawn on the bar. Set after mount so the first paint never differs between server and
  // browser; until then the bar simply shows the books.
  const [yearPct, setYearPct] = useState<number | null>(null)
  const [dayOfYear, setDayOfYear] = useState<number | null>(null)
  useEffect(() => {
    if (!progress || goal.target === null) { setYearPct(null); setDayOfYear(null); return }
    const now = new Date()
    setYearPct(goalYearProgress(now, goal.year))
    setDayOfYear(goalDayOfYear(now, goal.year))
  }, [progress, goal.target, goal.year])

  if (justSaved && goal.target !== null) {
    return (
      <div role="status" style={{ ...line, paddingRight: "14px", gap: "12px" }}>
        <span>Goal set: {goalBooks(goal.target)} in {goal.year}</span>
        <button type="button" onClick={onOpenStats} style={{ ...textButton, whiteSpace: "nowrap" }}>See it in Stats</button>
      </div>
    )
  }
  if (!visible && !progress) return null
  const close = () => {
    setChoice({ key, closed: true })
    track("goal.line_closed", { state: progress ? "progress" : "ask" })
    try { window.localStorage.setItem(key, "closed") } catch { /* hidden for this visit only */ }
  }
  const hideButton = <button type="button" aria-label="Hide the reading goal line" title="Hide" onClick={close} style={{ width: "44px", height: "48px", border: "none", background: "none", color: "var(--bl-6b5c42)", fontSize: "14px", cursor: "pointer", flexShrink: 0 }}>✕</button>

  return (
    <>
      {progress && goal.target !== null ? (
        <div style={first ? { ...ringLine, ...outline } : ringLine}>
          <button type="button" aria-label={`${goalProgress(done, goal.target, goal.year)}. See it in Stats`} onClick={onOpenStats} style={ringTap}>
            <span style={ringBox} aria-hidden="true">
              <svg width="44" height="44" viewBox="0 0 44 44" style={{ display: "block" }}>
                <circle cx="22" cy="22" r={RING_R} fill="none" stroke="var(--bl-e0d5c4)" strokeWidth="5" />
                {done > 0 && <circle cx="22" cy="22" r={RING_R} fill="none" stroke="var(--bl-c17f3e)" strokeWidth="5" strokeLinecap="round"
                  strokeDasharray={`${(goalPercent(done, goal.target) / 100) * RING_C} ${RING_C}`} transform="rotate(-90 22 22)" />}
                {yearPct !== null && <circle cx="22" cy="22" r={RING_YEAR_R} fill="none" stroke="var(--bl-6b5c42)" strokeWidth="1.5" opacity="0.7"
                  strokeDasharray={`${(yearPct / 100) * RING_YEAR_C} ${RING_YEAR_C}`} transform="rotate(-90 22 22)" />}
              </svg>
              <span style={ringNum}>{done}</span>
            </span>
            <span style={ringText}>
              <span style={ringTitle}>{done} <span style={ringOf}>of {goalBooks(goal.target)} in {goal.year}</span></span>
              <span style={ringPace}>{dayOfYear !== null && <>Day {dayOfYear} of {goalDaysInYear(goal.year)} · </>}<span style={ringStats}>Stats</span></span>
            </span>
          </button>
          {hideButton}
        </div>
      ) : (
        <div style={first ? { ...line, ...outline } : line}>
          <button type="button" onClick={() => { settle(); setOpen(true) }} style={{ ...textButton, flex: 1, minHeight: "48px" }}>Set a reading goal for {goal.year}</button>
          {hideButton}
        </div>
      )}
      {open && <GoalDialog goal={goal} from="my_books" onClose={() => setOpen(false)} onSaved={() => setJustSaved(true)} />}
    </>
  )
}

export function GoalCard({ goal, done, userId }: { goal: ReadingGoal; done: number; userId: string }) {
  const [open, setOpen] = useState(false)
  const [first, settle] = useFirstView(goalHighlightKey(userId, goal.year, "card"), "card", goal.ready)
  const openQuestion = () => { settle(); setOpen(true) }
  if (!goal.ready) return null
  const dialog = open && <GoalDialog goal={goal} from="stats" onClose={() => setOpen(false)} />
  if (goal.target === null) {
    return (
      <section style={{ ...nudge, ...(first ? outline : null), padding: "20px", display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}>
        <h2 style={heading}>How many books in {goal.year}?</h2>
        <button type="button" onClick={openQuestion} style={primaryButton}>Set a goal</button>
        {dialog}
      </section>
    )
  }
  return (
    <section style={{ ...card, ...(first ? outline : null), padding: "16px 20px 20px", display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
        <h2 style={heading}>{goal.year} reading goal</h2>
        <button type="button" aria-label="Edit reading goal" onClick={openQuestion} style={{ ...textButton, fontWeight: 500, minWidth: "44px", textAlign: "right" }}>Edit</button>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
        <span style={{ ...serif, fontSize: "34px", fontWeight: 700, lineHeight: 1, color: "var(--bl-2d2416)" }}>{done}</span>
        <span style={{ ...sans, ...muted, fontSize: "15px" }}>of {goalBooks(goal.target)}</span>
      </div>
      <div role="img" aria-label={`${done} of ${goalBooks(goal.target)} finished in ${goal.year}`} style={{ height: "10px", borderRadius: "999px", background: "var(--bl-ede6dc)", overflow: "hidden" }}>
        <div style={{ height: "10px", borderRadius: "999px", background: "var(--bl-c17f3e)", width: `${goalPercent(done, goal.target)}%` }} />
      </div>
      <p style={{ ...sans, ...muted, fontSize: "13px", lineHeight: 1.5, margin: 0 }}>{goalNote(done, goal.target, goal.year)}</p>
      {dialog}
    </section>
  )
}
