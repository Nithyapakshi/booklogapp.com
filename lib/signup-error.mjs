// Wording for signup and resend errors. Rule: never say an email was sent unless the
// server accepted it. A throttled (429) response means no email was sent for that request.

export const SIGNUP_RATE_LIMIT_TEXT = "No email was sent just now. Please wait a minute, then try again. If you signed up earlier, check your inbox and spam for a BookLog email."

export const ALREADY_REGISTERED_TEXT = "This email may already have a BookLog account. Log in, or reset your password if you have forgotten it."

// Supabase's own per-address wait after an email (60 seconds by default).
export const DEFAULT_COOLDOWN_SECONDS = 60

export function isRateLimited(error) {
  const e = error || {}
  const msg = typeof e.message === "string" ? e.message : ""
  return e.status === 429 || e.code === "over_email_send_rate_limit" || /rate limit|only request this after/i.test(msg)
}

// How long to wait before the next email can be asked for. The per-address limit says
// "you can only request this after N seconds"; anything else throttled waits the default.
export function cooldownSeconds(error) {
  const msg = typeof error?.message === "string" ? error.message : ""
  const m = /after (\d+) seconds?/i.exec(msg)
  const n = m ? Number(m[1]) : DEFAULT_COOLDOWN_SECONDS
  return Number.isFinite(n) && n > 0 && n <= 3600 ? n : DEFAULT_COOLDOWN_SECONDS
}

// Shown while the wait is running. Counts down with the timer.
export function waitText(seconds, kind) {
  const s = Math.max(0, Math.ceil(seconds))
  if (kind === "resend") {
    return s > 0
      ? `No new email was sent. You can resend in ${s} second${s === 1 ? "" : "s"}. The code in your earlier email still works unless it has expired.`
      : "You can resend the email now."
  }
  return s > 0
    ? `No email was sent just now. You can try again in ${s} second${s === 1 ? "" : "s"}. If you signed up earlier, check your inbox and spam for a BookLog email.`
    : "You can try again now."
}

export function signupErrorText(error) {
  if (isRateLimited(error)) return SIGNUP_RATE_LIMIT_TEXT
  const msg = typeof error?.message === "string" ? error.message : ""
  return msg || "An unexpected error occurred"
}

// Supabase hides whether an address is taken: for an existing confirmed account it
// returns a user with no identities and sends nothing.
export function looksAlreadyRegistered(user) {
  return !!user && Array.isArray(user.identities) && user.identities.length === 0
}

export function codeErrorText(error) {
  const code = error?.code
  const msg = typeof error?.message === "string" ? error.message : ""
  if (isRateLimited(error)) return "Too many tries. Please wait a minute and try the code again."
  if (code === "otp_expired" || /expired/i.test(msg)) return "That code has expired or is not valid. Resend the email to get a new one."
  return "That code did not work. Check it and try again, or resend the email."
}
