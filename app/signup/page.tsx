"use client"

import { SharedBookContext } from "@/components/shared-book-context"
import { GuestBookContext } from "@/components/guest-book-context"
import { guestNonceFromReturn, rememberGuestEmail } from "@/lib/guest-save"
import { authReturnFromLocation, callbackUrl, safeAuthReturn } from "@/lib/auth-return"
import type React from "react"
import Link from "next/link"
import { Suspense, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { GoogleSignInButton } from "@/components/google-sign-in-button"
import { CONSENT_LEAD, CONSENT_REST, signupConsentMetadata } from "@/lib/marketing-consent"
import {
  DEFAULT_COOLDOWN_SECONDS,
  FIRST_NAME_REQUIRED_TEXT,
  SIGNUP_RATE_LIMIT_TEXT,
  codeErrorText,
  cooldownSeconds,
  isRateLimited,
  isExistingSignupError,
  parseSignupOtp,
  signupErrorText,
  waitText,
} from "@/lib/signup-error.mjs"
import { suggestEmail } from "@/lib/email-typo.mjs"
import { makePendingSignup, matchingPendingSignup, PENDING_SIGNUP_KEY } from "@/lib/signup-pending.mjs"
import { readStoredSource, signupSourceMetadata } from "@/lib/signup-source"
import { HONEYPOT_FIELD, HONEYPOT_STOP_TEXT, honeypotEnabled, honeypotTripped } from "@/lib/signup-honeypot.mjs"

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

// Only matching, unexpired signup intent survives a refresh of this tab.
const PENDING_KEY = PENDING_SIGNUP_KEY
// Supabase's wait before another email: per address, or for everyone ("*") when the
// whole project is throttled.
const COOLDOWN_KEY = "booklog.signup.cooldown"

type Cooldown = { email: string; until: number; exact: boolean; local?: boolean }
type PendingSignup = ReturnType<typeof makePendingSignup>
// Enable only where the active confirmation email has a verified code and link.
const SIGNUP_CODE_ENABLED = process.env.NEXT_PUBLIC_BOOKLOG_SIGNUP_CODE === "true"
// Vercel preview and production builds: a hidden box that stops a filled-in submit before Supabase is called.
const HONEYPOT_ON = honeypotEnabled(process.env.NEXT_PUBLIC_VERCEL_ENV)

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
  return <Suspense fallback={null}><SignupRoute /></Suspense>
}

function SignupRoute() {
  const search = useSearchParams()
  const nextPath = safeAuthReturn(search.get("next"))
  // Set by the auth callback when Google sign-in was cancelled or failed during find-a-book-first.
  const googleFailed = search.get("google") === "failed"
  return <SignupPageForIntent key={nextPath} nextPath={nextPath} googleFailed={googleFailed} />
}

