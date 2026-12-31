const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const read = path => fs.readFileSync(path, 'utf8')

// AgentFirst fixes (31 Dec 2026): answer pages for buyer questions, a public contact route,
// the free/no-discount line on /signup, and everything reachable by crawlers and agents.
const ANSWER_PAGES = ['free-book-tracker', 'track-books-i-have-read', 'book-tracker-import-export']

test('each answer page exists, is canonical, and renders the shared landing layout', () => {
  for (const slug of ANSWER_PAGES) {
    const page = read(`app/${slug}/page.tsx`)
    assert.ok(page.includes(`COMPARISON_PAGES["/${slug}"]`), slug)
    assert.match(page, /canonical: `\$\{PUBLIC_ORIGIN\}\/[a-z-]+`/)
    assert.ok(page.includes('<ComparisonLanding page={page} />'), slug)
    assert.ok(page.includes('export const metadata: Metadata'), slug)
  }
})

test('each answer page opens with a direct answer and carries quick answers', () => {
  const s = read('lib/comparison-pages.ts')
  for (const slug of ANSWER_PAGES) assert.ok(s.includes(`"/${slug}": {`), slug)
  // A buyer question is answered in plain words on the page itself.
  assert.ok(s.includes('BookLog is a book tracker you can use for free. There is no paid tier'))
  assert.ok(s.includes('Log a book when you finish it, rate it, and keep a private note of what you thought.'))
  assert.ok(s.includes('BookLog imports a Goodreads CSV export'))
  // Every answer page ships quick answers, which also become the FAQPage structured data.
  for (const slug of ANSWER_PAGES) {
    const start = s.indexOf(`"/${slug}": {`)
    const block = s.slice(start, s.indexOf('\n  },', start))
    assert.ok(block.includes('answers: ['), slug)
    assert.ok(block.includes('question:'), slug)
  }
})

test('answer pages are cross-linked from the landing pages and the homepage footer', () => {
  const s = read('lib/comparison-pages.ts')
  for (const slug of ANSWER_PAGES) assert.ok(s.includes(`{ href: "/${slug}"`), slug)
  const home = read('app/home/page.tsx')
  assert.ok(home.includes('href="/free-book-tracker"'))
  assert.ok(home.includes('href="/track-books-i-have-read"'))
  assert.ok(home.includes('href="/contact"'))
})

test('the new public pages are in the sitemap list and allowed for crawlers', () => {
  const d = read('lib/public-discovery.ts')
  for (const path of [...ANSWER_PAGES.map(s => `/${s}`), '/contact']) {
    assert.ok(d.includes(`"${path}"`), path)
    assert.ok(d.includes(`"${path}": "2026-12-31"`), `lastmod ${path}`)
  }
  const robots = read('app/robots.ts')
  for (const path of [...ANSWER_PAGES.map(s => `/${s}`), '/contact']) assert.ok(robots.includes(`"${path}"`), path)
  // Account-only pages stay out of crawler discovery.
  for (const path of ['/signup', '/feedback', '/settings', '/dashboard']) assert.ok(robots.includes(`"${path}"`), path)
})

test('llms.txt lists the new pages and the contact route', () => {
  const s = read('public/llms.txt')
  for (const slug of ANSWER_PAGES) assert.ok(s.includes(`https://www.booklogapp.com/${slug}`), slug)
  assert.ok(s.includes('https://www.booklogapp.com/contact'))
  assert.ok(s.includes('no discount code is needed'))
})

test('the contact form needs no account, uses a honeypot and limits, never a CAPTCHA', () => {
  const action = read('app/actions/contact.ts')
  assert.ok(action.includes('"use server"'))
  assert.ok(action.includes('website'))                 // honeypot field
  assert.ok(action.includes('isDuplicate(') && action.includes('recordSend(')) // soft rate limits, recorded only after a successful send
  assert.ok(action.includes('MIN_GAP_MS'))
  assert.ok(action.indexOf('recordSend(key, now)') > action.indexOf('res.ok')) // a failed send must not block a retry
  assert.ok(action.includes('reply_to: email'))         // replies reach the sender
  assert.equal(/sitekey|g-recaptcha|hcaptcha\.com|turnstile|recaptcha\.net/i.test(action), false)
  const form = read('components/contact-form.tsx')
  for (const id of ['contact-name', 'contact-email', 'contact-message']) {
    assert.ok(form.includes(`id="${id}"`), id)
    assert.ok(form.includes(`htmlFor="${id}"`), `label ${id}`)
  }
  assert.ok(form.includes('aria-hidden="true"'))        // honeypot hidden from people
  assert.ok(form.includes('tabIndex={-1}'))
  assert.equal(/sitekey|g-recaptcha|hcaptcha\.com|turnstile|recaptcha\.net/i.test(form), false)
  const page = read('app/contact/page.tsx')
  assert.match(page, /canonical: `\$\{PUBLIC_ORIGIN\}\/contact`/)
  assert.ok(page.includes('<ContactForm />'))
  assert.ok(page.includes('No account needed'))
})

test('/signup states the price plainly and links to contact', () => {
  const s = read('app/signup/page.tsx')
  assert.ok(s.includes('BookLog is free to use. No payment details and no discount code needed.'))
  assert.ok(s.includes('href="/contact"'))
})

test('signed-in feedback fields are labelled', () => {
  const s = read('app/feedback/page.tsx')
  assert.ok(s.includes('aria-label="Your message"'))
  assert.ok(s.includes('aria-label="Email address to reply to"'))
})
