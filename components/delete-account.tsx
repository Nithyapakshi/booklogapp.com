"use client"
import { useState } from "react"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { useAuth } from "@/components/auth/auth-provider"
import { track } from "@/lib/usage"
import { deleteMyAccount } from "@/app/actions/delete-account"

// Settings > Your data > Delete account. The reader types DELETE, then the database removes their account
// and everything in it in one step (delete_my_account), and the server clears the saved copies of their shared
// pages. Nothing is deleted unless that whole step succeeds.
export const DELETE_WORD = "DELETE"

export function DeleteAccount() {
  const { signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const ready = typed.trim() === DELETE_WORD && !busy

  async function handleDelete() {
    if (!ready) return
    setBusy(true)
    setError("")
    try {
      // A fresh session first, so a stale sign-in (for example after a demo library in the same browser) still works.
      const auth = createClientSupabaseClient().auth
      const { data: refreshed } = await auth.refreshSession()
      const token = refreshed.session?.access_token || (await auth.getSession()).data.session?.access_token
      if (!token) throw new Error("signed out")
      const result = await deleteMyAccount(token, DELETE_WORD)
      if (result.status !== "deleted") throw new Error(result.status)
      try { await signOut() } catch {}
      window.location.href = "/login?deleted=1"
    } catch {
      setError("We could not delete your account just now. Nothing was deleted. Please try again.")
      setBusy(false)
    }
  }

  const label = { fontSize: "13px", color: "var(--bl-1a1208)", fontWeight: 600 } as const
  const hint = { fontSize: "12px", color: "var(--bl-8a7560)", margin: "2px 0 12px", lineHeight: 1.45 } as const
  const danger = "var(--bl-b85c5c)"

  return (
    <div>
      <div style={label}>Delete account</div>
      <div style={hint}>Permanently deletes your account, books, notes, shared links and settings. This cannot be undone. Download your library first if you want a copy.</div>
      {!open ? (
        <button
          onClick={() => { setOpen(true); track("account.delete_opened") }}
          style={{ background: "none", color: danger, border: "0.5px solid var(--bl-e0c8c8)", borderRadius: "6px", padding: "8px 18px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: "pointer", fontWeight: 600 }}
        >
          Delete account
        </button>
      ) : (
        <div>
          <label htmlFor="delete-confirm" style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: 600, marginBottom: "6px" }}>
            Type {DELETE_WORD} to confirm
          </label>
          <input
            id="delete-confirm"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            style={{ width: "100%", maxWidth: "240px", boxSizing: "border-box", padding: "8px 12px", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-faf7f2)", fontFamily: "'DM Sans', sans-serif" }}
          />
          <div style={{ display: "flex", gap: "10px", marginTop: "12px", flexWrap: "wrap" }}>
            <button
              onClick={handleDelete}
              disabled={!ready}
              style={{ background: ready ? danger : "var(--bl-e0d5c4)", color: "#fff", border: "none", borderRadius: "6px", padding: "8px 18px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: ready ? "pointer" : "not-allowed", fontWeight: 600, opacity: ready ? 1 : 0.45 }}
            >
              {busy ? "Deleting…" : "Delete my account"}
            </button>
            <button
              onClick={() => { setOpen(false); setTyped(""); setError(""); track("account.delete_cancelled") }}
              disabled={busy}
              style={{ background: "none", color: "var(--bl-6b5c42)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px", padding: "8px 18px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: busy ? "not-allowed" : "pointer" }}
            >
              Cancel
            </button>
          </div>
          {error && <p role="alert" style={{ fontSize: "12px", color: danger, margin: "10px 0 0" }}>{error}</p>}
        </div>
      )}
    </div>
  )
}
