"use client"

// Log in with an emailed eight-digit code, as an extra option on /login next to password and Google.
// Signs a reader in, or creates the account when the address is new, as the signup page's email-only path
// does. Never changes a password. The page reads the same whether or not the address has an account, so it
// does not reveal who uses BookLog. Marketing consent is not asked here, so none is recorded.

import type React from "react"
import { useEffect, useRef, useState } from "react"
import { callbackUrl } from "@/lib/auth-return"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { codeErrorText, cooldownSeconds, DEFAULT_COOLDOWN_SECONDS, isRateLimited, parseSignupOtp } from "@/lib/signup-error.mjs"
import { rememberGuestEmail } from "@/lib/guest-save"
import { readStoredSource, signupSourceMetadata } from "@/lib/signup-source"
import { track } from "@/lib/usage"

const input: React.CSSProperties = { width: "100%", padding: "8px 12px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-fff)", outline: "none", boxSizing: "border-box" }
const label: React.CSSProperties = { display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: 500, marginBottom: "4px" }
const button = (busy: boolean): React.CSSProperties => ({ width: "100%", padding: "10px", background: busy ? "var(--bl-d4a574)" : "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "13px", fontWeight: 500, cursor: busy ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" })
const link: React.CSSProperties = { background: "none", border: "none", padding: 0, minHeight: 32, color: "var(--bl-c17f3e)", fontSize: "13px", fontWeight: 500, cursor: "pointer", fontFamily: "DM Sans, sans-serif", textDecoration: "underline" }

export function LoginCodeOption({ initialEmail, redirectPath, guestNonce, openFor }: { initialEmail: string; redirectPath: string; guestNonce: string | null; openFor: { email: string } | null }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState(initialEmail)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [waitUntil, setWaitUntil] = useState(0)
  const [now, setNow] = useState(Date.now())
  const codeEmailRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!openFor) return
    setEmail(openFor.email)
    setSentTo(null)
    setCode("")
    setError(null)
    setOpen(true)
  }, [openFor])
  useEffect(() => { if (open && !sentTo) codeEmailRef.current?.focus() }, [open, openFor, sentTo])
  useEffect(() => { if (waitUntil <= now) return; const t = setTimeout(() => setNow(Date.now()), 1000); return () => clearTimeout(t) }, [waitUntil, now])
  const wait = Math.max(0, Math.ceil((waitUntil - now) / 1000))

  async function send(address: string) {
    const to = address.trim()
    if (!/^[^\s@]+@[^\s@]+$/.test(to) || busy || wait > 0) { if (!to) setError("Enter your email."); return }
    setBusy(true); setError(null)
    if (guestNonce) rememberGuestEmail(guestNonce, to)
    try {
      const { error: sendError } = await createClientSupabaseClient().auth.signInWithOtp({ email: to, options: { shouldCreateUser: true, emailRedirectTo: callbackUrl(redirectPath), data: signupSourceMetadata(readStoredSource()) } })
      if (sendError && isRateLimited(sendError)) {
        const s = cooldownSeconds(sendError) ?? DEFAULT_COOLDOWN_SECONDS
        setWaitUntil(Date.now() + s * 1000); setNow(Date.now())
        setError("Too many requests right now. Wait before trying again.")
        return
      }
      // Never show the code step unless the email was accepted for sending.
      if (sendError) { setError("We could not send the code. Check the address and try again."); return }
      setSentTo(to); setCode("")
      setWaitUntil(Date.now() + DEFAULT_COOLDOWN_SECONDS * 1000); setNow(Date.now())
      track("auth.code_requested", { from: "login" })
    } catch {
      setError("The connection to the server timed out. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault()
    if (!sentTo || busy) return
    const token = parseSignupOtp(code)
    if (!token) { setError("Enter the eight-digit code from the email."); return }
    setBusy(true); setError(null)
    try {
      const { data, error: verifyError } = await createClientSupabaseClient().auth.verifyOtp({ email: sentTo, token, type: "email" })
      if (verifyError || !data.session) { setError(codeErrorText(verifyError)); return }
      track("auth.code_login", { from: "login" })
      window.location.href = redirectPath
    } catch {
      setError("The connection to the server timed out. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <p id="login-code" style={{ textAlign: "center", marginTop: "12px" }}>
    <button type="button" style={link} onClick={() => { setOpen(true); setEmail(initialEmail) }}>Email me a sign-in code instead</button>
  </p>

  return <div id="login-code" data-testid="login-code" style={{ marginTop: "16px", paddingTop: "16px", borderTop: "0.5px solid var(--bl-e0d5c4)" }}>
    {error && <div role="alert" style={{ padding: "10px 14px", background: "var(--bl-fdf2f2)", border: "0.5px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }}>{error}</div>}
    {!sentTo ? <form onSubmit={e => { e.preventDefault(); void send(email) }}>
      <label htmlFor="code-email" style={label}>Email</label>
      <input id="code-email" ref={codeEmailRef} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@email.com" style={{ ...input, marginBottom: "6px" }} />
      <p style={{ fontSize: "12px", color: "var(--bl-6b5c42)", margin: "0 0 1rem" }}>We will email you an eight-digit code. It signs you in, and creates your account if you are new.</p>
      <button type="submit" disabled={busy || wait > 0} style={button(busy || wait > 0)}>{busy ? "Sending..." : wait > 0 ? `Try again in ${wait}s` : "Send my code"}</button>
    </form> : <form onSubmit={verify}>
      <p role="status" style={{ fontSize: "13px", color: "var(--bl-1a1208)", lineHeight: 1.5, margin: "0 0 12px" }}>We sent an eight-digit code to <strong style={{ wordBreak: "break-all" }}>{sentTo}</strong>. Check spam too.</p>
      <label htmlFor="login-otp" style={label}>8-digit code</label>
      <input id="login-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={12} value={code} onChange={e => setCode(e.target.value)} style={{ ...input, fontSize: "18px", letterSpacing: "4px", textAlign: "center", marginBottom: "1rem" }} />
      <button type="submit" disabled={busy} style={button(busy)}>{busy ? "Checking..." : "Verify code and log in"}</button>
      <p style={{ display: "flex", justifyContent: "space-between", margin: "10px 0 0", fontSize: "12px" }}>
        <button type="button" style={link} onClick={() => { setSentTo(null); setError(null) }}>Change email</button>
        <button type="button" style={{ ...link, opacity: wait > 0 ? .6 : 1 }} disabled={wait > 0 || busy} onClick={() => void send(sentTo)}>{wait > 0 ? `Resend in ${wait}s` : "Resend code"}</button>
      </p>
    </form>}
  </div>
}
