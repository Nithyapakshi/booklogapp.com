// A throttled signup response does not say whether a confirmation email was sent.
export const SIGNUP_RATE_LIMIT_TEXT = "We couldn't confirm that an email was sent. Check your inbox and spam for a BookLog confirmation link. If you don't find one, wait a minute and try signing up again."

export function signupErrorText(error) {
  const e = error || {}
  const msg = typeof e.message === "string" ? e.message : ""
  if (e.status === 429 || e.code === "over_email_send_rate_limit" || /rate limit/i.test(msg)) return SIGNUP_RATE_LIMIT_TEXT
  return msg || "An unexpected error occurred"
}
