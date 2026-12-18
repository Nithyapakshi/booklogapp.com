// A throttle does not establish delivery or when a shared quota will reset.
export const SIGNUP_RATE_LIMIT_TEXT = "Too many requests right now. Wait before trying again. If you already signed up, check your inbox and spam for a BookLog email."

// Some provider configurations return an explicit recognized error instead of an
// obfuscated success. Keep the next step the same in either case.
export function isExistingSignupError(error) {
  return error?.code === "user_already_exists" || error?.code === "email_exists"
}

// Supabase's own per-address wait after an email (60 seconds by default).
export const DEFAULT_COOLDOWN_SECONDS = 60

export function isRateLimited(error) {
  const e = error || {}
  const msg = typeof e.message === "string" ? e.message : ""
  return e.status === 429 || e.code === "over_email_send_rate_limit" || /rate limit|only request this after/i.test(msg)
}

// Only the explicit per-address response gives a usable retry duration.
export function cooldownSeconds(error) {
  if (!isRateLimited(error)) return null
  const msg = typeof error?.message === "string" ? error.message : ""
  const m = /you can only request this after (\d+) seconds?\b/i.exec(msg)
  const n = m ? Number(m[1]) : NaN
  return Number.isSafeInteger(n) && n > 0 && n <= 3600 ? n : null
}

// Shown, and counting down live, while the wait is running. Says nothing about whether
// an email was sent. kind is kept for callers; both waits read the same.
export function waitText(seconds, kind, local = false) {
  const s = Math.max(0, Math.ceil(seconds))
  if (s === 0) return kind === "resend" ? "You can resend the email now." : "You can try again now."
  const time = `${s} second${s === 1 ? "" : "s"}`
  if (local) return kind === "resend" ? `BookLog lets you request another email in ${time}.` : `BookLog lets you try this address again in ${time}.`
  return `${kind === "resend" ? "You can resend in" : "Try again in"} ${time}.`
}

export const FIRST_NAME_REQUIRED_TEXT = "Please enter your first name."

export function signupErrorText(error) {
  if (isRateLimited(error)) return SIGNUP_RATE_LIMIT_TEXT
  const msg = typeof error?.message === "string" ? error.message : ""
  return msg || "An unexpected error occurred"
}

export function codeErrorText(error) {
  const code = error?.code
  const msg = typeof error?.message === "string" ? error.message : ""
  if (isRateLimited(error)) return "Too many tries. Wait before trying the code again."
  if (code === "otp_expired" || /expired/i.test(msg)) return "That code has expired or is not valid. Resend the email to get a new one."
  return "That code did not work. Check it and try again, or resend the email."
}

// Matches Email OTP length in both BookLog Supabase projects.
export function parseSignupOtp(value) {
  const token = typeof value === "string" ? value.replace(/\s+/g, "") : ""
  return /^\d{8}$/.test(token) ? token : null
}
