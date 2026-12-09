"use client"
import { useState, useEffect } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import Link from "next/link"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { BookOpen, Heart, Sparkles, Settings, MessageSquare, BarChart3 } from "lucide-react"
import { ThemePreference } from "@/components/theme-preference"
import { EmailPreferenceSetting } from "@/components/email-preference-setting"
import { buildLibraryCsv, csvFileName } from "@/lib/csv-export"
import { GoodreadsImport } from "@/components/goodreads-import"
import { track } from "@/lib/usage"
import { useDemoAccount } from "@/hooks/use-demo-account"
import { DeleteAccount } from "@/components/delete-account"

export default function SettingsPage() {
  const { user, signOut } = useAuth()
  // Demo libraries share one login, so the password stays as set (real readers always see the button).
  const isDemo = useDemoAccount(user?.id)
  const [signedInAs, setSignedInAs] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [username, setUsername]       = useState("")
  const [sharingOn, setSharingOn]     = useState(false)
  const [shareMode, setShareMode]     = useState<"recommendations" | "full_library">("recommendations")
  const [saving, setSaving]           = useState(false)
  const [saved, setSaved]             = useState(false)
  const [usernameError, setUsernameError] = useState("")
  const email = user?.email || ""
  const [exporting, setExporting] = useState(false)
  const [exportMsg, setExportMsg]   = useState("")

  async function handleExport() {
    if (!user || exporting) return
    setExporting(true)
    setExportMsg("")
    try {
      const supabase = createClientSupabaseClient()
      const rows: any[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("books").select("*").eq("user_id", user.id).range(from, from + 999)
        if (error || !data) throw new Error("books")
        rows.push(...data)
        if (data.length < 1000) break
      }
      const { data: noteRows, error: notesError } = await supabase.from("book_notes").select("book_id,notes").eq("user_id", user.id)
      if (notesError) throw new Error("notes")
      if (rows.length === 0) { setExportMsg("Your library is empty, so there is nothing to export yet."); return }
      const notes = new Map<string, string>((noteRows || []).map((r: any) => [r.book_id, r.notes]))
      const csv = buildLibraryCsv(rows, notes, r => String((r as any).id))
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
      const a = document.createElement("a")
      a.href = url
      a.download = csvFileName()
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setExportMsg(`Downloaded ${rows.length} book${rows.length === 1 ? "" : "s"}.`)
      track("export.csv_downloaded", { books: rows.length })
    } catch {
      setExportMsg("We could not read your library just now, so nothing was downloaded. Please try again.")
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    async function fetchProfile() {
      if (!user) return
      const supabase = createClientSupabaseClient()
      const { data } = await supabase
        .from("profiles")
        .select("name, username, profile_visibility, share_mode")
        .eq("user_id", user.id)
        .single()
      if (data) {
        if (data.name) setDisplayName(data.name)
        else {
          const first = user.user_metadata?.first_name || ""
          const last  = user.user_metadata?.last_name  || ""
          setDisplayName([first, last].filter(Boolean).join(" "))
        }
        setUsername(data.username || "")
        setSignedInAs(data.name || data.username || "")
        setSharingOn(data.profile_visibility === "public")
        setShareMode(data.share_mode === "full_library" ? "full_library" : "recommendations")
      }
    }
    fetchProfile()
  }, [user])

  async function handleSave() {
    if (!user) return
    if (username && !/^[a-z0-9_-]{3,30}$/.test(username)) {
      setUsernameError("3–30 chars: lowercase letters, numbers, - or _ only")
      return
    }
    setUsernameError("")
    setSaving(true)
    const supabase = createClientSupabaseClient()
    await supabase.from("profiles").update({
      name:               displayName,
      username:           username,
      profile_visibility: sharingOn ? "public" : "private",
      share_mode:         shareMode,
    }).eq("user_id", user.id)
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }



  const initial = displayName?.charAt(0)?.toUpperCase() || email?.charAt(0)?.toUpperCase() || "?"
  const firstName = displayName.split(" ")[0] || email.split("@")[0]

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bl-faf7f2)", fontFamily: "'DM Sans', sans-serif" }}>

      {/* Sidebar */}
      <aside className="hidden md:flex flex-col flex-shrink-0 w-[240px]"
        style={{ background: "var(--bl-faf7f2)", borderRight: "1px solid var(--bl-e8e0d5)", minHeight: "100vh" }}>

        <Link href="/books" className="flex items-center gap-3" style={{ padding: "22px 20px 18px", textDecoration: "none" }}>
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" style={{ flexShrink: 0 }}>
            <rect x="3" y="17" width="22" height="5" rx="1.5" fill="var(--bl-c17f3e)" />
            <rect x="3" y="10.5" width="17" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.62" />
            <rect x="3" y="4" width="12" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.32" />
          </svg>
          <span style={{ fontFamily: "Georgia, serif", fontSize: "17px", fontWeight: "700", color: "var(--bl-2d2416)" }}>BookLog</span>
        </Link>

        <nav className="flex-1" style={{ paddingTop: "16px" }}>
          <div style={{ fontSize: "10px", fontWeight: "600", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--bl-b8a898)", padding: "0 20px 6px" }}>Library</div>
          {[
            { href: "/books", label: "My Books",           icon: BookOpen },
            { href: "/books?section=recommended", label: "My Recommendations", icon: Heart    },
            { href: "/books?section=stats", label: "Stats", icon: BarChart3 },
          ].map(({ href, label, icon: Icon }) => (
            <Link key={label} href={href} style={{ display: "flex", alignItems: "center", gap: "11px", padding: "10px 20px", color: "var(--bl-6b5c4e)", fontSize: "13px", fontWeight: "500", textDecoration: "none", borderLeft: "2.5px solid transparent" }}>
              <Icon size={15} style={{ flexShrink: 0 }} />
              <span>{label}</span>
            </Link>
          ))}
          <div style={{ height: "1px", background: "var(--bl-ede6dc)", margin: "10px 0" }} />
          <div style={{ fontSize: "10px", fontWeight: "600", letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--bl-b8a898)", padding: "6px 20px" }}>Explore</div>
          <Link href="/books?section=discover" style={{ display: "flex", alignItems: "center", gap: "11px", padding: "10px 20px", color: "var(--bl-6b5c4e)", fontSize: "13px", fontWeight: "500", textDecoration: "none", borderLeft: "2.5px solid transparent" }}>
            <Sparkles size={15} style={{ flexShrink: 0 }} />
            <span>Discover</span>
          </Link>
        </nav>

        {/* Settings — active */}
        <div style={{ borderTop: "1px solid var(--bl-ede6dc)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "11px", padding: "10px 20px", borderLeft: "2.5px solid var(--bl-c17f3e)", background: "var(--bl-selected)", color: "var(--bl-c17f3e)", fontSize: "13px", fontWeight: "600" }}>
            <Settings size={15} style={{ flexShrink: 0 }} />
            <span>Settings</span>
          </div>
          <Link href="/feedback" style={{ display: "flex", alignItems: "center", gap: "11px", padding: "10px 20px", color: "var(--bl-6b5c4e)", fontSize: "13px", fontWeight: "500", textDecoration: "none", borderLeft: "2.5px solid transparent" }}>
            <MessageSquare size={15} style={{ flexShrink: 0 }} />
            <span>Feedback</span>
          </Link>
        </div>

        {/* User avatar */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "14px 20px", borderTop: "1px solid var(--bl-ede6dc)" }}>
          <div style={{ width: "28px", height: "28px", borderRadius: "50%", background: "var(--bl-c17f3e)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "700", color: "var(--bl-primary-ink)", flexShrink: 0 }}>
            {initial}
          </div>
          <span style={{ fontSize: "13px", fontWeight: "500", color: "var(--bl-8a7060)" }}>{firstName}</span>
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, padding: "24px 40px", maxWidth: "640px" }}>
        {/* Back button — mobile only */}
        <div className="md:hidden" style={{ marginBottom: "16px" }}>
          <Link href="/books" style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "var(--bl-c17f3e)", fontWeight: "600", textDecoration: "none", fontFamily: "'DM Sans', sans-serif" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bl-c17f3e)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            My Books
          </Link>
        </div>
        <p style={{ fontFamily: "Georgia, serif", fontSize: "24px", color: "var(--bl-1a1208)", fontWeight: "400", margin: "0 0 4px" }}>Settings</p>
        <p style={{ fontSize: "15px", color: "var(--bl-6b5c42)", fontWeight: 600, margin: "0 0 20px", minHeight: "20px" }}>{signedInAs}</p>

        <ThemePreference />

        {/* Profile section */}
        <div style={{ marginBottom: "20px" }}>
          <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--bl-a8927a)", fontWeight: "600", marginBottom: "8px" }}>Profile</div>
          <div style={{ background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "14px 20px" }}>
            <div style={{ marginBottom: "12px" }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "600", marginBottom: "4px" }}>Display name</label>
              <input
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-faf7f2)", fontFamily: "'DM Sans', sans-serif" }}
              />
            </div>
            <div style={{ marginBottom: "12px" }}>
              <label style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "600", marginBottom: "4px" }}>Username</label>
              <input
                value={username}
                onChange={e => { setUsername(e.target.value.toLowerCase()); setUsernameError("") }}
                placeholder="e.g. pakshiraj"
                style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", border: `0.5px solid ${usernameError ? "var(--bl-c0392b)" : "var(--bl-e0d5c4)"}`, borderRadius: "6px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-faf7f2)", fontFamily: "'DM Sans', sans-serif" }}
              />
              {usernameError
                ? <p style={{ fontSize: "11px", color: "var(--bl-c0392b)", marginTop: "4px" }}>{usernameError}</p>
                : <p style={{ fontSize: "11px", color: "var(--bl-a8927a)", marginTop: "4px" }}>booklogapp.com/u/{username || "yourname"} — your shareable link</p>}
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "600", marginBottom: "5px" }}>Email</label>
              <input
                value={email}
                readOnly
                style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px", fontSize: "13px", color: "var(--bl-a8927a)", background: "var(--bl-f3ede3)", fontFamily: "'DM Sans', sans-serif", cursor: "not-allowed" }}
              />
            </div>
          </div>
        </div>

        {/* Sharing section */}
        <div style={{ marginBottom: "20px" }}>
          <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--bl-a8927a)", fontWeight: "600", marginBottom: "8px" }}>Sharing</div>
          <div style={{ background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "20px 24px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: "16px", borderBottom: "0.5px solid var(--bl-f0e8da)" }}>
              <div>
                <div style={{ fontSize: "13px", color: "var(--bl-1a1208)", fontWeight: "600" }}>Allow sharing</div>
                <div style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "2px" }}>Anyone with your link can view your books</div>
              </div>
              <button
                onClick={() => setSharingOn(!sharingOn)}
                style={{ width: "36px", height: "20px", borderRadius: "10px", background: sharingOn ? "var(--bl-c17f3e)" : "var(--bl-e0d5c4)", border: "none", cursor: "pointer", position: "relative", flexShrink: 0, transition: "background 0.2s" }}
              >
                <div style={{ width: "16px", height: "16px", borderRadius: "50%", background: "var(--bl-fff)", position: "absolute", top: "2px", left: sharingOn ? "18px" : "2px", transition: "left 0.2s" }} />
              </button>
            </div>
            <div style={{ marginTop: "12px" }}>
              <div style={{ fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "600", marginBottom: "8px" }}>What to share</div>
              {[
                { value: "recommendations", label: "My recommendations only", desc: "Visitors see only books you've marked as recommendations" },
                { value: "full_library",    label: "Full library",            desc: "Visitors see all your books across every status" },
              ].map(opt => (
                <div
                  key={opt.value}
                  onClick={() => setShareMode(opt.value as "recommendations" | "full_library")}
                  style={{ display: "flex", alignItems: "flex-start", gap: "10px", marginBottom: "8px", cursor: "pointer" }}
                >
                  <div style={{ width: "15px", height: "15px", borderRadius: "50%", border: "1.5px solid var(--bl-c17f3e)", marginTop: "2px", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: shareMode === opt.value ? "var(--bl-c17f3e)" : "transparent" }}>
                    {shareMode === opt.value && <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--bl-fff)" }} />}
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", color: "var(--bl-1a1208)", fontWeight: "600" }}>{opt.label}</div>
                    <div style={{ fontSize: "11px", color: "var(--bl-8a7560)", marginTop: "1px" }}>{opt.desc}</div>
                  </div>
                </div>
              ))}
            </div>
            {sharingOn && shareMode === "full_library" && (
              <p style={{ fontSize: "11px", color: "var(--bl-8a7560)", margin: "4px 0 0", lineHeight: 1.45 }}>Your profile link also shows On Hold books. Links made with the Share button never include On Hold.</p>
            )}
            {username && (
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "12px", background: "var(--bl-f3ede3)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "6px", padding: "8px 12px" }}>
                <span style={{ fontSize: "12px", color: "var(--bl-6b5c42)", flex: 1 }}>booklogapp.com/u/{username}</span>
              </div>
            )}
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          style={{ background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "6px", padding: "10px 28px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: saving ? "not-allowed" : "pointer", fontWeight: "600", opacity: saving ? 0.7 : 1 }}
        >
          {saving ? "Saving…" : saved ? "Saved ✓" : "Save changes"}
        </button>

        <div style={{ marginTop: "28px" }}><EmailPreferenceSetting /></div>

        {/* Your data section */}
        <div style={{ marginTop: "28px", marginBottom: "8px" }}>
          <div style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--bl-a8927a)", fontWeight: "600", marginBottom: "8px" }}>Your data</div>
          <div style={{ background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "10px", padding: "16px 20px" }}>
            <div style={{ fontSize: "13px", color: "var(--bl-1a1208)", fontWeight: "600" }}>Download your library</div>
            <div style={{ fontSize: "12px", color: "var(--bl-8a7560)", margin: "2px 0 12px" }}>A CSV file with every book: title, author, list, dates, rating, genre and your notes. Opens in Excel, Numbers or Google Sheets.</div>
            <button
              onClick={handleExport}
              disabled={exporting}
              style={{ background: "var(--bl-fff)", color: "var(--bl-c17f3e)", border: "1px solid var(--bl-c17f3e)", borderRadius: "6px", padding: "8px 18px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: exporting ? "not-allowed" : "pointer", fontWeight: "600", opacity: exporting ? 0.7 : 1 }}
            >
              {exporting ? "Preparing…" : "Download CSV"}
            </button>
            {exportMsg && <p role="status" style={{ fontSize: "12px", color: "var(--bl-6b5c42)", margin: "10px 0 0" }}>{exportMsg}</p>}
            <div style={{ borderTop: "0.5px solid var(--bl-e0d5c4)", margin: "16px 0" }} />
            <GoodreadsImport />
            {/* Demo libraries share one login with every visitor, so they never show this. */}
            {isDemo === false && <>
              <div style={{ borderTop: "0.5px solid var(--bl-e0d5c4)", margin: "16px 0" }} />
              <DeleteAccount />
            </>}
          </div>
        </div>

        {/* Sign out — mobile only */}
        <div className="md:hidden" style={{ marginTop: "32px", paddingTop: "24px", borderTop: "1px solid var(--bl-e0d5c4)" }}>
          <button
            onClick={async () => { track("account.signed_out", { from: "settings" }); await signOut(); window.location.href = "/login" }}
            style={{ fontSize: "13px", color: "var(--bl-b85c5c)", background: "none", border: "0.5px solid var(--bl-e0c8c8)", borderRadius: "6px", padding: "10px 24px", fontFamily: "'DM Sans', sans-serif", cursor: "pointer" }}
          >
            Sign out
          </button>
        </div>
        {isDemo !== true && <button
          onClick={async () => { const supabase = createClientSupabaseClient(); await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` }); alert("Password reset email sent!") }}
          style={{ display: "block", marginTop: "12px", fontSize: "12px", color: "var(--bl-c17f3e)", background: "none", border: "none", cursor: "pointer", fontFamily: "'DM Sans', sans-serif", textDecoration: "underline", padding: 0 }}
        >
          Change password
        </button>}
      </main>
    </div>
  )
}
