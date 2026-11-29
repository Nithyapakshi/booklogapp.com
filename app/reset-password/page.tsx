"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { isRecoveryLink, resetBlockReason, RESET_BLOCK_MESSAGE, RECOVERY_USER_KEY } from "@/lib/reset-guard"

function BookLogLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="17" width="22" height="5" rx="1.5" fill="var(--bl-c17f3e)" />
      <rect x="3" y="10.5" width="17" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.62" />
      <rect x="3" y="4" width="12" height="5" rx="1.5" fill="var(--bl-c17f3e)" opacity="0.32" />
    </svg>
  )
}

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [wrongAccount, setWrongAccount] = useState(false)
  const clientRef = useRef<any>(null)
  const recoveryUserRef = useRef<string | null>(null)

  useEffect(() => {
    const fromLink = isRecoveryLink(window.location.hash, window.location.search)
    const remember = (id: string) => {
      recoveryUserRef.current = id
      try { sessionStorage.setItem(RECOVERY_USER_KEY, id) } catch {}
    }
    try { recoveryUserRef.current = sessionStorage.getItem(RECOVERY_USER_KEY) } catch {}
    const { createClient } = require("@supabase/supabase-js")
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
    clientRef.current = supabase
    const { data } = supabase.auth.onAuthStateChange((event: string, session: any) => {
      if (event === "PASSWORD_RECOVERY" && session?.user?.id) remember(session.user.id)
    })
    if (fromLink) {
      supabase.auth.getSession().then(({ data: d }: any) => {
        // A fresh link is the newest truth: it replaces any account remembered from an earlier reset in this tab.
        if (d?.session?.user?.id) remember(d.session.user.id)
      })
    }
    return () => data?.subscription?.unsubscribe()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password !== confirm) {
      setError("Passwords do not match")
      return
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters")
      return
    }

    setIsLoading(true)

    try {
      const { createClient } = await import("@supabase/supabase-js")
      const supabase = clientRef.current || createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      )

      // Only change the password of the account this reset link signed in.
      const { data: current } = await supabase.auth.getSession()
      const block = resetBlockReason(recoveryUserRef.current, current?.session?.user?.id ?? null)
      if (block) {
        setWrongAccount(block === "different_account")
        setError(RESET_BLOCK_MESSAGE[block])
        setIsLoading(false)
        return
      }

      const { error } = await supabase.auth.updateUser({ password })

      if (error) {
        setError(error.message)
        setIsLoading(false)
        return
      }

      try { sessionStorage.removeItem(RECOVERY_USER_KEY) } catch {}
      setSuccess(true)
      setTimeout(() => {
        window.location.href = "/books"
      }, 2000)
    } catch (err) {
      setError(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`)
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4" style={{ background: "var(--bl-faf7f2)", fontFamily: "DM Sans, sans-serif" }}>

      <Link href="/" className="mb-8 flex items-center gap-2" style={{ textDecoration: "none" }}>
        <BookLogLogo size={22} />
        <span style={{ fontFamily: "Georgia, serif", fontSize: "18px", color: "var(--bl-1a1208)", fontWeight: "normal" }}>BookLog</span>
      </Link>

      <div className="w-full" style={{ maxWidth: "400px", background: "var(--bl-fff)", border: "0.5px solid var(--bl-e0d5c4)", borderRadius: "12px", padding: "2rem" }}>

        {!success ? (
          <>
            <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "4px" }}>Set new password</h1>
            <p style={{ fontSize: "13px", color: "var(--bl-8a7560)", marginBottom: "1.5rem" }}>Choose a new password for your account</p>

            {error && (
              <div style={{ padding: "10px 14px", background: "var(--bl-fdf2f2)", border: "0.5px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)", borderRadius: "7px", fontSize: "13px", marginBottom: "1rem" }}>
                {error}
                {wrongAccount && (
                  <button
                    type="button"
                    onClick={async () => {
                      try { sessionStorage.removeItem(RECOVERY_USER_KEY) } catch {}
                      await clientRef.current?.auth.signOut()
                      window.location.href = "/login"
                    }}
                    style={{ display: "block", marginTop: "8px", padding: "6px 10px", background: "var(--bl-fff)", border: "0.5px solid var(--bl-e8c4c4)", color: "var(--bl-a04040)", borderRadius: "6px", fontSize: "12px", cursor: "pointer", fontFamily: "DM Sans, sans-serif" }}
                  >
                    Sign out
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: "1rem" }}>
                <label htmlFor="password" style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "500", marginBottom: "4px" }}>
                  New password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  style={{ width: "100%", padding: "8px 12px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-fff)", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ marginBottom: "1.5rem" }}>
                <label htmlFor="confirm" style={{ display: "block", fontSize: "12px", color: "var(--bl-6b5c42)", fontWeight: "500", marginBottom: "4px" }}>
                  Confirm password
                </label>
                <input
                  id="confirm"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                  placeholder="••••••••"
                  style={{ width: "100%", padding: "8px 12px", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontSize: "13px", color: "var(--bl-1a1208)", background: "var(--bl-fff)", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                style={{ width: "100%", padding: "10px", background: isLoading ? "var(--bl-d4a574)" : "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "13px", fontWeight: "500", cursor: isLoading ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }}
              >
                {isLoading ? "Updating..." : "Update password"}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 style={{ fontFamily: "Georgia, serif", fontSize: "22px", color: "var(--bl-1a1208)", fontWeight: "normal", marginBottom: "4px" }}>Password updated</h1>
            <p style={{ fontSize: "13px", color: "var(--bl-8a7560)", marginBottom: "1.5rem" }}>
              Your password has been changed. Redirecting to your books...
            </p>
            <Link
              href="/books"
              style={{ display: "block", width: "100%", padding: "10px", background: "var(--bl-c17f3e)", color: "var(--bl-primary-ink)", border: "none", borderRadius: "7px", fontSize: "13px", fontWeight: "500", textAlign: "center", textDecoration: "none", fontFamily: "DM Sans, sans-serif", boxSizing: "border-box" }}
            >
              Go to my books
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
