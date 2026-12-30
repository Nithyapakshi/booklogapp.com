import { cache } from "react"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { BOOK_LINK_COLUMNS, BOOK_PAGE_COLUMNS, isBookPageSlug, relatedBooks, type BookLink, type BookPage } from "@/lib/book-pages"

// Reads the published list only (row level security), as an anonymous visitor. Never the books table.
// Pages are cached as finished copies, so a failed read throws instead of returning "not found": an error is
// retried on the next visit, a cached empty page would stick.
const READ_MS = 5000
const fail = () => new Error("Book page could not be read")

export const readBookPage = cache(async (slug: string): Promise<BookPage | null> => {
  if (!isBookPageSlug(slug)) return null
  const db = await createServerSupabaseClient()
  const { data, error } = await db.from("book_pages").select(BOOK_PAGE_COLUMNS).eq("slug", slug).eq("published", true).abortSignal(AbortSignal.timeout(READ_MS)).maybeSingle()
  if (error) throw fail()
  return data ? ({ ...data, rating: data.rating === null ? null : Number(data.rating) } as BookPage) : null
})

export async function readBookLinks(page: BookPage): Promise<{ also: BookLink[]; related: BookLink[] }> {
  const db = await createServerSupabaseClient()
  const list = () => db.from("book_pages").select(BOOK_LINK_COLUMNS).eq("published", true).abortSignal(AbortSignal.timeout(READ_MS))
  const [author, genre, also] = await Promise.all([
    list().eq("author", page.author).order("slug").limit(20),
    list().eq("genre", page.genre).order("slug").limit(500),
    page.also.length ? list().in("slug", page.also) : Promise.resolve({ data: [], error: null }),
  ])
  if (author.error || genre.error || also.error) throw fail()
  const bySlug = new Map((also.data as BookLink[]).map(b => [b.slug, b]))
  const alsoBooks = page.also.map(s => bySlug.get(s)).filter((b): b is BookLink => !!b)
  const shown = new Set(alsoBooks.map(b => b.slug))
  const rest = (l: unknown) => (l as BookLink[]).filter(b => !shown.has(b.slug))
  return { also: alsoBooks, related: relatedBooks(page, rest(author.data), rest(genre.data)) }
}

export async function readBookPageSitemap(): Promise<{ slug: string; content_updated: string }[]> {
  const db = await createServerSupabaseClient()
  const { data, error } = await db.from("book_pages").select("slug,content_updated").eq("published", true).order("slug").limit(1000).abortSignal(AbortSignal.timeout(READ_MS))
  if (error) throw fail()
  return data || []
}
