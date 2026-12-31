"use server"

// Public contact form for questions before signing up (AgentFirst fixes, 31 Dec 2026).
// No account needed. Spam control is a hidden honeypot field plus soft rate limits: never a CAPTCHA,
// so an AI agent or a person can both use it. Nothing here writes to the database; the email is the record.

export type ContactResult = { ok: true } | { ok: false; error: string }

const MAX_MESSAGE = 4000
const MAX_NAME = 120
const MIN_GAP_MS = 10 * 60 * 1000      // one message per email address per 10 minutes
const MAX_PER_HOUR = 20                // soft cap per server instance

// Per-instance only: serverless instances restart, so this is a speed bump, not a guarantee.
const recent = new Map<string, number>()
let sentThisHour: number[] = []

// Checked before sending, recorded only after the email is accepted, so a failed send
// never locks the visitor out of trying again.
function isDuplicate(key: string, now: number): boolean {
  sentThisHour = sentThisHour.filter(t => now - t < 60 * 60 * 1000)
  if (sentThisHour.length >= MAX_PER_HOUR) return true
  const last = recent.get(key)
  return !!last && now - last < MIN_GAP_MS
}

function recordSend(key: string, now: number): void {
  recent.set(key, now)
  sentThisHour.push(now)
}

export async function submitContactMessage(input: {
  name: string
  email: string
  message: string
  website?: string   // honeypot: a person never fills this, a bot usually does
}): Promise<ContactResult> {
  const name = (input.name || "").trim().slice(0, MAX_NAME)
  const email = (input.email || "").trim()
  const message = (input.message || "").trim()

  // Honeypot hit: accept quietly, send nothing.
  if ((input.website || "").trim()) return { ok: true }

  if (!message) return { ok: false, error: "Please write a message." }
  if (message.length > MAX_MESSAGE) return { ok: false, error: "Message is too long (4000 characters max)." }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email address doesn't look right." }

  const key = email.toLowerCase()
  const now = Date.now()
  if (isDuplicate(key, now)) {
    return { ok: false, error: "That's a message from this address already. Please try again a little later." }
  }

  const resendKey = process.env.RESEND_API_KEY
  const to = process.env.FEEDBACK_TO_EMAIL || "pakshiraj.ananthan@gmail.com"
  if (!resendKey || !to) {
    console.error("contact form: email not configured")
    return { ok: false, error: "The message could not be sent. Please try again later." }
  }

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "BookLog Contact <onboarding@resend.dev>",
        to: [to],
        reply_to: email,
        subject: `BookLog contact form${name ? ` from ${name}` : ""}`,
        html: `<p>${name ? `<b>${esc(name)}</b> ` : ""}(${esc(email)})</p><p style="white-space:pre-wrap">${esc(message)}</p>`,
        text: `${name ? `${name} ` : ""}(${email})\n\n${message}`,
      }),
    })
    if (!res.ok) {
      console.error("contact email failed", res.status)
      return { ok: false, error: "The message could not be sent. Please try again later." }
    }
  } catch (e) {
    console.error("contact email error", e)
    return { ok: false, error: "The message could not be sent. Please try again later." }
  }

  recordSend(key, now)
  return { ok: true }
}
