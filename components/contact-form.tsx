"use client"
import { useState } from "react"
import { submitContactMessage } from "@/app/actions/contact"
import { track } from "@/lib/usage"

// Public contact form. No account needed, no CAPTCHA: a hidden honeypot field plus server-side limits.
const label = { display: "block", fontSize: "13px", fontWeight: 500, color: "var(--bl-1a1208)", marginBottom: "6px" } as const
const field = { width: "100%", padding: "10px 12px", fontSize: "14px", color: "var(--bl-1a1208)", background: "var(--bl-fff)", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "7px", fontFamily: "DM Sans, sans-serif" } as const
const hint = { fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "6px" } as const

export default function ContactForm() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [website, setWebsite] = useState("")   // honeypot
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    if (!message.trim()) { setError("Please write a message."); return }
    setSending(true)
    try {
      const res = await submitContactMessage({ name, email, message, website })
      if (res.ok) {
        setSent(true)
        setMessage("")
        track("contact.sent", {})
      } else {
        setError(res.error)
      }
    } catch {
      setError("Could not send your message. Please try again.")
    }
    setSending(false)
  }

  if (sent) {
    return (
      <div role="status" style={{ padding: "18px", background: "var(--bl-fff)", border: "0.5px solid var(--bl-d4c5a9)", borderRadius: "9px" }}>
        <p style={{ fontSize: "15px", color: "var(--bl-1a1208)", margin: 0 }}>Thank you, your message is on its way.</p>
        <p style={{ ...hint, marginTop: "8px" }}>I read every message myself and reply to the email address you gave.</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div style={{ marginBottom: "14px" }}>
        <label htmlFor="contact-name" style={label}>Your name</label>
        <input id="contact-name" name="name" type="text" autoComplete="name" value={name} onChange={e => setName(e.target.value)} maxLength={120} style={field} />
      </div>
      <div style={{ marginBottom: "14px" }}>
        <label htmlFor="contact-email" style={label}>Email address</label>
        <input id="contact-email" name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} style={field} />
        <p style={hint}>So I can reply to you.</p>
      </div>
      <div style={{ marginBottom: "14px" }}>
        <label htmlFor="contact-message" style={label}>Your question or message</label>
        <textarea id="contact-message" name="message" required rows={6} maxLength={4000} value={message} onChange={e => setMessage(e.target.value)} placeholder="What would you like to know about BookLog?" style={{ ...field, resize: "vertical" }} />
      </div>
      {/* Honeypot: hidden from people, tempting to bots. A filled value means spam. */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", top: "auto", width: "1px", height: "1px", overflow: "hidden" }}>
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
      </div>
      {error && <div role="alert" style={{ fontSize: "13px", color: "var(--bl-a3182a, #a3182a)", marginBottom: "12px" }}>{error}</div>}
      <button type="submit" disabled={sending} style={{ width: "100%", padding: "11px", background: "var(--bl-c17f3e)", color: "var(--bl-fff)", border: "none", borderRadius: "7px", fontSize: "14px", fontWeight: 600, cursor: sending ? "not-allowed" : "pointer", fontFamily: "DM Sans, sans-serif" }}>
        {sending ? "Sending..." : "Send message"}
      </button>
    </form>
  )
}
