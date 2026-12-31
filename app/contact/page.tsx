import type { Metadata } from "next"
import Link from "next/link"
import ContactForm from "@/components/contact-form"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

// Public contact page: questions before signing up, no account needed (AgentFirst fixes, 31 Dec 2026).
export const metadata: Metadata = {
  title: "BookLog | Contact Us",
  description: "Questions about BookLog before you sign up? Send a message and I will reply by email. BookLog is a free reading log for individual readers.",
  alternates: { canonical: `${PUBLIC_ORIGIN}/contact` },
  openGraph: { title: "BookLog | Contact Us", description: "Questions about BookLog before you sign up? Send a message and I will reply by email.", url: `${PUBLIC_ORIGIN}/contact`, siteName: "BookLog", type: "website" },
}

const wrap = { maxWidth: "560px", margin: "0 auto", padding: "40px 20px 64px" } as const

export default function Page() {
  return (
    <main style={{ background: "var(--bl-faf6ef, #faf6ef)", minHeight: "100vh" }}>
      <div style={wrap}>
        <p style={{ fontSize: "12px", letterSpacing: ".08em", textTransform: "uppercase", color: "var(--bl-8a7560)", margin: "0 0 10px" }}>Contact</p>
        <h1 style={{ fontFamily: "Georgia, serif", fontSize: "28px", lineHeight: 1.25, color: "var(--bl-1a1208)", fontWeight: "normal", margin: "0 0 12px" }}>Ask about BookLog before you sign up.</h1>
        <p style={{ fontSize: "15px", lineHeight: 1.6, color: "var(--bl-6b5c42)", margin: "0 0 24px" }}>
          BookLog is a free reading log for individual readers: shelves, ratings, private notes, reading stats and book picks, in your browser. If you have a question about it, send it here and I will reply by email. No account needed.
        </p>
        <ContactForm />
        <p style={{ fontSize: "12px", color: "var(--bl-8a7560)", marginTop: "22px" }}>
          Already using BookLog? <Link href="/feedback" style={{ color: "var(--bl-c17f3e)" }}>Send feedback from inside your account</Link>.{" "}
          <Link href="/home" style={{ color: "var(--bl-c17f3e)" }}>Back to BookLog</Link>.
        </p>
      </div>
    </main>
  )
}
