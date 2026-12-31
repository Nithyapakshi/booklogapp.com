// Find-a-book-first ("guest") save request: a signed-out reader finds a book, taps Save, then signs in.
// The tap is recorded in this browser only. After sign-in, /home/find?resume=<nonce> finishes that one save,
// and only when the request safely matches the account that just signed in (see matchGuestSave).
// A link on its own never saves anything: without the stored request it only shows a Save button or search.
// Pure logic plus small storage helpers; nothing here may throw into a page.

export const GUEST_SAVE_KEY = "booklog.guest.save"
export const GUEST_SAVE_TTL_MS = 60 * 60 * 1000
// Allowance for the browser and Supabase clocks disagreeing when comparing the tap with the sign-in.
export const GUEST_CLOCK_SKEW_MS = 2 * 60 * 1000
export const GUEST_FIND_PATH = "/home/find"
const NONCE = /^[A-Za-z0-9_-]{20,40}$/
const RETURN = /^\/home\/find\?resume=([A-Za-z0-9_-]{20,40})$/

export interface GuestBook { id: string; title: string; author: string; cover: string; description?: string; publishedYear?: number; genre?: string }
// from: set when the tap was on a public book page (/book/...). Only used to record where the book was added from.
export interface GuestSave { nonce: string; book: GuestBook; createdAt: number; from?: "book_page"; email?: string; claimedAt?: number }

export function guestReturnPath(nonce: string): string { return `${GUEST_FIND_PATH}?resume=${nonce}` }
// The only guest address that may survive sign-in (lib/auth-return.ts).
export function guestNonceFromReturn(value: string | null | undefined): string | null {
  const m = RETURN.exec(value || "")
  return m && m[0] === value ? m[1] : null
}
export function isGuestReturn(value: string | null | undefined): boolean { return guestNonceFromReturn(value) !== null }

export function newNonce(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

const text = (v: unknown, max: number) => typeof v === "string" && v.trim() && v.length <= max ? v : null
// Only a well-formed, unexpired request is ever used. Anything else counts as no request.
export function parseGuestSave(raw: unknown, now = Date.now()): GuestSave | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, any>
  if (typeof r.nonce !== "string" || !NONCE.test(r.nonce)) return null
  if (!Number.isSafeInteger(r.createdAt) || r.createdAt > now + GUEST_CLOCK_SKEW_MS || now - r.createdAt >= GUEST_SAVE_TTL_MS) return null
  const b = r.book || {}
  const id = text(b.id, 200), title = text(b.title, 500), author = text(b.author, 500)
  if (!id || !title || !author) return null
  const cover = typeof b.cover === "string" && b.cover.length <= 2048 && (/^https:\/\//.test(b.cover) || b.cover === "") ? b.cover : ""
  const book: GuestBook = { id, title, author, cover }
  if (typeof b.description === "string") book.description = b.description.slice(0, 5000)
  if (Number.isSafeInteger(b.publishedYear)) book.publishedYear = b.publishedYear
  if (typeof b.genre === "string") book.genre = b.genre.slice(0, 80)
  const out: GuestSave = { nonce: r.nonce, book, createdAt: r.createdAt }
  if (typeof r.email === "string" && r.email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(r.email)) out.email = r.email.trim().toLowerCase()
  if (Number.isSafeInteger(r.claimedAt)) out.claimedAt = r.claimedAt
  if (r.from === "book_page") out.from = r.from
  return out
}

// Saves only when every check passes: the same request as the return link, unexpired, the account signed in
// after the Save tap (so an account that was already open is not taken for the reader), and, where the reader
// typed an email in this flow, the same email.
export function matchGuestSave(save: GuestSave | null, nonce: string | null, user: { email?: string | null; last_sign_in_at?: string | null } | null, now = Date.now()): boolean {
  if (!save || !nonce || save.nonce !== nonce || !user) return false
  if (now - save.createdAt >= GUEST_SAVE_TTL_MS) return false
  const signedIn = Date.parse(user.last_sign_in_at || "")
  if (!Number.isFinite(signedIn) || signedIn < save.createdAt - GUEST_CLOCK_SKEW_MS) return false
  if (save.email && (user.email || "").trim().toLowerCase() !== save.email) return false
  return true
}

export function readGuestSave(nonce?: string | null): GuestSave | null {
  try {
    const save = parseGuestSave(JSON.parse(window.localStorage.getItem(GUEST_SAVE_KEY) || "null"))
    return save && (!nonce || save.nonce === nonce) ? save : null
  } catch { return null }
}
export function writeGuestSave(save: GuestSave | null): void {
  try {
    if (save) window.localStorage.setItem(GUEST_SAVE_KEY, JSON.stringify(save))
    else window.localStorage.removeItem(GUEST_SAVE_KEY)
  } catch {}
}
// The email typed on signup or log in, so the request only finishes on that account.
export function rememberGuestEmail(nonce: string | null, email: string): void {
  const save = readGuestSave(nonce)
  if (save && /^[^\s@]+@[^\s@]+$/.test(email.trim())) writeGuestSave({ ...save, email: email.trim().toLowerCase() })
}
