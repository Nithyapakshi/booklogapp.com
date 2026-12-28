"use client"
import { useEffect, useState } from "react"
import { guestNonceFromReturn, readGuestSave, type GuestBook } from "@/lib/guest-save"

// The book a find-a-book-first reader asked to save, kept in view on signup, the email step and log in.
// Read from this browser only; with no stored request it shows nothing and signup works as before.
export function GuestBookContext({ nextPath, waiting = false }: { nextPath: string; waiting?: boolean }) {
  const [book, setBook] = useState<GuestBook | null>(null)
  useEffect(() => { setBook(readGuestSave(guestNonceFromReturn(nextPath))?.book || null) }, [nextPath])
  if (!book) return null
  return <div data-testid="guest-book" className="flex items-center gap-3 mb-5 p-3 rounded-lg" style={{ background: "var(--bl-f3ede3)", border: "1px solid var(--bl-e0d5c4)" }}>
    {book.cover ? <img src={book.cover} alt="" className="w-10 h-14 object-cover rounded-sm shrink-0" /> : <span aria-hidden="true" className="w-10 h-14 rounded-sm shrink-0" style={{ background: "var(--bl-f5ede0)", border: "1px solid var(--bl-e0d5c4)" }} />}
    <div className="min-w-0">
      <p className="font-serif text-lg" style={{ color: "var(--bl-1a1208)" }}>{book.title}</p>
      <p className="text-xs" style={{ color: "var(--bl-8a7560)" }}>{book.author}</p>
      <p className="text-xs" style={{ color: "var(--bl-7a5530)", fontWeight: 600, marginTop: 2 }}>{waiting ? "Waiting to be saved" : "Ready to save to Want to Read"}</p>
    </div>
  </div>
}
