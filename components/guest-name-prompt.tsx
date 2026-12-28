"use client"

// Shown on My Books right after a find-a-book-first save (/books?welcome=guest): the success line, then, for
// email signups with no name yet, one optional "What should we call you?" box. Never a pop-up. Save or Skip
// records the choice on the account, so it is never asked again; the name can be changed later in Settings.
// Nothing here can block the shelf: any failure keeps the box with a retry, or the box simply goes away.

import { useState } from "react"
import type { User } from "@supabase/supabase-js"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { track } from "@/lib/usage"

export function namePromptEligible(user: Pick<User, "app_metadata" | "user_metadata"> | null | undefined): boolean {
  if (!user) return false
  const meta = (user.user_metadata || {}) as Record<string, unknown>
  const provider = (user.app_metadata || {}).provider
  return provider === "email" && !String(meta.first_name || "").trim() && !meta.name_prompt
}

export function GuestWelcome({ user }: { user: User | null }) {
  const [ask, setAsk] = useState(() => namePromptEligible(user))
  const [name, setName] = useState("")
  const [savedName, setSavedName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const first = name.trim().slice(0, 60)
    if (!user || busy) return
    if (!first) { setError("Type a name, or tap Skip."); return }
    setBusy(true); setError(null)
    try {
      const db = createClientSupabaseClient()
      const { error: authError } = await db.auth.updateUser({ data: { first_name: first, name_prompt: "saved" } })
      if (authError) throw authError
      // Same field as Settings > Display name. A failure here still leaves the name on the account.
      await db.from("profiles").update({ name: first }).eq("user_id", user.id)
      setSavedName(first); setAsk(false)
      track("guest.name_saved")
    } catch {
      setError("Not saved. Try again.")
    } finally {
      setBusy(false)
    }
  }
  function skip() {
    setAsk(false)
    track("guest.name_skipped")
    try { void createClientSupabaseClient().auth.updateUser({ data: { name_prompt: "skipped" } }).then(() => {}, () => {}) } catch {}
  }

  return <div className="mb-5 flex flex-col gap-3" style={{ maxWidth: 520, fontFamily: "'DM Sans', sans-serif" }}>
    <div role="status" style={{ background: "#eef4ea", border: "1px solid #b9cfae", color: "#2f5226", borderRadius: 8, padding: "12px 14px", fontSize: 14, lineHeight: 1.45 }}>
      <strong>{savedName ? `Thanks, ${savedName}` : "Saved to your shelf"}</strong><br />Your book is in Want to Read.
    </div>
    {ask && <section aria-labelledby="guest-name-label" style={{ background: "var(--bl-fff)", border: "1px solid var(--bl-e0d5c4)", borderRadius: 10, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <label id="guest-name-label" htmlFor="guest-name" style={{ fontSize: 15, fontWeight: 600, color: "var(--bl-1a1208)" }}>What should we call you? <span style={{ fontWeight: 400, color: "var(--bl-6b5c42)" }}>Optional</span></label>
      <form onSubmit={e => { e.preventDefault(); void save() }} style={{ display: "flex", gap: 8 }}>
        <input id="guest-name" type="text" autoComplete="given-name" maxLength={60} value={name} onChange={e => setName(e.target.value)} placeholder="First name" disabled={busy}
          style={{ flex: 1, minWidth: 0, height: 48, boxSizing: "border-box", border: "1px solid var(--bl-b9a888, #b9a888)", borderRadius: 8, background: "var(--bl-fff)", color: "var(--bl-1a1208)", fontSize: 16, padding: "0 12px" }} />
        <button type="submit" disabled={busy} style={{ background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: 0, minHeight: 48, borderRadius: 8, fontWeight: 600, fontSize: 15, padding: "0 18px", cursor: busy ? "default" : "pointer" }}>{busy ? "Saving..." : "Save"}</button>
      </form>
      {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--bl-a04040)" }}>{error}</p>}
      <button type="button" onClick={skip} disabled={busy} style={{ alignSelf: "flex-start", background: "none", border: 0, padding: 0, minHeight: 44, color: "var(--bl-6b5c42)", fontSize: 14, textDecoration: "underline", cursor: "pointer" }}>Skip</button>
    </section>}
  </div>
}
