// Public book pages (/book/<slug>): privacy rules, wording, search data and the reviewed list.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const read = p => fs.readFileSync(p, 'utf8')
function load(p, deps = {}) { const m = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(p), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(n => deps[n] || {}, m, m.exports); return m.exports }
const B = load('lib/book-pages.ts', { '@/lib/public-discovery': { PUBLIC_ORIGIN: 'https://www.booklogapp.com' } })
const SQL = read('supabase/migrations/20261230_book_pages.sql'), LIST = read('supabase/migrations/20261230b_book_pages_list.sql')
const PAGE = read('app/book/[slug]/page.tsx'), SERVER = read('lib/book-pages-server.ts')
const page = { slug: 'dune', title: 'Dune', author: 'Frank Herbert', genre: 'Science fiction', summary: 'A summary of the book.', cover_id: 5, catalog_id: 'x', also: [], content_updated: '2026-12-30' }

test('a page reads the published list only, never the shelves', () => {
  for (const s of [PAGE, SERVER]) for (const no of ['from("books")', 'book_notes', 'profiles', 'service_role', 'user_id']) assert.equal(s.includes(no), false, no)
  assert.equal((SERVER.match(/from\("book_pages"\)/g) || []).length, (SERVER.match(/eq\("published", true\)/g) || []).length)
  assert.match(SQL, /for select to anon, authenticated using \(published\)/)
  assert.match(SQL, /revoke all on public\.book_pages from public, anon, authenticated/)
  assert.equal(/grant (insert|update|delete|all)/i.test(SQL), false)
  assert.match(SQL, /revoke all on function public\.refresh_book_pages\(\) from public, anon, authenticated/)
})
test('visitors cannot read match keys or waves, and every column a page asks for is granted', () => {
  const grant = /grant select \(([^)]*)\) on public\.book_pages/.exec(SQL)[1].split(',').map(s => s.trim())
  for (const no of ['match_keys', 'wave', 'stats_at']) assert.equal(grant.includes(no), false, no)
  for (const c of [...B.BOOK_PAGE_COLUMNS.split(','), ...B.BOOK_LINK_COLUMNS.split(','), 'published']) assert.ok(grant.includes(c), c)
})
test('ratings need 3 readers; also-logged needs 3 readers and 2 sharing; demo and test accounts never count', () => {
  assert.match(SQL, /group by slug having count\(\*\) >= 3/)
  assert.match(SQL, /t\.readers >= 3/)
  assert.match(SQL, /having count\(\*\) >= 2/)
  assert.match(SQL, /public\.demo_accounts d where d\.user_id = b\.user_id/)
  assert.match(SQL, /public\.book_page_excluded_accounts x where x\.user_id = b\.user_id/)
})
test('nothing is published by the migrations themselves', () => {
  assert.match(SQL, /published boolean not null default false/)
  const live = s => s.split('\n').filter(l => !l.trim().startsWith('--')).join('\n')
  for (const s of [SQL, LIST]) assert.equal(/set[^;]*published\s*=\s*true/i.test(live(s)), false)
  assert.equal(LIST.includes('published ='), false)
})
test('the list is complete and unique: summary, cover, genre, author, up to 200 a wave', () => {
  const rows = LIST.split('\n').filter(l => /^  \('/.test(l)).map(l => { const v = []; l.replace(/'((?:[^']|'')*)'|\b(\d+)\b/g, (_, a, b) => { v.push(a !== undefined ? a.replace(/''/g, "'") : Number(b)); return '' }); return v })
  assert.ok(rows.length >= 300)
  const waves = {}
  for (const [slug, title, author, genre, summary, cover, id, wave, ...keys] of rows) {
    assert.ok(B.isBookPageSlug(slug), slug)
    for (const t of [title, author, genre, id]) assert.ok(t && String(t).trim(), slug)
    assert.ok(summary.length >= 20 && summary.length <= 200 && summary.endsWith('.'), `${slug}: ${summary}`)
    assert.ok(Number.isInteger(cover) && cover > 0, slug)
    assert.ok(keys.length && keys.every(k => /^[^|\s]+\|[^|\s]+$/.test(k)), slug)
    // A random (v4) id belongs to one reader's import. Only catalogue ids or ids made from the slug (v5) may be public.
    assert.equal(/^[0-9a-f]{8}-[0-9a-f]{4}-4/.test(id), false, slug)
    waves[wave] = (waves[wave] || 0) + 1
  }
  for (const i of [0, 5]) assert.equal(new Set(rows.map(r => r[i])).size, rows.length)
  assert.deepEqual(Object.keys(waves), ['1', '2'])
  assert.ok(Object.values(waves).every(n => n <= 200))
  const keys = rows.flatMap(r => r.slice(8)); assert.equal(new Set(keys).size, keys.length, 'a shelved book counts on one page only')
})
test('no reader numbers or ratings on the page, and visitors cannot read them', () => {
  for (const no of ['book.readers', 'book.rating', 'BookLog readers', 'average rating', 'BookLog reader']) assert.equal(PAGE.includes(no), false, no)
  const grant = /grant select \(([^)]*)\) on public\.book_pages/.exec(SQL)[1].split(',').map(s => s.trim())
  for (const no of ['readers', 'reading', 'finished', 'want', 'rating']) { assert.equal(grant.includes(no), false, no); assert.equal(B.BOOK_PAGE_COLUMNS.split(',').includes(no), false, no) }
})
test('related books: same author first, then the genre in a ring, no repeats and never itself', () => {
  const b = slug => ({ slug, title: slug, author: 'a', cover_id: 1 })
  assert.deepEqual(B.relatedBooks(page, [b('dune'), b('zeta')], ['alpha', 'dune', 'emma', 'zeta'].map(b)).map(x => x.slug), ['zeta', 'emma', 'alpha'])
  assert.equal(B.relatedBooks(page, [], [...'abcefghij'].map(b)).length, B.RELATED_MAX)
})
test('book data for search: one Person per author, no rating claims, own canonical', () => {
  const d = B.bookJsonLd({ ...page, author: 'Amal El-Mohtar, Max Gladstone' })
  assert.equal(d['@type'], 'Book'); assert.deepEqual(d.author.map(a => a.name), ['Amal El-Mohtar', 'Max Gladstone'])
  assert.equal(JSON.stringify(d).includes('ating'), false)
  assert.equal(d.url, 'https://www.booklogapp.com/book/dune')
  assert.ok(PAGE.includes('alternates: { canonical: url }')); assert.ok(PAGE.includes('jsonLd(bookJsonLd(book))')); assert.ok(PAGE.includes('if (!book) notFound()'))
})
test('bad addresses are refused before any read', () => {
  for (const s of ['', '-a', 'A', 'a/b', "a'b", 'a'.repeat(51), 'a b']) assert.equal(B.isBookPageSlug(s), false, s)
  assert.match(SERVER, /if \(!isBookPageSlug\(slug\)\) return null\n/)
})
test('sitemap and robots: book pages listed with dates, a failed read never breaks a release', () => {
  const s = read('app/sitemap.ts')
  assert.ok(s.includes('lastModified: b.content_updated')); assert.ok(s.includes('phase-production-build')); assert.ok(s.includes('throw e'))
  assert.ok(read('app/robots.ts').includes('"/book/"')); assert.ok(read('app/robots.ts').includes('"/books"'))
})
test('/book/ is kept from share links, and older "book-..." share links still work', () => {
  const S = load('lib/public-share-path.ts'), code = S.shareCode('123e4567-e89b-42d3-a456-426614174000')
  assert.equal(S.publicBookSlug('Book'), 'book-book')
  assert.equal(S.publicBookSlug('Book Lovers'), 'book-lovers')
  assert.equal(S.parseCodedSave(`/book/${code}?save=1`), null)
  assert.ok(S.parseCodedSave(`/book-lovers/${code}?save=1`))
  assert.equal(load('lib/analytics-redact.ts').cleanAnalyticsUrl('https://www.booklogapp.com/book/dune?x=1'), 'https://www.booklogapp.com/book/dune')
})
test('the button reuses the guest save, is measured, and records no title', () => {
  const s = read('components/add-book-button.tsx')
  assert.ok(s.includes('writeGuestSave({ nonce, book')); assert.ok(s.includes('/signup?next='))
  assert.ok(s.includes('from: "book_page"'))
  assert.ok(s.includes('track("book_page.add")'))
})
test('a save from a book page is recorded as book_page, and Find a book stays guest_find', () => {
  const g = load('lib/guest-save.ts'), nonce = 'abcdefghijklmnopqrstuvwx', T = 1_800_000_000_000
  const book = { id: 'g1', title: 'Dune', author: 'Frank Herbert', cover: '' }
  assert.equal(g.parseGuestSave({ nonce, book, createdAt: T, from: 'book_page' }, T).from, 'book_page')
  assert.equal('from' in g.parseGuestSave({ nonce, book, createdAt: T }, T), false, 'requests made before this change still work')
  assert.equal('from' in g.parseGuestSave({ nonce, book, createdAt: T, from: 'anything else' }, T), false, 'no other value is kept')
  const f = read('components/guest-find.tsx')
  assert.ok(f.includes('? "book_page" : "guest_find"')); assert.ok(f.includes('track("book.added_from", { source, shelf'))
})
