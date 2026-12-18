"use client"

import { SharedBookContext } from "@/components/shared-book-context"
import { authReturnFromLocation, callbackUrl } from "@/lib/auth-return"
import type React from "react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { GoogleSignInButton } from "@/components/google-sign-in-button"
import { CONSENT_LEAD, CONSENT_REST, signupConsentMetadata } from "@/lib/marketing-consent"
import {
  ALREADY_REGISTERED_TEXT,
  DEFAULT_COOLDOWN_SECONDS,
  FIRST_NAME_REQUIRED_TEXT,
  codeErrorText,
  cooldownSeconds,
  isRateLimited,
  looksAlreadyRegistered,
  signupErrorText,
  waitText,
} from "@/lib/signup-error.mjs"
import { suggestEmail } from "@/lib/email-typo.mjs"
import { readStoredSource, signupSourceMetadata } from "@/lib/signup-source"
import { track } from "@/lib/usage"

function BookLogLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="17" width="22" height="5" rx="1.5" fill="var(--bl-c17f3e)" />
      <rect x="3" y="10.5" width="17" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.62" />
      <rect x="3" y="4" width="12" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.32" />
    </svg>
  )
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  border: "0.5px solid var(--bl-d4c5a9)",
  borderRadius: "7px",
  fontSize: "13px",
  color: "var(--bl-1a1208)",
  background: "var(--bl-fff)",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "DM Sans, sans-serif",
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "12px",
  color: "var(--bl-6b5c42)",
  fontWeight: "500",
  marginBottom: "4px",
}

