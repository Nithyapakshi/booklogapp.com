// Signup error text. A second signup with the same email within a minute is rate limited by the email service
// (HTTP 429, over_email_send_rate_limit). That person already has a confirmation email on the way,
// so say that instead of showing the raw error. Every other error keeps its own message.
export const SIGNUP_RATE_LIMIT_TEXT = "We have just sent your confirmation email. Check your inbox and your spam or promotions folder. If it is not there, try again in a minute."

export function signupErrorText(error) {
  const e = error || {}
  const msg = typeof e.message === "string" ? e.message : ""
  if (e.status === 429 || e.code === "over_email_send_rate_limit" || /rate limit/i.test(msg)) return SIGNUP_RATE_LIMIT_TEXT
  return msg || "An unexpected error occurred"
}
