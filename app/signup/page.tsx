"use client"

import { SharedBookContext } from "@/components/shared-book-context"
import { authReturnFromLocation } from "@/lib/auth-return"
import type React from "react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { createClientSupabaseClient } from "@/lib/supabase/client"
import { GoogleSignInButton } from "@/components/google-sign-in-button"
import { CONSENT_LEAD, CONSENT_REST, signupConsentMetadata } from "@/lib/marketing-consent"
import { signupErrorText } from "@/lib/signup-error.mjs"
import { readStoredSource, signupSourceMetadata } from "@/lib/signup-source"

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

export default function SignupPage() {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  // Unticked by default: a pre-ticked box is not valid consent.
  const [marketingOptIn, setMarketingOptIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const signupInFlight = useRef(false)
  const [message, setMessage] = useState<string | null>(null)

  const [nextPath, setNextPath] = useState("/books")
  useEffect(()=>setNextPath(authReturnFromLocation()),[])
  const router = useRouter()
  const { signUp } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (signupInFlight.current) return
    signupInFlight.current = true
    setError(null)
    setMessage(null)

    setIsLoading(true)

    try {
      const { data, error } = await signUp(email, password, { first_name: firstName, last_name: lastName, ...signupConsentMetadata(marketingOptIn), ...signupSourceMetadata(readStoredSource()) })

      if (error) {
        setError(signupErrorText(error))
      } else if (data.user && !data.session) {
        // Email confirmation is on: there is no session until the link in the email is opened.
        setMessage(authReturnFromLocation() === "/books" ? "Check your email to confirm your account. The link signs you in and takes you straight to your library." : "Check your email to confirm your account. The link signs you in and returns you to BookLog to finish saving your book.")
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4" style={{ background: "var(--bl-faf7f2)", fontFamily: "DM Sans, sans-serif" }}>

      {/* Logo */}
      <Link href="/" className="mb-8 flex items-center gap-2" style={{ textDecoration: "none" }}>
        <BookLogLogo size={22} />
        <span style={{ fontFamily: "Georgia, serif", fontSize: "18px", color: "var(--bl-1a1208)", fontWeight: "normal" }}>BookLog</span>
      </Link>

      {/* Card */}
      <div className="w-full" style={{ maxWidth: "400px", background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "12px", padding: "2rem" }}>
        <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "4px" }}>Create your account</h1>
        {nextPath === "/books" ? <p style={{ fontSize: "13px", color: "var(--bl-8a7560)", marginBottom: "1.5rem" }}>Start tracking your reading today</p> : <div className="h-5" />}

        <SharedBookContext nextPath={nextPath} />

        {error && (
          <div style={{ padding: "10px 14px", background: "var(--bl-fdf2f2)", border: "0.5px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }}>
            {error}
          </div>
        )}
        {message && (
          <div style={{ padding: "10px 14px", background: "var(--bl-f5ede0)", border: "0.5px solid var(--bl-e0c9a8)", color: "var(--bl-7a5530)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }}>
            {message}
          </div>
        )}

        <GoogleSignInButton onError={setError} />

        <form onSubmit={handleSubmit}>
          {/* First / Last name row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "1rem" }}>
            <div>
              <label htmlFor="first-name" style={labelStyle}>First name (optional)</label>
              <input id="first-name" name="first-name" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label htmlFor="last-name" style={labelStyle}>Last name (optional)</label>
              <input id="last-name" name="last-name" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} style={inputStyle} />
            </div>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label htmlFor="email" style={labelStyle}>Email</label>
            <input id="email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" style={inputStyle} />
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <label htmlFor="password" style={labelStyle}>Password</label>
            <input id="password" name="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" style={inputStyle} />
          </div>

          <label htmlFor="marketing-opt-in" style={{ display: "flex", alignItems: "flex-start", gap: "10px", padding: "10px 12px", background: "var(--bl-f3ede3)", borderRadius: "7px", fontSize: "13px", lineHeight: 1.45, color: "var(--bl-1a1208)", cursor: "pointer", marginBottom: "1rem" }}>
            <input id="marketing-opt-in" name="marketing-opt-in" type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} style={{ width: "18px", height: "18px", margin: "1px 0 0", flexShrink: 0, accentColor: "var(--bl-c17f3e)" }} />
            <span><strong style={{ fontWeight: 600 }}>{CONSENT_LEAD}</strong> {CONSENT_REST}</span>
          </label>

          <button
            type="submit"
            disabled={isLoading}
            style={{ width: "100%", padding: "10px", background: isLoading ? "var(--bl-d4a574)" : "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "13px", fontWeight: "500", cursor: isLoading ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }}
          >
            {isLoading ? "Creating account..." : "Create account"}
          </button>
        </form>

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
