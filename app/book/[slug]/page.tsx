import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import home from "@/app/home/home.module.css"
import styles from "./page.module.css"
import { AddBookButton } from "@/components/add-book-button"
import { bookJsonLd, bookPageMeta, bookPagePath, bookPageUrl, openLibraryCover, readerLine, shelfCounts, type BookLink } from "@/lib/book-pages"
import { readBookLinks, readBookPage } from "@/lib/book-pages-server"
import { jsonLd } from "@/lib/structured-data"

// Public page for one book (search growth plan). Server-rendered from the published list, rebuilt hourly at most.
type Props = { params: Promise<{ slug: string }> }
export const revalidate = 3600
export async function generateStaticParams() { return [] }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await readBookPage((await params).slug)
  if (!book) return { title: "Book not found - BookLog", robots: { index: false, follow: false } }
  const { title, description } = bookPageMeta(book), url = bookPageUrl(book.slug)
  return {
    title, description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "BookLog", type: "website", images: [{ url: openLibraryCover(book.cover_id), alt: `Cover of ${book.title}` }] },
  }
}

function Shelf({ id, title, books }: { id: string; title: string; books: BookLink[] }) {
  if (!books.length) return null
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>{title}</h2>
      <ul className={styles.shelf}>
        {books.map(b => (
          <li key={b.slug}>
            <Link href={bookPagePath(b.slug)} prefetch={false} className={styles.item}>
              <img src={openLibraryCover(b.cover_id, "M")} alt="" width="100" height="150" loading="lazy" />
              <span className={styles.itemTitle}>{b.title}</span>
              <span className={styles.itemAuthor}>{b.author}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default async function BookPage({ params }: Props) {
  const book = await readBookPage((await params).slug)
  if (!book) notFound()
  const { also, related } = await readBookLinks(book)
  const line = readerLine(book), counts = shelfCounts(book)
  return (
    <div className={home.home}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(bookJsonLd(book)) }} />
      <header className={home.header}>
        <div className={home.headerInner}>
          <Link href="/home" className={`${home.brand} ${styles.brand}`}>BookLog</Link>
          <nav className={home.nav} aria-label="Account">
            <Link href="/login" className={home.login}>Log in</Link>
            <Link href="/signup" className={home.cta}>Get started</Link>
          </nav>
        </div>
      </header>
      <main className={`${home.main} ${styles.main}`}>
        <article className={styles.book}>
          <img className={styles.cover} src={openLibraryCover(book.cover_id)} alt={`Cover of ${book.title}`} width="220" height="330" />
          <div className={styles.text}>
            <p className={styles.genre}>{book.genre}</p>
            <h1 className={styles.title}>{book.title}</h1>
            <p className={styles.author}>by {book.author}</p>
            <p className={styles.summary}>{book.summary}</p>
            {line && (
              <div className={styles.readers}>
                <p>{line}{book.rating !== null && <> · average rating {book.rating.toFixed(1)} out of 5</>}</p>
                {counts.length > 0 && <ul>{counts.map(c => <li key={c.label}>{c.label} <strong>{c.count}</strong></li>)}</ul>}
              </div>
            )}
            <AddBookButton className={styles.add} book={{ id: book.catalog_id, title: book.title, author: book.author, cover: openLibraryCover(book.cover_id, "M"), genre: book.genre }} />
            <p className={styles.note}>BookLog is a free reading log. The book goes to Want to Read, and you can move it later.</p>
          </div>
        </article>
        <Shelf id="also" title="Readers also logged" books={also} />
        <Shelf id="related" title="More books on BookLog" books={related} />
      </main>
      <footer className={home.footer}>
        <span>© {new Date().getFullYear()} BookLog · Covers from <a href="https://openlibrary.org" rel="noopener">Open Library</a></span>
        <nav className={styles.footLinks} aria-label="More from BookLog">
          <Link href="/home">Home</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  )
}
