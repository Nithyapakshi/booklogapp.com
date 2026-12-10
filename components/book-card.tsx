"use client"

import { readingDatesLabel, cardFinishedAt } from "@/lib/reading-dates"
import type React from "react"

import { useState, useRef, useEffect } from "react"
import { Trash2, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Book } from "@/types"
import { useBooks, type BookStatus } from "@/lib/book-context"
import { BookDetailsDialog } from "@/components/book-details-dialog"
import { useAmazonUrl } from "@/hooks/use-amazon-url"
import { track } from "@/lib/usage"
import { ProgressLine } from "@/components/reading-progress"
import { ConfirmRemoveBook } from "@/components/confirm-remove-book"
import { RecommendNudge, shouldNudge, markNudged } from "@/components/recommend-nudge"

interface BookCardProps {
  book: Book
  removeBook: (id: string, status: BookStatus, rowId?: string) => void
}

// Card menu height, generous: 6 items with "Move to Recommendations" wrapping, plus padding.
const CARD_MENU_HEIGHT = 250
// Flip a menu above its button only when it does not fit below but does fit above.
// Also used by the list-view menu (app/books/page.tsx) with its own, taller height.
export function menuOpensUp(rect: { top: number; bottom: number }, viewportHeight: number, menuHeight: number = CARD_MENU_HEIGHT): boolean {
  const fitsBelow = rect.bottom + 4 + menuHeight + 8 <= viewportHeight
  const fitsAbove = rect.top - 4 - menuHeight - 8 >= 0
  return !fitsBelow && fitsAbove
}

