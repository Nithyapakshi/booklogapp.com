import { parseCodedSave, tokenFromShareCode } from "@/lib/public-share-path"
// Only the app's one-book Save routes (shared book, shared collection, find-a-book-first) may survive authentication. Never accept
// arbitrary redirect URLs, protocol-relative paths, or an external origin.
export function safeAuthReturn(value: string | null | undefined): string {
  return value && (parseCodedSave(value) || (!/[\r\n]/.test(value) && /^\/s\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\?save=1$/i.test(value)) || isCollectionSave(value) || isGuestFind(value)) ? value : "/books"
}
// A shared collection's Add step (/s/books/<code>?save=1) may also survive authentication.
function isCollectionSave(value: string): boolean {
  const m = /^\/s\/books\/([A-Za-z0-9_-]{22})\?save=1$/.exec(value)
  return !!m && m[0] === value && tokenFromShareCode(m[1]) !== null
}
export function authReturnFromLocation(): string {
  if (typeof window === "undefined") return "/books"
  return safeAuthReturn(new URL(window.location.href).searchParams.get("next"))
}
export function callbackUrl(returnPath?: string): string {
  const next = returnPath === undefined ? authReturnFromLocation() : safeAuthReturn(returnPath)
  return `${window.location.origin}/auth/callback${next === "/books" ? "" : `?next=${encodeURIComponent(next)}`}`
}
// Find-a-book-first return (/home/find?resume=<nonce>). Same pattern as lib/guest-save.ts guestNonceFromReturn.
function isGuestFind(value: string): boolean {
  const m = /^\/home\/find\?resume=[A-Za-z0-9_-]{20,40}$/.exec(value)
  return !!m && m[0] === value
}
