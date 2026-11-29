// Reset-password guard: the form may only change the password of the account the reset link was for.
// Without this, a second account signing in on the same browser mid-reset would have its password changed.

export type ResetBlock = null | "no_recovery" | "different_account"

// True when the page was opened from a password-reset email link (implicit or PKCE flow).
export function isRecoveryLink(hash: string, search: string): boolean {
  const h = new URLSearchParams((hash || "").replace(/^#/, ""))
  const s = new URLSearchParams((search || "").replace(/^\?/, ""))
  return h.get("type") === "recovery" || s.get("type") === "recovery" || s.has("code")
}

// recoveryUserId: the account the reset link signed in, captured on this page.
// currentUserId: the account signed in right now, read just before submitting.
export function resetBlockReason(recoveryUserId: string | null, currentUserId: string | null): ResetBlock {
  if (!recoveryUserId || !currentUserId) return "no_recovery"
  if (recoveryUserId !== currentUserId) return "different_account"
  return null
}

// Tab-scoped memory of the account the link signed in, so a page refresh does not lose it.
export const RECOVERY_USER_KEY = "bl-recovery-user"

export const RESET_BLOCK_MESSAGE: Record<Exclude<ResetBlock, null>, string> = {
  no_recovery: "This reset link has expired or was already used. Request a new one from the forgot password page.",
  different_account:
    "A different account is now signed in on this browser, so this reset was stopped. Sign out, then open the link from your email again.",
}
