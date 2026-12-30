// Public book pages (/book/<slug>): shapes and wording. Pure, so it can be tested without a database.
// Totals only: nothing here can name a reader or carry a note, a review or one person's rating.
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"

export type BookPage = {
  slug: string; title: string; author: string; genre: string; summary: string
  cover_id: number; catalog_id: string
  readers: number; reading: number; finished: number; want: number
  rating: number | null; also: string[]; content_updated: string
}
export type BookLink = Pick<BookPage, "slug" | "title" | "author" | "cover_id">

export const BOOK_PAGE_COLUMNS = "slug,title,author,genre,summary,cover_id,catalog_id,readers,reading,finished,want,rating,also,content_updated"
export const BOOK_LINK_COLUMNS = "slug,title,author,cover_id"
export const RELATED_MAX = 6

export const isBookPageSlug = (v: string) => /^[a-z0-9][a-z0-9-]{0,49}$/.test(v)
export const bookPagePath = (slug: string) => `/book/${slug}`
export const bookPageUrl = (slug: string) => `${PUBLIC_ORIGIN}${bookPagePath(slug)}`
export const openLibraryCover = (id: number, size: "M" | "L" = "L") => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`

export function readerLine(p: Pick<BookPage, "readers">): string {
  if (p.readers < 1) return ""
  return `On the shelves of ${p.readers} BookLog ${p.readers === 1 ? "reader" : "readers"}`
}
// Shelf totals worth showing: the ones that are not zero, in reading order.
export function shelfCounts(p: Pick<BookPage, "reading" | "finished" | "want">): { label: string; count: number }[] {
  return [
    { label: "Reading", count: p.reading },
    { label: "Completed", count: p.finished },
    { label: "Want to Read", count: p.want },
  ].filter(x => x.count > 0)
}

// Same author first, then the next titles in the same genre after this one (wrapping round), so links spread over
// every page instead of always pointing at the same few.
export function relatedBooks(page: BookPage, sameAuthor: BookLink[], sameGenre: BookLink[], max = RELATED_MAX): BookLink[] {
  const seen = new Set([page.slug]), out: BookLink[] = []
  const sorted = [...sameGenre].sort((a, b) => (a.slug < b.slug ? -1 : 1))
  const ring = [...sorted.filter(b => b.slug > page.slug), ...sorted.filter(b => b.slug <= page.slug)]
  for (const b of [...sameAuthor, ...ring]) {
    if (out.length >= max) break
    if (!seen.has(b.slug)) { seen.add(b.slug); out.push(b) }
  }
  return out
}

export function bookPageMeta(p: BookPage) {
  return { title: `${p.title} by ${p.author} | BookLog`, description: `${p.summary} Add it to your own shelf on BookLog, free.` }
}

// schema.org Book. No aggregateRating: BookLog averages come from a handful of readers.
export function bookJsonLd(p: BookPage) {
  return {
    "@context": "https://schema.org",
    "@type": "Book",
    "@id": `${bookPageUrl(p.slug)}#book`,
    name: p.title,
    author: p.author.split(", ").map(name => ({ "@type": "Person", name })),
    genre: p.genre,
    description: p.summary,
    image: openLibraryCover(p.cover_id),
    url: bookPageUrl(p.slug),
  }
}
