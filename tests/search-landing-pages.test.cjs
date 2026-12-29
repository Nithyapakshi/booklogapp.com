// Search growth (1 Dec 2026): comparison landing pages, structured data and sitemap dates.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const read = path => fs.readFileSync(path, 'utf8')
const PAGES = ['storygraph-alternative', 'bookmory-alternative', 'best-book-tracker-app', 'share-book-recommendations']

test('each comparison page is a static, server-rendered page with its own canonical', () => {
  for (const p of PAGES) {
    const s = read(`app/${p}/page.tsx`)
    for (const forbidden of ['"use client"', 'useEffect', 'getUser', 'supabase', 'fetch(']) assert.equal(s.includes(forbidden), false, `${p}: ${forbidden}`)
    assert.ok(s.includes(`COMPARISON_PAGES["/${p}"]`), p)
    assert.ok(s.includes(`canonical: \`\${PUBLIC_ORIGIN}/${p}\``), p)
  }
  const c = read('components/comparison-landing.tsx')
  for (const forbidden of ['"use client"', 'useEffect', 'supabase']) assert.equal(c.includes(forbidden), false, forbidden)
})

test('comparison pages lead to signup and login only, and link to each other', () => {
  const c = read('components/comparison-landing.tsx')
  assert.ok(c.includes('href="/signup"'))
  assert.ok(c.includes('href="/login"'))
  assert.ok(c.includes('LANDING_LINKS.filter(l => l.href !== page.path)'))
  const lib = read('lib/comparison-pages.ts')
  for (const p of ['goodreads-alternative', ...PAGES]) assert.ok(lib.includes(`href: "/${p}"`), p)
})

test('comparison copy makes no claims about prices, ratings, users or other apps\' shortcomings', () => {
  const lib = read('lib/comparison-pages.ts')
  for (const forbidden of ['$', 'USD', 'rated ', 'stars', 'million', 'thousands of', 'best app', 'No. 1', 'no ads', 'worse', 'expensive', 'iOS', 'Android']) assert.equal(lib.includes(forbidden), false, forbidden)
  // BookLog is "free today", matching the home FAQ ("currently free to use").
  assert.ok(lib.includes('free today'))
})

test('every public page is in the sitemap and robots allow list, with a lastmod date', () => {
  const d = read('lib/public-discovery.ts'), r = read('app/robots.ts'), sm = read('app/sitemap.ts')
  for (const p of ['/home', '/goodreads-alternative', ...PAGES.map(x => '/' + x), '/privacy']) {
    assert.ok(d.includes(`"${p}"`), p)
    assert.match(d, new RegExp(`"${p}": "\\d{4}-\\d{2}-\\d{2}"`), `${p} lastmod`)
    assert.ok(r.includes(`"${p}"`), `${p} allowed`)
  }
  assert.ok(sm.includes('lastModified: PUBLIC_LAST_MODIFIED[path]'))
  for (const p of ['/u/', '/s/', '/demo', '/books']) assert.ok(r.includes(`"${p}"`) && !r.match(new RegExp(`\\ballow: \\[[^\\]]*"${p}"`)), `${p} stays out`)
})

test('structured data: Organization and WebApplication with facts only, escaped, on every public landing page', () => {
  const sd = read('lib/structured-data.ts')
  assert.ok(sd.includes('"Organization"') && sd.includes('"WebApplication"'))
  assert.ok(sd.includes('price: "0"'))
  for (const forbidden of ['aggregateRating', 'reviewCount', 'ratingValue', 'review:', 'iOS', 'Android', 'founder', 'email']) assert.equal(sd.includes(forbidden), false, forbidden)
  assert.ok(sd.includes('.replace(/</g, "\\\\u003c")'))
  assert.ok(read('components/comparison-landing.tsx').includes('jsonLd(webApplication)'))
  assert.ok(read('components/comparison-landing.tsx').includes('jsonLd(organization)'))
  assert.ok(read('app/goodreads-alternative/page.tsx').includes('jsonLd(webApplication)'))
  assert.ok(read('app/home/page.tsx').includes('jsonLd(organization)'))
  assert.ok(fs.existsSync('public/icons/icon-512.png'), 'logo file exists')
})

test('new page names are reserved, so shared-book links can never collide with them', () => {
  const s = read('lib/public-share-path.ts')
  for (const p of PAGES) assert.ok(s.includes(`'${p}'`), p)
})

test('every page name is known to analytics, and landing pages link onward', () => {
  for (const p of PAGES) assert.ok(read('lib/analytics-redact.ts').includes(`"${p}"`), p)
  assert.ok(read('app/goodreads-alternative/page.tsx').includes('LANDING_LINKS.filter'))
})

test('quick answers are visible text and feed the FAQPage data from the same list', () => {
  const c = read('components/quick-answers.tsx')
  assert.ok(c.includes('"FAQPage"') && c.includes('jsonLd(faq)'))
  assert.ok(c.includes('{a.question}') && c.includes('{a.answer}'))
  assert.equal(c.includes('"use client"'), false)
  assert.ok(read('app/goodreads-alternative/page.tsx').includes('answers={GOODREADS_ANSWERS}'))
  assert.ok(read('components/comparison-landing.tsx').includes('answers={page.answers}'))
})

test('llms.txt lists exactly the public pages plus signup, and only live, plain facts', () => {
  const s = read('public/llms.txt')
  const listed = [...s.matchAll(/\]\(https:\/\/www\.booklogapp\.com([^)]*)\)/g)].map(m => m[1]).sort()
  const paths = /PUBLIC_DISCOVERY_PATHS = \[([^\]]*)\]/.exec(read('lib/public-discovery.ts'))[1].match(/\/[a-z-]+/g)
  assert.deepEqual(listed, [...paths, '/signup'].sort())
  assert.ok(s.includes('currently free') && s.includes('Goodreads import') && s.includes('CSV export'))
  for (const forbidden of [/annual/i, /reading goal/i, /no ads|ad-free/i, /kindle/i, /libby/i, /best /i, /free forever/i]) assert.doesNotMatch(s, forbidden)
})
