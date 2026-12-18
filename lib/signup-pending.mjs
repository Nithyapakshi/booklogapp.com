// Pending email is a tab-local hint, not authority to choose an auth return.
// The active return is already normalized by safeAuthReturn before looking it up.
export const PENDING_SIGNUP_KEY = "booklog.signup.pending"
export const PENDING_SIGNUP_TTL_MS = 60 * 60 * 1000

export function makePendingSignup(email, safeReturn, now = Date.now()) {
  return { email, next: safeReturn, expiresAt: now + PENDING_SIGNUP_TTL_MS }
}

export function matchingPendingSignup(value, activeSafeReturn, now = Date.now()) {
  if (!value || typeof value.email !== 'string' || value.email.length > 320 || !/^[^\s@]+@[^\s@]+$/.test(value.email)) return null
  if (value.next !== activeSafeReturn || !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now || value.expiresAt > now + PENDING_SIGNUP_TTL_MS) return null
  return { email: value.email, next: activeSafeReturn, expiresAt: value.expiresAt }
}
