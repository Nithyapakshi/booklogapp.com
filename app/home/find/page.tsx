import type { Metadata } from "next"
import { Suspense } from "react"
import { GuestFind } from "@/components/guest-find"

// Ask AI answers a signed-out description here, and its server action needs longer than the 10s default: a live
// request timed out at exactly 10s on 29 Dec, which the reader saw as "Ask AI is not answering right now".
// The signed-in Ask AI route raises the same limit for the same reason (app/books/layout.tsx).
export const maxDuration = 60

// Find a book first, sign up only to keep it. Search results and resume links are not for search engines.
export const metadata: Metadata = {
  title: "Find a book - BookLog",
  robots: { index: false, follow: false },
}

export default function FindPage() {
  return <Suspense fallback={null}><GuestFind /></Suspense>
}