export default function BookCard({ book, removeBook }: BookCardProps) {
  const [isHovering, setIsHovering] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [writeError, setWriteError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [rating, setRating] = useState<number>(book.selfRating || 0)
  const [nudge, setNudge] = useState(false)
  useEffect(() => { setRating(book.selfRating || 0) }, [book.selfRating])

  const { moveBook: moveStoredBook, updateRating, books: shelves } = useBooks()
  // A finished book that is also recommended lives on both shelves; mark it so it reads as one book in two places.
  const alsoRecommended = isAlsoRecommended(book, shelves)
  const amazonUrl = useAmazonUrl(book.title, book.author)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const handleStarClick = async (star: number) => {
    setWriteError(null)
    try { await updateRating(book.id, star); setRating(star) }
    catch { setWriteError("Rating was not saved. Please try again."); return }
    // After a saved 4 or 5 star rating on a finished book: one small offer, once per book.
    try { if (shouldNudge(book, star)) { markNudged(book.id); setNudge(true) } } catch { /* never affects rating */ }
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false)
      }
    }

    if (dropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside)
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
    }
  }, [dropdownOpen])

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation()
    setConfirmRemove(true)
  }
  const confirmedRemove = async () => {
    setConfirmRemove(false)
    setWriteError(null)
    try { await removeBook(book.id, book.status as BookStatus, book.rowId) }
    catch { setWriteError("Book was not removed. Please try again.") }
  }

  const moveBook = async (status: BookStatus) => {
    // Skip if the book is already in this status
    if (book.status === status) return

    // Add the book to the new status (this will move it from the old status)
    setWriteError(null)
    try { await moveStoredBook(book, status) }
    catch { setWriteError("Book was not moved. Please try again.") }

    // Close dropdown after action
    setDropdownOpen(false)
  }

  const toggleDropdown = (e: React.MouseEvent) => {
    e.stopPropagation()
    setDropdownOpen(!dropdownOpen)
  }

  const handleBookClick = (e: React.MouseEvent) => {
    // Don't open dialog when clicking dropdown items
    if ((e.target as HTMLElement).closest(".book-dropdown-menu")) {
      return
    }
    setDialogOpen(true)
  }

  return (
    <>
      {writeError && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{writeError}</p>}
      <div
        data-book-id={book.id}
        className="bg-card rounded-lg shadow-md overflow-hidden relative cursor-pointer"
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
        onClick={handleBookClick}
      >
        <div className="relative h-36 w-full">
          {book.cover ? (
            <img
              src={book.cover || "/placeholder.svg"}
              alt={book.title}
              className="h-full w-full object-cover"
              onError={(e) => {
                // If image fails, show a colored div with text
                const target = e.currentTarget
                target.onerror = null
                target.style.backgroundColor = "var(--bl-e5e7eb)"
                target.style.display = "flex"
                target.style.alignItems = "center"
                target.style.justifyContent = "center"
                target.style.color = "var(--bl-6b7280)"
                target.style.fontSize = "12px"
                target.src = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
              }}
            />
          ) : (
            <div className="h-full w-full bg-muted flex items-center justify-center text-muted-foreground text-xs">
              No Cover
            </div>
          )}
          {isHovering && (
            <div className="absolute top-2 right-2">
              <Button variant="destructive" size="sm" onClick={handleRemove} className="h-7 w-7 p-0">
                <Trash2 size={14} />
                <span className="sr-only">Delete</span>
              </Button>
            </div>
          )}
        </div>
        <div className="p-3">
          <h3 className="font-bold text-sm truncate">{book.title}</h3>
          <p className="text-xs text-muted-foreground truncate">{book.author}</p>
          {readingDatesLabel(book.startedAt, cardFinishedAt(book), book.startedPrecision, book.finishedPrecision) && <p className="text-xs text-muted-foreground truncate">{readingDatesLabel(book.startedAt, cardFinishedAt(book), book.startedPrecision, book.finishedPrecision)}</p>}
              {book.genre && (
                <span style={{
                  display: "inline-block",
                  fontSize: "10px",
                  fontWeight: 500,
                  color: "var(--bl-8a5a1e)",
                  background: "var(--bl-f5ede0)",
                  border: "0.5px solid var(--bl-d4a96a)",
                  borderRadius: "10px",
                  padding: "2px 7px",
                  marginTop: "3px",
                  fontFamily: "'DM Sans', sans-serif",
                }}>
                  {book.genre}
                </span>
              )}
          <ProgressLine book={book} />
          {alsoRecommended && <RecommendedMark />}
          {(book.status === "queued" || book.status === "recommended") && (
            <a
              href={amazonUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => { e.stopPropagation(); track("amazon.clicked", { from: "card" }, book.id) }}
              style={{
                display: "block",
                fontSize: "11px",
                color: "var(--bl-c17f3e)",
                fontWeight: 500,
                textDecoration: "none",
                marginTop: "5px",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Find on Amazon →
            </a>
          )}
          <div className="mt-2 flex justify-between items-center">
            {(book.status === "completed" || book.status === "recommended") && (
              <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    className={`cursor-pointer text-base ${star <= rating ? "text-amber-400" : "text-muted-foreground/40"}`}
                    onClick={() => handleStarClick(star)}
                  >
                    ★
                  </span>
                ))}
              </div>
            )}

            <div className="relative book-dropdown-menu">
              <Button ref={buttonRef} variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={toggleDropdown}>
                <MoreHorizontal size={14} />
                <span className="sr-only">More options</span>
              </Button>
            </div>
          </div>
          {nudge && <div onClick={(e) => e.stopPropagation()}><RecommendNudge book={book} /></div>}
        </div>
      </div>

      {/* Dropdown menu rendered at the end of the component to avoid clipping */}
      {dropdownOpen && buttonRef.current && (
        <div
          ref={dropdownRef}
          className="fixed bg-card rounded-md shadow-lg border border-border py-1 z-[9999] w-40 book-dropdown-menu"
          style={{
            // Opens below the button; flips above only when the full menu (up to ~250px, one item can wrap)
            // does not fit below but does fit above. Above, its bottom edge sits 4px over the button, so
            // it is right next to the button whatever its exact height.
            ...(menuOpensUp(buttonRef.current.getBoundingClientRect(), window.innerHeight)
              ? { bottom: `${window.innerHeight - buttonRef.current.getBoundingClientRect().top + 4}px` }
              : { top: `${buttonRef.current.getBoundingClientRect().bottom + 4}px` }),
            // Keep the 160px menu fully on screen: never past the left or right edge (8px margin).
            left: `${Math.max(8, Math.min(buttonRef.current.getBoundingClientRect().right - 160, window.innerWidth - 168))}px`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={e=>{e.stopPropagation(); setDropdownOpen(false); setEditOpen(true); setDialogOpen(true)}}>Edit details</div>
          {book.status !== "reading" && (
            <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("reading")}>
              Move to Reading
            </div>
          )}
          {book.status !== "queued" && (
            <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("queued")}>
              Move to Want to Read
            </div>
          )}
          {book.status !== "completed" && (
            <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("completed")}>
              Move to Completed
            </div>
          )}
          {book.status !== "recommended" && !alsoRecommended && (
            <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("recommended")}>
              &#9733; Recommend
            </div>
          )}
          {book.status !== "onHold" && (
            <div className="px-4 py-2 text-sm hover:bg-accent cursor-pointer" onClick={() => moveBook("onHold")}>
              Move to On Hold
            </div>
          )}
          <div
            className="px-4 py-2 text-sm hover:bg-accent cursor-pointer"
            style={{ color: "var(--bl-c17f3e)" }}
            onClick={(e) => { e.stopPropagation(); track("amazon.clicked", { from: "card_menu" }, book.id); window.open(amazonUrl, "_blank", "noopener,noreferrer"); setDropdownOpen(false) }}
          >
            Find on Amazon
          </div>
        </div>
      )}

      {/* Book details dialog */}
      <BookDetailsDialog book={book} open={dialogOpen} onClose={() => {setDialogOpen(false); setEditOpen(false)}} mode="view" initialEdit={editOpen} />
      <ConfirmRemoveBook open={confirmRemove} title={book.title} status={book.status} from="grid_card" onCancel={() => setConfirmRemove(false)} onConfirm={() => void confirmedRemove()} />
    </>
  )
}

// True for a Completed copy whose book is also on My Recommendations.
export function isAlsoRecommended(book: { id: string; status?: string }, shelves: { recommended?: { id: string }[] }): boolean {
  return book.status === "completed" && !!shelves.recommended?.some(b => b.id === book.id)
}

export function RecommendedMark() {
  return <span style={{ display: "block", fontSize: "11px", color: "var(--bl-8a5a1e)", marginTop: "5px", fontFamily: "'DM Sans', sans-serif" }}>&#9733; Recommended</span>
}
