import Link from "next/link"
import home from "@/app/home/home.module.css"
import styles from "@/app/goodreads-alternative/page.module.css"
import own from "./comparison-landing.module.css"
import { LANDING_LINKS, type ComparisonPage } from "@/lib/comparison-pages"
import QuickAnswers from "@/components/quick-answers"
import { organization, webApplication, jsonLd } from "@/lib/structured-data"

// Shared layout for the comparison landing pages. Server-rendered, static, no data or sign-in.
// Reuses the /goodreads-alternative styles so the pages look the same; that page itself is unchanged.

const COVERS = ["starlight", "wildwood", "elsewhere", "slow-mornings", "tides", "paper-gardens", "pride-and-prejudice", "starlight"]

function BookLogLogo() {
  return <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="3" y="17" width="22" height="5" rx="1.5" fill="var(--home-primary)" />
    <rect x="3" y="10.5" width="17" height="5" rx="1.5" fill="var(--home-primary)" opacity=".62" />
    <rect x="3" y="4" width="12" height="5" rx="1.5" fill="var(--home-primary)" opacity=".32" />
  </svg>
}

const Icon = ({ d }: { d: string[] }) => (
  <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--home-primary)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {d.map(p => <path key={p} d={p} />)}
  </svg>
)

export default function ComparisonLanding({ page }: { page: ComparisonPage }) {
  const id = page.path.slice(1)
  return (
    <div className={home.home}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(webApplication) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organization) }} />
      <header className={home.header}>
        <div className={home.headerInner}>
          <Link href="/home" className={`${home.brand} ${styles.brandLink}`}><BookLogLogo />BookLog</Link>
          <nav className={home.nav} aria-label="Account">
            <Link href="/login" className={home.login}>Log in</Link>
            <Link href="/signup" className={home.cta}>Get started</Link>
          </nav>
        </div>
      </header>
      <main className={home.main}>
        <section className={styles.hero} aria-labelledby={`${id}-title`}>
          <div className={styles.heroText}>
            <p className={home.eyebrow}>{page.eyebrow}</p>
            <h1 id={`${id}-title`} className={styles.title}>{page.heading}</h1>
            <p className={styles.lead}>{page.lead}</p>
            <div className={styles.actions}>
              <Link href="/signup" className={home.cta}>Start your reading log</Link>
              <Link href="/login" className={styles.quiet}>Already on BookLog? Log in</Link>
            </div>
            <p className={styles.note}>Free. Takes a minute. Works on any screen.</p>
          </div>
          <div className={styles.shelf} aria-hidden="true">
            <div className={styles.pills}>
              <span className={`${styles.pill} ${styles.pillOn}`}>Reading</span>
              <span className={styles.pill}>Want to Read</span>
              <span className={styles.pill}>Completed</span>
            </div>
            <div className={styles.covers}>
              {COVERS.map((c, i) => <img key={i} src={`/home-covers/${c}.svg`} alt="" width="100" height="145" />)}
            </div>
            <div className={styles.imported}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--home-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
              <span>{page.badge}</span>
            </div>
          </div>
        </section>

        <section className={styles.reasons} aria-label={page.reasonsLabel}>
          {page.reasons.map(r => (
            <article key={r.title} className={styles.card}>
              <Icon d={r.icon} />
              <h2 className={styles.cardTitle}>{r.title}</h2>
              <p className={styles.cardText}>{r.text}</p>
            </article>
          ))}
        </section>

        <section className={styles.steps} aria-labelledby={`${id}-steps`}>
          <h2 id={`${id}-steps`} className={styles.sectionTitle}>{page.stepsTitle}</h2>
          <ol className={styles.stepList}>
            {page.steps.map((s, i) => (
              <li key={s.title} className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">{i + 1}</span>
                <div><strong className={styles.stepTitle}>{s.title}</strong><p className={styles.stepText}>{s.text}</p></div>
              </li>
            ))}
          </ol>
        </section>

        {page.answers && <QuickAnswers id={`${id}-answers`} answers={page.answers} />}

        <section className={styles.closing}>
          <div>
            <h2 className={styles.closingTitle}>{page.closingTitle}</h2>
            <p className={styles.closingText}>{page.closingText}</p>
          </div>
          <Link href="/signup" className={home.cta}>Start your reading log</Link>
        </section>
      </main>
      <footer className={home.footer}>
        <span>© {new Date().getFullYear()} BookLog</span>
        <nav className={own.footLinks} aria-label="More from BookLog">
          <Link href="/home">Home</Link>
          {LANDING_LINKS.filter(l => l.href !== page.path).map(l => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  )
}