function SignupPageForIntent({ nextPath, googleFailed = false }: { nextPath: string; googleFailed?: boolean }) {
  // Find-a-book-first: one email field and a password, no name (asked after the first save, on My Books).
  const guestNonce = guestNonceFromReturn(nextPath)
  const guest = guestNonce !== null
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Unticked by default: a pre-ticked box is not valid consent.
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  // Find-a-book-first: two buttons first (Google, email). The email step asks for the address only and
  // signs the reader in with the eight-digit code, so a new reader never sets a password here.
  const [emailStep, setEmailStep] = useState(false)
  const [error, setError] = useState<string | null>(guest && googleFailed ? "Google sign-in did not finish. Nothing was saved. Try again or use email." : null)
  const [notice, setNotice] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const signupInFlight = useRef(false)
  const [message, setMessage] = useState<string | null>(null)

  // Step 2: "Check your email", with the address shown back, a code box and resend.
  const [pending, setPending] = useState<PendingSignup | null>(null)
  const active = useRef(false)
  const [code, setCode] = useState("")
  const [codeError, setCodeError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const pendingAction = useRef<"verify" | "resend" | null>(null)

  // "Did you mean ...?" Only a suggestion; the reader picks.
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const [keptAddress, setKeptAddress] = useState<string | null>(null)

  const [cooldown, setCooldown] = useState<Cooldown | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const emailRef = useRef<HTMLInputElement>(null)
  const firstNameRef = useRef<HTMLInputElement>(null)
  const [firstNameError, setFirstNameError] = useState(false)
  const codeRef = useRef<HTMLInputElement>(null)
  // Read from the box at submit time, never kept in state or logged.
  const honeypotRef = useRef<HTMLInputElement>(null)

  const stillOnIntent = () => active.current && authReturnFromLocation() === nextPath

  useEffect(() => {
    active.current = true
    const restored = matchingPendingSignup(readSession(PENDING_KEY), nextPath)
    if (restored) {
      setPending(restored)
      setEmail(restored.email)
    } else {
      writeSession(PENDING_KEY, null)
    }
    const saved = readSession<Cooldown>(COOLDOWN_KEY)
    if (saved && saved.until > Date.now()) setCooldown(saved)
    return () => { active.current = false }
  }, [nextPath])

  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(() => {
      if (authReturnFromLocation() !== nextPath) return
      writeSession(PENDING_KEY, null)
      setPending(null)
      setCode("")
      setCodeError(null)
      setNotice(null)
    }, Math.max(0, pending.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [pending, nextPath])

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

  const secondsLeftFor = (address: string, at = now) => {
    if (!cooldown) return 0
    if (cooldown.email !== "*" && !same(cooldown.email, address)) return 0
    return Math.max(0, Math.ceil((cooldown.until - at) / 1000))
  }

  const startCooldown = (address: string, seconds: number, exact: boolean, local = false) => {
    const next = { email: address.trim().toLowerCase(), until: Date.now() + seconds * 1000, exact, local }
    setCooldown(next)
    setNow(Date.now())
    writeSession(COOLDOWN_KEY, next)
  }

  const startThrottleWait = (address: string, error: Parameters<typeof cooldownSeconds>[0]) => {
    const seconds = cooldownSeconds(error)
    // A local backoff is not a prediction of when an unclassified quota resets.
    startCooldown(seconds === null ? "*" : address, seconds ?? DEFAULT_COOLDOWN_SECONDS, seconds !== null)
  }

  const showCheckStep = (address: string) => {
    if (!stillOnIntent()) return
    const intent = makePendingSignup(address, nextPath)
    setPending(intent)
    setPassword("")
    setCode("")
    setCodeError(null)
    writeSession(PENDING_KEY, intent)
    // This wait is a BookLog control, not a promise the mail provider is ready.
    startCooldown(address, DEFAULT_COOLDOWN_SECONDS, true, true)
    if (SIGNUP_CODE_ENABLED) setTimeout(() => codeRef.current?.focus(), 50)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (signupInFlight.current || !stillOnIntent()) return
    setError(null)
    setNotice(null)
    setMessage(null)

    // Honeypot: filled in means stop here. Nothing goes to Supabase, so no account
    // and no email. The box is cleared so a reader caught by mistake can just submit again.
    if (HONEYPOT_ON && honeypotRef.current && honeypotTripped(honeypotRef.current.value)) {
      honeypotRef.current.value = ""
      setError(HONEYPOT_STOP_TEXT)
      return
    }

    // First name is required; last name is optional. Find-a-book-first asks for it after the save instead.
    if (!firstName.trim()) {
      if (!guest) {
        setFirstNameError(true)
        firstNameRef.current?.focus()
        return
      }
    }

    const address = email.trim()
    if (secondsLeftFor(address, Date.now()) > 0) return

    // A likely typo stops the submit once, with the suggestion. Keeping the address is one click.
    const suggested = suggestEmail(address)
    if (suggested && keptAddress !== address) {
      setSuggestion(suggested)
      return
    }

    // The save request finishes only on the account with this address.
    if (guest) rememberGuestEmail(guestNonce, address)

    signupInFlight.current = true
    setIsLoading(true)

    if (guest) {
      try {
        // New address: creates the account (metadata gives the consent choice and source, as in signup).
        // Existing address: signs that reader into their own account. Their password is not touched.
        const supabase = createClientSupabaseClient()
        const { error } = await supabase.auth.signInWithOtp({ email: address, options: { shouldCreateUser: true, emailRedirectTo: callbackUrl(nextPath), data: { ...signupConsentMetadata(marketingOptIn), ...signupSourceMetadata(readStoredSource()) } } })
        if (!stillOnIntent()) return
        if (error) {
          if (isRateLimited(error)) startThrottleWait(address, error)
          else setError(signupErrorText(error))
        } else {
          showCheckStep(address)
        }
      } catch (err) {
        setError("An unexpected error occurred")
        console.error(err)
      } finally {
        signupInFlight.current = false
        setIsLoading(false)
      }
      return
    }

    try {
      const { data, error } = await signUp(email, password, { first_name: firstName, last_name: lastName, ...signupConsentMetadata(marketingOptIn), ...signupSourceMetadata(readStoredSource()) })

      if (!stillOnIntent()) return
      if (isExistingSignupError(error) || (!error && data.user && !data.session)) {
        showCheckStep(address)
      } else if (error) {
        if (isRateLimited(error)) {
          startThrottleWait(address, error)
        } else {
          setError(signupErrorText(error))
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
          if (stillOnIntent()) router.push(nextPath)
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
    emailRef.current?.focus()
  }

  const keepTyped = () => {
    setKeptAddress(email.trim())
    setSuggestion(null)
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    const intent = matchingPendingSignup(pending, nextPath)
    if (!SIGNUP_CODE_ENABLED || !intent || !stillOnIntent() || pendingAction.current) return
    const token = parseSignupOtp(code)
    if (!token) {
      setCodeError("Enter the eight-digit code from the email.")
      return
    }
    pendingAction.current = "verify"
    setVerifying(true)
    setCodeError(null)
    let verified = false
    try {
      const supabase = createClientSupabaseClient()
      const { data, error } = await supabase.auth.verifyOtp({ email: intent.email, token, type: "email" })
      if (!stillOnIntent() || !matchingPendingSignup(intent, nextPath)) return
      if (error || !data.session || !data.user) {
        setCodeError(codeErrorText(error))
        return
      }
      writeSession(PENDING_KEY, null)
      writeSession(COOLDOWN_KEY, null)
      verified = true
      if (stillOnIntent()) router.push(intent.next)
    } catch (err) {
      setCodeError("Something went wrong. Please try again.")
      console.error(err)
    } finally {
      if (!verified) {
        pendingAction.current = null
        setVerifying(false)
      }
    }
  }

  const handleResend = async () => {
    const intent = matchingPendingSignup(pending, nextPath)
    if (!intent || !stillOnIntent() || pendingAction.current || secondsLeftFor(intent.email, Date.now()) > 0) return
    setNotice(null)
    setCodeError(null)
    pendingAction.current = "resend"
    setResending(true)
    try {
      const supabase = createClientSupabaseClient()
      const { error } = guest
        ? await supabase.auth.signInWithOtp({ email: intent.email, options: { shouldCreateUser: true, emailRedirectTo: callbackUrl(intent.next) } })
        : await supabase.auth.resend({ type: "signup", email: intent.email, options: { emailRedirectTo: callbackUrl(intent.next) } })
      if (!stillOnIntent() || !matchingPendingSignup(intent, nextPath)) return
      if (error && !isExistingSignupError(error)) {
        if (isRateLimited(error)) {
          startThrottleWait(intent.email, error)
        } else {
          setCodeError("We couldn't confirm that an email was sent. Check your inbox or try again later.")
        }
        return
      }
      setCode("")
      startCooldown(intent.email, DEFAULT_COOLDOWN_SECONDS, true, true)
      setNotice("Check your inbox and spam for a BookLog email.")
    } catch (err) {
      setCodeError("We couldn't confirm that an email was sent. Check your inbox or try again later.")
      console.error(err)
    } finally {
      pendingAction.current = null
      setResending(false)
    }
  }

  const startAgain = () => {
    if (pendingAction.current) return
    writeSession(PENDING_KEY, null)
    setPending(null)
    setCode("")
    setCodeError(null)
    setNotice(null)
    setKeptAddress(null)
    setTimeout(() => {
      emailRef.current?.focus()
      emailRef.current?.select()
    }, 50)
  }

  const pendingEmail = matchingPendingSignup(pending, nextPath)?.email
  const formWait = secondsLeftFor(email)
  const resendWait = pendingEmail ? secondsLeftFor(pendingEmail) : 0
  const exactWait = cooldown?.exact === true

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
            {guest && <GuestBookContext nextPath={nextPath} waiting />}
            <p style={{ fontSize: "13px", color: "var(--bl-6b5c42)", marginBottom: "4px" }}>Check for a BookLog email at</p>
            <p data-testid="pending-email" style={{ fontSize: "16px", fontWeight: 600, color: "var(--bl-1a1208)", wordBreak: "break-all", marginBottom: "6px" }}>{pendingEmail}</p>
            <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginBottom: "1.25rem" }}>
              Not the right email?{" "}
              <button type="button" onClick={startAgain} disabled={verifying || resending} style={linkButton}>Start again</button>
            </p>

            <div aria-live="polite">
              {notice && <div style={noteBox}>{notice}</div>}
              {codeError && <div role="alert" style={errorBox}>{codeError}</div>}
            </div>
            {resendWait > 0 && exactWait && (
              <div role="timer" aria-label={waitText(resendWait, "resend", cooldown?.local)} data-testid="wait-timer" style={noteBox}>{waitText(resendWait, "resend", cooldown?.local)}</div>
            )}

            {resendWait > 0 && !exactWait && <div role="status" style={noteBox}>{SIGNUP_RATE_LIMIT_TEXT}</div>}

            {SIGNUP_CODE_ENABLED && <form onSubmit={handleVerify}>
              <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="signup-code" style={labelStyle}>8-digit code from the email</label>
                <input
                  ref={codeRef}
                  id="signup-code"
                  name="signup-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={16}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  style={{ ...inputStyle, fontSize: "18px", letterSpacing: "4px", textAlign: "center" }}
                />
              </div>
              <button type="submit" disabled={verifying || resending} style={primaryButton(verifying || resending)}>
                {verifying ? "Checking..." : guest ? "Confirm and save my book" : "Confirm and continue"}
              </button>
            </form>}

            <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "1rem", lineHeight: 1.5 }}>
              {SIGNUP_CODE_ENABLED ? "You can also open the link in the email." : "If you receive a BookLog email, open its link to confirm your address."} Check spam if you cannot find it.
            </p>
            <p style={{ fontSize: "12px", marginTop: "0.75rem" }}>
              If you already have an account, <Link href={`/login?next=${encodeURIComponent(nextPath)}`} style={{ textDecoration: "underline" }}>log in</Link> or <Link href="/forgot-password" style={{ textDecoration: "underline" }}>reset your password</Link>.
            </p>

            <button
              type="button"
              onClick={handleResend}
              disabled={verifying || resending || resendWait > 0}
              style={{ width: "100%", marginTop: "0.75rem", padding: "9px", background: "var(--bl-fff)", color: resendWait > 0 ? "var(--bl-a8927a)" : "var(--bl-1a1208)", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontSize: "13px", fontWeight: "500", cursor: resending || resendWait > 0 ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }}
            >
              {resending ? "Sending..." : resendWait > 0 ? (exactWait ? `Resend email in ${resendWait}s` : "Resend later") : "Resend email"}
            </button>
          </>
        ) : (
          <>
            <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "4px" }}>{guest ? "Keep it on your free shelf" : "Create your account"}</h1>
            {nextPath === "/books" ? <p style={{ fontSize: "13px", color: "var(--bl-8a7560)", marginBottom: "1.5rem" }}>Start tracking your reading today</p> : <div className="h-5" />}
            <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginBottom: "1.25rem" }}>BookLog is free to use. No payment details and no discount code needed.</p>

            {guest ? <GuestBookContext nextPath={nextPath} /> : <SharedBookContext nextPath={nextPath} />}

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
            {formWait > 0 && !exactWait && <div role="status" style={noteBox}>{SIGNUP_RATE_LIMIT_TEXT}</div>}
            {formWait > 0 && exactWait && (
              <div role="timer" aria-label={waitText(formWait, "signup", cooldown?.local)} data-testid="wait-timer" style={noteBox}>{waitText(formWait, "signup", cooldown?.local)}</div>
            )}

            {guest && !emailStep ? (
              <div data-testid="guest-gate">
                <GoogleSignInButton onError={setError} prominent />
                <button type="button" onClick={() => { setError(null); setEmailStep(true); setTimeout(() => emailRef.current?.focus(), 50) }} style={{ ...primaryButton(false), background: "var(--bl-fff)", color: "var(--bl-1a1208)", border: "1px solid var(--bl-d4c5a9)", marginTop: "10px" }}>
                  Continue with email
                </button>
              </div>
            ) : (<>
            {!guest && <GoogleSignInButton onError={setError} prominent />}

            {guest && <button type="button" onClick={() => { setError(null); setEmailStep(false) }} style={{ ...linkButton, marginBottom: "12px" }}>&larr; Other ways to continue</button>}
            <form onSubmit={handleSubmit}>
              {/* First / Last name row */}
              {!guest && (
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
              )}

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

              {!guest && <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="password" style={labelStyle}>Password</label>
                <input id="password" name="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle} />
              </div>}
              {guest && <p style={{ fontSize: "12px", color: "var(--bl-6b5c42)", margin: "-4px 0 1rem", lineHeight: 1.45 }}>We will email you an eight-digit code. No password needed.</p>}

              <label htmlFor="marketing-opt-in" style={{ display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", background: "var(--bl-f3ede3)", borderRadius: "7px", fontSize: "13px", lineHeight: 1.45, color: "var(--bl-1a1208)", cursor: "pointer", marginBottom: "1rem" }}>
                <input id="marketing-opt-in" name="marketing-opt-in" type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} style={{ width: "18px", height: "18px", margin: "1px 0 0", flexShrink: 0, accentColor: "var(--bl-c17f3e)" }} />
                <span><strong style={{ fontWeight: 600 }}>{CONSENT_LEAD}</strong> {CONSENT_REST}</span>
              </label>

              {HONEYPOT_ON && (
                <div
                  aria-hidden="true"
                  inert
                  data-testid="signup-honeypot"
                  style={{ position: "absolute", left: "-10000px", top: "auto", width: "1px", height: "1px", overflow: "hidden" }}
                >
                  <input
                    ref={honeypotRef}
                    id={HONEYPOT_FIELD}
                    name={HONEYPOT_FIELD}
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    defaultValue=""
                    data-1p-ignore="true"
                    data-lpignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                  />
                </div>
              )}

              <button type="submit" disabled={isLoading || formWait > 0} style={primaryButton(isLoading || formWait > 0)}>
                {isLoading ? (guest ? "Sending..." : "Creating account...") : formWait > 0 ? (exactWait ? `Try again in ${formWait}s` : "Try again later") : guest ? "Send my code" : "Create account"}
              </button>
            </form>
            </>)}
          </>
        )}

        <p style={{ textAlign: "center", fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "1.25rem" }}>
          {guest ? "Have a BookLog password?" : "Already have an account?"}{" "}
          <Link href={`/login?next=${encodeURIComponent(nextPath)}`} style={{ color: "var(--bl-c17f3e)", textDecoration: "none", fontWeight: "500" }}>
            {guest ? "Log in and save" : "Log in"}
          </Link>
        </p>
        <p style={{ textAlign: "center", marginTop: "18px", fontSize: "12px" }}><Link href="/contact" style={{ color: "var(--bl-6b5c42)" }}>Questions? Contact us</Link> · <Link href="/privacy" style={{ color: "var(--bl-6b5c42)" }}>Privacy</Link></p>
      </div>
    </div>
  )
}
