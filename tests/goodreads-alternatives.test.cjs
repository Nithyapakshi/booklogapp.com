const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const read = p => fs.readFileSync(p, 'utf8')
const lib = read('lib/goodreads-alternatives.ts'), page = read('app/best-goodreads-alternatives/page.tsx')

test('the comparison page says who made it and dates its facts', () => {
  assert.ok(page.includes('We make BookLog.'))
  assert.ok(page.includes('Our app'))
  assert.ok(page.includes('Facts checked on {CHECKED_ON}'))
  assert.match(lib, /CHECKED_ON = "\d{1,2} [A-Z][a-z]+ \d{4}"/)
})
test('other apps get plain facts only: no prices, ratings or put-downs', () => {
  const data = lib.slice(lib.indexOf('export const APPS'))
  for (const bad of ['$', 'rated', 'million', 'worse', 'expensive', 'outdated', 'No. 1']) assert.equal(data.includes(bad), false, bad)
})
test('every app row is complete and links to its own https site', () => {
  const n = (lib.match(/^    name: "/gm) || []).length
  assert.equal(n, 8)
  for (const k of ['bestFor', 'cost', 'worksOn', 'goodreads', 'choose']) assert.equal((lib.match(new RegExp(`\\b${k}: "`, 'g')) || []).length, n, k)
  assert.equal((lib.match(/url: "https:\/\//g) || []).length, n)
  assert.equal((lib.match(/own: true/g) || []).length, 1)
})
test('the page is static, canonical and wired like the other public pages', () => {
  for (const bad of ['"use client"', 'supabase', 'fetch(']) assert.equal(page.includes(bad), false, bad)
  assert.ok(page.includes('canonical: `${PUBLIC_ORIGIN}/best-goodreads-alternatives`'))
  for (const f of ['lib/public-discovery.ts', 'app/robots.ts', 'lib/public-share-path.ts', 'lib/analytics-redact.ts', 'lib/comparison-pages.ts', 'public/llms.txt']) assert.ok(read(f).includes('best-goodreads-alternatives'), f)
})
test("the Goodreads page says who owns BookLog, without claiming it never links to Amazon", () => {
  const page = require("node:fs").readFileSync("app/goodreads-alternative/page.tsx", "utf8")
  assert.match(page, /Independent, and not owned by Amazon: no ads, and no retailer deciding what you see\./)
  assert.doesNotMatch(page, /amazon-free|no amazon/i)
})
