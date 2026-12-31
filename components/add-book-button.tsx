"use client"

// "Add to my BookLog" on a public book page. Uses the find-a-book-first save (lib/guest-save.ts): the tap is kept
// in this browser, and /home/find finishes it after sign-up or log in. A signed-in reader gets one Save tap there.
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import { guestReturnPath, newNonce, writeGuestSave, type GuestBook } from "@/lib/guest-save"
import { track } from "@/lib/usage"

export function AddBookButton({ book, className }: { book: GuestBook; className?: string }) {
  const router = useRouter()
  const { user, isLoading } = useAuth()
  const [busy, setBusy] = useState(false)
  function add() {
    if (busy) return
    setBusy(true)
    const nonce = newNonce(), back = guestReturnPath(nonce)
    writeGuestSave({ nonce, book, createdAt: Date.now(), from: "book_page" })
    if (user) track("book_page.add")
    router.push(user ? back : `/signup?next=${encodeURIComponent(back)}`)
    // Back from the next page: the button works again.
    setTimeout(() => setBusy(false), 3000)
  }
  return <button type="button" className={className} onClick={add} disabled={busy || isLoading}>{busy ? "Opening..." : "Add to my BookLog"}</button>
}
