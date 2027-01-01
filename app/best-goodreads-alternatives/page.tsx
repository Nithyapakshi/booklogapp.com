import type { Metadata } from "next"
import Link from "next/link"
import home from "../home/home.module.css"
import landing from "../goodreads-alternative/page.module.css"
import own from "@/components/comparison-landing.module.css"
import styles from "./page.module.css"
import QuickAnswers from "@/components/quick-answers"
import { PUBLIC_ORIGIN } from "@/lib/public-discovery"
import { LANDING_LINKS } from "@/lib/comparison-pages"
import { APPS, ALTERNATIVES_ANSWERS, BOOKLOG_STRENGTHS, CHECKED_ON } from "@/lib/goodreads-alternatives"
import { organization, webApplication, jsonLd } from "@/lib/structured-data"

// Public comparison of free Goodreads alternatives, BookLog included and labelled as ours.
// Static: no data, no sign-in. The year is in the title only, so the address stays the same each year.
const TITLE = "BookLog | Best Free Goodreads Alternatives in 2027"
const DESCRIPTION = "Eight free Goodreads alternatives compared: who each one suits, where it works, and whether it imports your Goodreads library. Written by the makers of BookLog."

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${PUBLIC_ORIGIN}/best-goodreads-alternatives` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${PUBLIC_ORIGIN}/best-goodreads-alternatives`, siteName: "BookLog", type: "website" },
}

function BookLogLogo() {
  return <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="3" y="17" width="22" height="5" rx="1.5" fill="var(--home-primary)" />
    <rect x="3" y="10.5" width="17" height="5" rx="1.5" fill="var(--home-primary)" opacity=".62" />
    <rect x="3" y="4" width="12" height="5" rx="1.5" fill="var(--home-primary)" opacity=".32" />
  </svg>
}

export default function BestGoodreadsAlternativesPage() {
  return (
    <div className={home.home}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(webApplication) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organization) }} />
      <header className={home.header}>
        <div className={home.headerInner}>
          <Link href="/home" className={`${home.brand} ${landing.brandLink}`}><BookLogLogo />BookLog</Link>
          <nav className={home.nav} aria-label="Account">
            <Link href="/login" className={home.login}>Log in</Link>
            <Link href="/signup" className={home.cta}>Get started</Link>
          </nav>
        </div>
      </header>
      <main className={home.main}>
        <section className={styles.intro} aria-labelledby="alternatives-title">
          <h1 id="alternatives-title" className={landing.title}>The best free Goodreads alternatives in 2027</h1>
          <p className={styles.lead}>There is no single best app for every reader. Choose The StoryGraph for detailed stats, Fable for book clubs, LibraryThing for a large home library, or BookLog for a simple, private reading log. All eight apps here are free to use and offer a Goodreads import.</p>
          <p className={styles.disclosure}><strong>We make BookLog.</strong> It is listed first and marked. The other apps are in no particular order, and nobody paid to be here.</p>
        </section>

        <div className={styles.tableWrap}>
          <table className={styles.table} aria-label="Free Goodreads alternatives compared">
            <thead><tr><th scope="col">App</th><th scope="col">Best for</th><th scope="col">Cost</th><th scope="col">Works on</th><th scope="col">Goodreads import</th></tr></thead>
            <tbody>
              {APPS.map(a => (
                <tr key={a.name} className={a.own ? styles.own : undefined}>
                  <th scope="row">{a.own ? <>BookLog<span className={styles.tag}>Our app</span></> : <a href={a.url} target="_blank" rel="noopener">{a.name}</a>}</th>
                  <td data-label="Best for">{a.bestFor}</td>
                  <td data-label="Cost">{a.cost}</td>
                  <td data-label="Works on">{a.worksOn}</td>
                  <td data-label="Goodreads import">{a.goodreads}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.checked}><strong>Facts checked on {CHECKED_ON}</strong>, using each app&apos;s own site, help pages or store page. Apps change, so check before you decide. Something out of date? <Link href="/contact" style={{ color: "inherit", textDecoration: "underline" }}>Tell us</Link>.</p>

        <section className={landing.steps} aria-labelledby="alternatives-choose">
          <h2 id="alternatives-choose" className={landing.sectionTitle}>Which one suits you?</h2>
          {APPS.filter(a => a.own).map(a => (
            <div key={a.name} className={styles.featured}>
              <h3>Choose {a.name} if<span className={styles.tag}>Our app</span></h3>
              <p>{a.choose}</p>
              <ul>
                {BOOKLOG_STRENGTHS.map(s => <li key={s.title}><strong>{s.title}</strong><span>{s.text}</span></li>)}
              </ul>
              <div><Link href="/home/find" className={home.cta}>Find a book now, no account needed</Link></div>
            </div>
          ))}
          <div className={styles.choices}>
            {APPS.filter(a => !a.own).map(a => (
              <div key={a.name} className={styles.choice}>
                <h3>Choose {a.name} if</h3>
                <p>{a.choose}</p>
              </div>
            ))}
          </div>
        </section>

        <QuickAnswers id="alternatives-answers" answers={ALTERNATIVES_ANSWERS} />

        <section className={landing.closing}>
          <div>
            <h2 className={landing.closingTitle}>Want to try the simple one?</h2>
            <p className={landing.closingText}>Bring your Goodreads shelves to BookLog. Free, no payment details.</p>
          </div>
          <Link href="/signup" className={home.cta}>Start your reading log</Link>
        </section>
      </main>
      <footer className={home.footer}>
        <span>© {new Date().getFullYear()} BookLog</span>
        <nav className={own.footLinks} aria-label="More from BookLog">
          <Link href="/home">Home</Link>
          {LANDING_LINKS.filter(l => l.href !== "/best-goodreads-alternatives").map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  )
}
