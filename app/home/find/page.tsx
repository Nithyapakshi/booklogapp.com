import type { Metadata } from "next"
import { Suspense } from "react"
import { GuestFind } from "@/components/guest-find"

// Find a book first, sign up only to keep it. Search results and resume links are not for search engines.
export const metadata: Metadata = {
  title: "Find a book - BookLog",
  robots: { index: false, follow: false },
}

export default function FindPage() {
  return <Suspense fallback={null}><GuestFind /></Suspense>
}