const errorBox: React.CSSProperties = { padding: "10px 14px", background: "var(--bl-fdf2f2)", border: "0.5px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }
const noteBox: React.CSSProperties = { padding: "10px 14px", background: "var(--bl-f5ede0)", border: "0.5px solid var(--bl-e0c9a8)", color: "var(--bl-7a5530)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }
const linkButton: React.CSSProperties = { background: "none", border: "none", padding: 0, color: "var(--bl-c17f3e)", fontWeight: 500, fontSize: "inherit", cursor: "pointer", fontFamily: "DM Sans, sans-serif", textDecoration: "underline" }

function primaryButton(disabled: boolean): React.CSSProperties {
  return { width: "100%", padding: "10px", background: disabled ? "var(--bl-d4a574)" : "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "13px", fontWeight: "500", cursor: disabled ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }
}

// The address waiting for its code survives a refresh of this tab (this browser only).
const PENDING_KEY = "booklog.signup.pending"
// Supabase's wait before another email: per address, or for everyone ("*") when the
// whole project is throttled.
const COOLDOWN_KEY = "booklog.signup.cooldown"

type Cooldown = { email: string; until: number }
type WaitKind = "signup" | "resend"

function readSession<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeSession(key: string, value: unknown) {
  try {
    if (value === null) window.sessionStorage.removeItem(key)
    else window.sessionStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export default function SignupPage() {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Unticked by default: a pre-ticked box is not valid consent.
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const signupInFlight = useRef(false)
  const [message, setMessage] = useState<string | null>(null)

  // Step 2: "Check your email", with the address shown back, a code box and resend.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [codeError, setCodeError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [resends, setResends] = useState(0)

  // "Did you mean ...?" Only a suggestion; the reader picks.
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const [keptAddress, setKeptAddress] = useState<string | null>(null)
  const [typoOutcome, setTypoOutcome] = useState<"none" | "accepted" | "kept">("none")

  const [cooldown, setCooldown] = useState<Cooldown | null>(null)
  const [waitKind, setWaitKind] = useState<WaitKind | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const emailRef = useRef<HTMLInputElement>(null)
  const firstNameRef = useRef<HTMLInputElement>(null)
  const [firstNameError, setFirstNameError] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)

  const [nextPath, setNextPath] = useState("/books")
  useEffect(() => {
    setNextPath(authReturnFromLocation())
    const pending = readSession<{ email: string }>(PENDING_KEY)
    if (pending?.email) {
      setPendingEmail(pending.email)
      setEmail(pending.email)
    }
    const saved = readSession<Cooldown>(COOLDOWN_KEY)
    if (saved && saved.until > Date.now()) setCooldown(saved)
  }, [])

  // One tick a second while a wait is running.
  useEffect(() => {
    if (!cooldown) return
    const timer = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= cooldown.until) {
        setCooldown(null)
        writeSession(COOLDOWN_KEY, null)
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const router = useRouter()
  const { signUp } = useAuth()

  const secondsLeftFor = (address: string) => {
    if (!cooldown) return 0
    if (cooldown.email !== "*" && !same(cooldown.email, address)) return 0
    return Math.max(0, Math.ceil((cooldown.until - now) / 1000))
  }

  const startCooldown = (address: string, seconds: number, kind: WaitKind | null) => {
    const next = { email: address.trim().toLowerCase(), until: Date.now() + seconds * 1000 }
    setCooldown(next)
    setNow(Date.now())
    setWaitKind(kind)
    writeSession(COOLDOWN_KEY, next)
  }

  const showCheckStep = (address: string) => {
    setPendingEmail(address)
    setCode("")
    setCodeError(null)
    writeSession(PENDING_KEY, { email: address })
    // Supabase will refuse another email to this address for about a minute anyway.
    startCooldown(address, DEFAULT_COOLDOWN_SECONDS, null)
    setTimeout(() => codeRef.current?.focus(), 50)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (signupInFlight.current) return
    setError(null)
    setNotice(null)
    setMessage(null)

    // First name is required; last name is optional.
    if (!firstName.trim()) {
      setFirstNameError(true)
      firstNameRef.current?.focus()
      return
    }

    const address = email.trim()
    if (secondsLeftFor(address) > 0) {
      setWaitKind("signup")
      return
    }

    // A likely typo stops the submit once, with the suggestion. Keeping the address is one click.
    const suggested = suggestEmail(address)
    if (suggested && keptAddress !== address) {
      setSuggestion(suggested)
      return
    }

    signupInFlight.current = true
    setIsLoading(true)

    try {
      const { data, error } = await signUp(email, password, { first_name: firstName, last_name: lastName, ...signupConsentMetadata(marketingOptIn), ...signupSourceMetadata(readStoredSource()) })

      if (error) {
        if (isRateLimited(error)) {
          // Throttled: no email was sent for this request.
          const perAddress = /after \d+ seconds?/i.test(error.message || "")
          startCooldown(perAddress ? address : "*", cooldownSeconds(error), "signup")
        } else {
          setError(signupErrorText(error))
        }
      } else if (data.user && !data.session) {
        if (looksAlreadyRegistered(data.user)) {
          // Supabase sends nothing for an address that already has an account.
          setNotice(ALREADY_REGISTERED_TEXT)
        } else {
          // Email confirmation is on: no session until the code or link is used.
          showCheckStep(address)
        }
      } else if (data.user) {
        setMessage("Account created successfully! Redirecting...")

        try {
          const supabase = createClientSupabaseClient()
          await supabase.auth.updateUser({
            data: { first_name: firstName, last_name: lastName },
          })
          await supabase.from("profiles").update({ name: firstName }).eq("user_id", data.user.id)
        } catch (err) {
          console.error("Failed to update user metadata:", err)
        }

        setTimeout(() => {
          router.push(authReturnFromLocation())
        }, 1500)
      }
    } catch (err) {
      setError("An unexpected error occurred")
      console.error(err)
    } finally {
      signupInFlight.current = false
      setIsLoading(false)
    }
  }

  const acceptSuggestion = () => {
    if (!suggestion) return
    setEmail(suggestion)
    setSuggestion(null)
    setTypoOutcome("accepted")
    emailRef.current?.focus()
  }

  const keepTyped = () => {
    setKeptAddress(email.trim())
    setSuggestion(null)
    setTypoOutcome("kept")
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingEmail || verifying) return
    const token = code.replace(/\s+/g, "")
    if (!/^\d{6,10}$/.test(token)) {
      setCodeError("Enter the code from the email. It is made of numbers only.")
      return
    }
    setVerifying(true)
    setCodeError(null)
    try {
      const supabase = createClientSupabaseClient()
      const { data, error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: "email" })
      if (error || !data.session) {
        setCodeError(codeErrorText(error))
        return
      }
      writeSession(PENDING_KEY, null)
      writeSession(COOLDOWN_KEY, null)
      track("signup.code_verified", { typo_prompt: typoOutcome, resends })
      try {
        if (firstName && data.user) await supabase.from("profiles").update({ name: firstName }).eq("user_id", data.user.id)
      } catch (err) {
        console.error("Failed to update profile name:", err)
      }
      router.push(authReturnFromLocation())
    } catch (err) {
      setCodeError("Something went wrong. Please try again.")
      console.error(err)
    } finally {
      setVerifying(false)
    }
  }

  const handleResend = async () => {
    if (!pendingEmail || resending) return
    setNotice(null)
    setCodeError(null)
    if (secondsLeftFor(pendingEmail) > 0) {
      setWaitKind("resend")
      return
    }
    setResending(true)
    try {
      const supabase = createClientSupabaseClient()
      const { error } = await supabase.auth.resend({ type: "signup", email: pendingEmail, options: { emailRedirectTo: callbackUrl() } })
      if (error) {
        if (isRateLimited(error)) {
          const perAddress = /after \d+ seconds?/i.test(error.message || "")
          startCooldown(perAddress ? pendingEmail : "*", cooldownSeconds(error), "resend")
        } else {
          setCodeError("We could not send a new email. Please try again in a minute.")
        }
        return
      }
      setResends((n) => n + 1)
      setCode("")
      startCooldown(pendingEmail, DEFAULT_COOLDOWN_SECONDS, null)
      setNotice(`We sent a new email to ${pendingEmail}. Use the code in the newest email.`)
    } catch (err) {
      setCodeError("We could not send a new email. Please try again in a minute.")
      console.error(err)
    } finally {
      setResending(false)
    }
  }

  const startAgain = () => {
    writeSession(PENDING_KEY, null)
    setPendingEmail(null)
    setCode("")
    setCodeError(null)
    setNotice(null)
    setWaitKind(null)
    setKeptAddress(null)
    setTypoOutcome("none")
    setTimeout(() => {
      emailRef.current?.focus()
      emailRef.current?.select()
    }, 50)
  }

  const formWait = secondsLeftFor(email)
  const resendWait = pendingEmail ? secondsLeftFor(pendingEmail) : 0
  const showResendWait = waitKind === "resend" && !!pendingEmail

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4" style={{ background: "var(--bl-faf7f2)", fontFamily: "DM Sans, sans-serif" }}>

      {/* Logo */}
      <Link href="/" className="mb-8 flex items-center gap-2" style={{ textDecoration: "none" }}>
        <BookLogLogo size={22} />
        <span style={{ fontFamily: "Georgia, serif", fontSize: "18px", color: "var(--bl-1a1208)", fontWeight: "normal" }}>BookLog</span>
      </Link>

      {/* Card */}
      <div className="w-full" style={{ maxWidth: "400px", background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "12px", padding: "2rem" }}>
        {pendingEmail ? (
          <>
            <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "8px" }}>Check your email</h1>
            <p style={{ fontSize: "13px", color: "var(--bl-6b5c42)", marginBottom: "4px" }}>We sent a code to</p>
            <p data-testid="pending-email" style={{ fontSize: "16px", fontWeight: 600, color: "var(--bl-1a1208)", wordBreak: "break-all", marginBottom: "6px" }}>{pendingEmail}</p>
            <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginBottom: "1.25rem" }}>
              Not the right email?{" "}
              <button type="button" onClick={startAgain} style={linkButton}>Start again</button>
            </p>

            <div aria-live="polite">
              {notice && <div style={noteBox}>{notice}</div>}
              {codeError && <div role="alert" style={errorBox}>{codeError}</div>}
            </div>
            {showResendWait && resendWait > 0 && (
              <div role="timer" aria-label={waitText(resendWait, "resend")} data-testid="wait-timer" style={noteBox}>{waitText(resendWait, "resend")}</div>
            )}

            <form onSubmit={handleVerify}>
              <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="signup-code" style={labelStyle}>Code from the email</label>
                <input
                  ref={codeRef}
                  id="signup-code"
                  name="signup-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  style={{ ...inputStyle, fontSize: "18px", letterSpacing: "4px", textAlign: "center" }}
                />
              </div>
              <button type="submit" disabled={verifying} style={primaryButton(verifying)}>
                {verifying ? "Checking..." : "Confirm and continue"}
              </button>
            </form>

            <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "1rem", lineHeight: 1.5 }}>
              You can also open the link in the email. Check spam if you cannot find it.
            </p>

            <button
              type="button"
              onClick={handleResend}
              disabled={resending || resendWait > 0}
              style={{ width: "100%", marginTop: "0.75rem", padding: "9px", background: "var(--bl-fff)", color: resendWait > 0 ? "var(--bl-a8927a)" : "var(--bl-1a1208)", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontSize: "13px", fontWeight: "500", cursor: resending || resendWait > 0 ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }}
            >
              {resending ? "Sending..." : resendWait > 0 ? `Resend email in ${resendWait}s` : "Resend email"}
            </button>
          </>
        ) : (
          <>
            <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "4px" }}>Create your account</h1>
            {nextPath === "/books" ? <p style={{ fontSize: "13px", color: "var(--bl-8a7560)", marginBottom: "1.5rem" }}>Start tracking your reading today</p> : <div className="h-5" />}

            <SharedBookContext nextPath={nextPath} />

            <div aria-live="polite">
              {error && <div role="alert" style={errorBox}>{error}</div>}
              {notice && (
                <div style={noteBox}>
                  {notice}{" "}
                  <Link href={`/login?next=${encodeURIComponent(nextPath)}`} style={{ color: "var(--bl-c17f3e)", fontWeight: 500 }}>Log in</Link>
                </div>
              )}
              {message && <div style={noteBox}>{message}</div>}
            </div>
            {formWait > 0 && (
              <div role="timer" aria-label={waitText(formWait, "signup")} data-testid="wait-timer" style={noteBox}>{waitText(formWait, "signup")}</div>
            )}

            <GoogleSignInButton onError={setError} prominent />

            <form onSubmit={handleSubmit}>
              {/* First / Last name row */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "1rem", alignItems: "start" }}>
                <div>
                  <label htmlFor="first-name" style={labelStyle}>First name</label>
                  <input
                    ref={firstNameRef}
                    id="first-name"
                    name="first-name"
                    type="text"
                    autoComplete="given-name"
                    aria-required="true"
                    aria-invalid={firstNameError || undefined}
                    aria-describedby={firstNameError ? "first-name-error" : undefined}
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value)
                      if (firstNameError && e.target.value.trim()) setFirstNameError(false)
                    }}
                    style={{ ...inputStyle, ...(firstNameError ? { border: "1px solid var(--bl-a04040)" } : {}) }}
                  />
                  {firstNameError && (
                    <p id="first-name-error" role="alert" style={{ marginTop: "4px", fontSize: "12px", color: "var(--bl-a04040)" }}>{FIRST_NAME_REQUIRED_TEXT}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="last-name" style={labelStyle}>Last name (optional)</label>
                  <input id="last-name" name="last-name" type="text" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} style={inputStyle} />
                </div>
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="email" style={labelStyle}>Email</label>
                <input
                  ref={emailRef}
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setSuggestion(null)
                  }}
                  onBlur={() => {
                    const s = suggestEmail(email)
                    if (s && keptAddress !== email.trim()) setSuggestion(s)
                  }}
                  aria-describedby={suggestion ? "email-suggestion" : undefined}
                  placeholder="you@email.com"
                  style={inputStyle}
                />
                {suggestion && (
                  <div id="email-suggestion" role="status" style={{ marginTop: "6px", fontSize: "12px", color: "var(--bl-6b5c42)", lineHeight: 1.6 }}>
                    Did you mean <strong style={{ color: "var(--bl-1a1208)", wordBreak: "break-all" }}>{suggestion}</strong>?{" "}
                    <button type="button" onClick={acceptSuggestion} style={linkButton}>Use this</button>
                    {" · "}
                    <button type="button" onClick={keepTyped} style={linkButton}>Keep what I typed</button>
                  </div>
                )}
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="password" style={labelStyle}>Password</label>
                <input id="password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle} />
              </div>

              <label htmlFor="marketing-opt-in" style={{ display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", background: "var(--bl-f3ede3)", borderRadius: "7px", fontSize: "13px", lineHeight: 1.45, color: "var(--bl-1a1208)", cursor: "pointer", marginBottom: "1rem" }}>
                <input id="marketing-opt-in" name="marketing-opt-in" type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} style={{ width: "18px", height: "18px", margin: "1px 0 0", flexShrink: 0, accentColor: "var(--bl-c17f3e)" }} />
                <span><strong style={{ fontWeight: 600 }}>{CONSENT_LEAD}</strong> {CONSENT_REST}</span>
              </label>

              <button type="submit" disabled={isLoading || formWait > 0} style={primaryButton(isLoading || formWait > 0)}>
                {isLoading ? "Creating account..." : formWait > 0 ? `Try again in ${formWait}s` : "Create account"}
              </button>
            </form>
          </>
        )}

        <p style={{ textAlign: "center", fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "1.25rem" }}>
          Already have an account?{" "}
          <Link href={`/login?next=${encodeURIComponent(nextPath)}`} style={{ color: "var(--bl-c17f3e)", textDecoration: "none", fontWeight: "500" }}>
            Log in
          </Link>
        </p>
        <p style={{ textAlign: "center", marginTop: "18px", fontSize: "12px" }}><Link href="/privacy" style={{ color: "var(--bl-6b5c42)" }}>Privacy</Link></p>
      </div>
    </div>
  )
}
