// Catalogue matches under the Discover AI picks, 1 Jan 2027. The AI never proposed The Reluctant Spy by David
// Goodman, and Google Books does not hold it either, so the section reads both catalogues and ranks them with the
// rules the Find-a-book box already uses. The last three tests cover the four risks raised in review: which key is
// used, the shared circuit breaker, the order of the two requests, and what is remembered after a failure.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const mod = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/google-books-api.ts', 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), mod, mod.exports)
const { searchCatalogueMatches, searchBooksRaw } = mod.exports
const session = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/discover-session.ts', 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), session, session.exports)
const { addCatalogueRow } = session.exports

const googleItem = (id, title, author, extra = {}) => ({ id, volumeInfo: { title, authors: [author], publishedDate: '2024', categories: ['Fiction'], ...extra } })
const olDoc = (key, title, author, coverId) => ({ key, title, author_name: [author], first_publish_year: 2024, subject: ['Fiction'], editions: { docs: [{ key: 'OL51581291M', title, cover_i: coverId }] } })

// Every request the code makes, and an answer per host, so both catalogues can be exercised in one process.
function stubFetch(answers) {
  const calls = []
  global.fetch = async (url) => {
    calls.push(String(url))
    const host = String(url).includes('googleapis.com') ? 'google' : 'openlibrary'
    const answer = answers[host]
    if (!answer) return { ok: false, status: 500, json: async () => ({}) }
    return { ok: true, status: 200, json: async () => answer }
  }
  return calls
}
const googleCalls = (calls) => calls.filter(u => u.includes('googleapis.com')).length

test('a book only Open Library holds still shows, and the typed title leads', async () => {
  stubFetch({
    google: { items: [
      googleItem('kiriakou', "The Reluctant Spy: My Secret Life in the CIA's War on Terror", 'John Kiriakou'),
      googleItem('goodwin', 'The Reluctant Spy', 'John H. Goodwin'),
      googleItem('cooking', 'Cooking in Paris', 'Other Author'),
    ] },
    openlibrary: { docs: [
      olDoc('/works/OL38011661W', 'A Reluctant Spy', 'David Goodman', 15200328),
      { key: '/works/OL999W', title: 'A Reluctant Spy', first_publish_year: 2001 },
    ] },
  })
  const got = await searchCatalogueMatches('The Reluctant Spy', 'key')
  const titles = got.map(b => `${b.title} | ${b.author}`)
  assert.equal(got[0].author, 'John Kiriakou', 'the title typed exactly leads: ' + titles.join(' ; '))
  assert.ok(got.some(b => b.author === 'David Goodman'), 'the Open Library book surfaces: ' + titles.join(' ; '))
  assert.ok(!got.some(b => b.author === 'Other Author'), 'unrelated catalogue noise stays out')
  assert.ok(!got.some(b => b.author === 'John H. Goodwin'), 'the same-title rule keeps the list to real matches')
  assert.ok(got.length <= 5, 'the section stays short')
})

test('a book both catalogues hold shows once', async () => {
  stubFetch({
    google: { items: [googleItem('dune', 'Dune', 'Frank Herbert')] },
    openlibrary: { docs: [olDoc('/works/OL1W', 'Dune', 'Frank Herbert', 111)] },
  })
  const got = await searchCatalogueMatches('Dune', 'key')
  assert.equal(got.filter(b => b.title === 'Dune').length, 1, 'one card for one book')
})

test('a description of a mood finds no catalogue match, so the section stays away', async () => {
  stubFetch({
    google: { items: [googleItem('x', 'Lighthouses of the Atlantic Coast', 'A. Writer'), googleItem('y', 'The Sea, The Sea', 'Iris Murdoch')] },
    openlibrary: { docs: [olDoc('/works/OL2W', 'Sea Room', 'Adam Nicolson', 222)] },
  })
  assert.deepEqual(await searchCatalogueMatches('books about lighthouses and the sea', 'key'), [])
})

test('both catalogues are asked, and nothing is written', async () => {
  const calls = stubFetch({ google: { items: [] }, openlibrary: { docs: [] } })
  await searchCatalogueMatches('The Reluctant Spy', 'key')
  assert.equal(googleCalls(calls), 1, 'Google is asked once: ' + calls.join(' , '))
  // Open Library is asked twice by the existing rule: as typed, then without a leading article, so "The Reluctant
  // Spy" can find "A Reluctant Spy". Both are free.
  assert.equal(calls.filter(u => u.includes('openlibrary.org')).length, 2, 'and Open Library for the typed title and the bare one: ' + calls.join(' , '))
  // When Google refuses, its own Open Library fallback answers, so Open Library is not asked twice over: the same two
  // requests, never four.
  const action = fs.readFileSync('app/actions/catalogue-matches.ts', 'utf8')
  assert.match(action, /^"use server"/m)
  assert.match(action, /searchCatalogueMatches\(request\)/, 'it goes through the shared catalogue reader')
  assert.match(action, /checkQuery\(query\)/, 'the same input bound as Ask AI')
  assert.doesNotMatch(action, /createClient|\.from\(|\.insert\(|\.upsert\(|\.update\(/, 'display only: no database write of any kind')
})

test('the server key is used, never the browser key that Google locks to the site', async () => {
  process.env.GOOGLE_BOOKS_SERVER_KEY = 'server-key'
  process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY = 'browser-key'
  const calls = stubFetch({ google: { items: [googleItem('dune', 'Dune', 'Frank Herbert')] }, openlibrary: { docs: [] } })
  await searchCatalogueMatches('Dune')
  const googleUrl = calls.find(u => u.includes('googleapis.com'))
  assert.match(googleUrl, /key=server-key/, 'the server action runs server-side, so it uses the server key: ' + googleUrl)
  assert.doesNotMatch(googleUrl, /browser-key/, 'the referrer-locked browser key is never used here')
  delete process.env.GOOGLE_BOOKS_SERVER_KEY
  const fallback = stubFetch({ google: { items: [] }, openlibrary: { docs: [] } })
  await searchCatalogueMatches('Dune')
  assert.match(fallback.find(u => u.includes('googleapis.com')), /key=browser-key/, 'with no server key set it falls back, as the other server callers do')
})

test('a refused Google does not arm the shared breaker for other book lookups', async () => {
  stubFetch({ openlibrary: { docs: [] } })  // Google refuses, Open Library has nothing
  await assert.rejects(() => searchCatalogueMatches('The Reluctant Spy', 'key'), /Catalogue lookup failed/, 'an unknown answer is reported, not passed off as empty')
  // Google is healthy again: a normal search must still reach it. If the catalogue call had armed the breaker, this
  // search would skip Google, fall back to an empty Open Library and fail.
  const healthy = stubFetch({ google: { items: [googleItem('dune', 'Dune', 'Frank Herbert')] }, openlibrary: { docs: [] } })
  const got = await searchBooksRaw('Dune', 'key')
  assert.ok(googleCalls(healthy) > 0, 'the next lookup still asks Google')
  assert.equal(got[0] && got[0].id, 'dune', 'and its answer comes from Google')
})

test('a Google outage still answers from Open Library', async () => {
  const calls = stubFetch({ openlibrary: { docs: [olDoc('/works/OL38011661W', 'A Reluctant Spy', 'David Goodman', 15200328)] } })
  const got = await searchCatalogueMatches('The Reluctant Spy', 'key')
  assert.ok(got.some(b => b.author === 'David Goodman'), 'Open Library carries the search alone')
  assert.ok(googleCalls(calls) > 0, 'Google is asked first')
  assert.equal(calls.filter(u => u.includes('openlibrary.org')).length, 2, 'and Open Library is asked twice in total, not four times: ' + calls.join(' , '))
})

// Last, because it arms the shared circuit breaker for the rest of this process.
test('an already-open breaker is respected, so an outage is not re-paid on every search', async () => {
  const calls = stubFetch({ openlibrary: { docs: [olDoc('/works/OL38011661W', 'A Reluctant Spy', 'David Goodman', 15200328)] } })
  await searchBooksRaw('Dune', 'key').catch(() => {})  // arms it: Google refused
  const before = googleCalls(calls)
  const got = await searchCatalogueMatches('The Reluctant Spy', 'key')
  assert.equal(googleCalls(calls), before, 'Google is skipped while the breaker is open')
  assert.ok(got.some(b => b.author === 'David Goodman'), 'the catalogue section still answers from Open Library')
})

test('the Discover page shows one row: the catalogue matches, then the AI picks', () => {
  const page = fs.readFileSync('app/books/page.tsx', 'utf8')
  assert.match(page, /import \{ getCatalogueMatches \} from "@\/app\/actions\/catalogue-matches"/)
  // The picks go first and the catalogue is asked only after they are on screen, so nothing the catalogue does can
  // delay the picks or hold the loading state. A late answer for an older search is dropped.
  const picksAt = page.indexOf('const results = await getAIBookRecommendations(await aiToken(), asked, [], ASK_AI_COUNT)')
  const renderAt = page.indexOf('setRecommendations(results)')
  const matchesAt = page.indexOf('getCatalogueMatches(asked)')
  assert.ok(picksAt > 0 && renderAt > picksAt && matchesAt > renderAt, 'AI request, then the picks, then the catalogue')
  assert.doesNotMatch(page, /await getCatalogueMatches/, 'the catalogue is never awaited inside the loading state')
  assert.match(page, /getCatalogueMatches\(asked\)\n\s+\.then\(found => \{\n\s+if \(run !== catalogueRun\.current\) return/, 'its answer is dropped when a newer search has started')
  assert.match(page, /setRecommendations\(results\)[\s\S]{0,300}setCatalogue\(null\)\n      setSearchRowSeq\(n => n \+ 1\)/, 'the new picks replace the old row, and it starts over to show them')
  assert.equal(/setRecommendations\(null\)/.test(page.slice(page.indexOf('const handleSubmit = async'), page.indexOf('const handleShowMore = async'))), false, 'and the old books stay up while the new search runs')
  assert.match(page, /catalogueRun\.current\+\+\n    setRecommendations\(null\)/, 'Clear also drops an answer still in flight')
  assert.match(page, /setCatalogue\(found\)[\s\S]{0,400}saveCatalogueRow\(found\)/, 'the answer is stored by adding its row, never by writing the picks back')
  assert.match(page, /const next = addCatalogueRow\(sessionStorage\.getItem\(discoverKey\), found, prompt\)/, 'it merges into what the reader has already stored')
  // One row, one heading, and the AI heading is gone for good.
  assert.match(page, /rowKey="search" title="Books matching your search"/, 'one heading with no subtitle')
  assert.doesNotMatch(page, /From your AI request/, 'the old AI heading and its quoted line are gone')
  assert.doesNotMatch(page, /In the catalogue|By title or author/, 'no second row and no explanatory line')
  assert.match(page, /const searchBooks = mergeSearchRow\(catalogue, recommendations\)/, 'one merged list: catalogue first, picks after')
  assert.match(page, /\n\s+\{searchCards\.length > 0 && \(/, 'stays up while the next search runs, hidden when empty')
  assert.match(page, /searchCards\.length === 0 && \(/, 'the "no matches" card only when the row is empty too')
  assert.match(page, /badge: findInLibrary\(b\.id, b\.title, b\.author\) \? "In library"/, 'a book already on a shelf says so')
  // The controls on the merged row all still do their job.
  assert.match(page, /onClick=\{handleShowMore\}/, 'Show me more still adds picks')
  assert.match(page, /onClick=\{\(\) => handleClearHistory\(\)\}/, 'Clear still clears the search')
  assert.match(page, /const pick = \(recommendations \|\| \[\]\)\.find/, 'a pick opens with its reason')
  assert.match(page, /if \(match\) openCandidate\(match\)/, 'a catalogue match opens as itself')
  assert.match(page, /setRecommendations\(recs\.length \? recs : null\); setCatalogue\(matches\.length \? matches : null\)/, 'the x removes the book from both lists')
  // The AI pipeline itself is untouched: the same call, the same arguments.
  assert.match(page, /getAIBookRecommendations\(await aiToken\(\), asked, \[\], ASK_AI_COUNT\)/)
  assert.equal((page.match(/getAIBookRecommendations\(/g) || []).length, 2, 'only the search and the existing Show me more call it')
})

test('a failed lookup is never remembered as an empty catalogue', () => {
  const action = fs.readFileSync('app/actions/catalogue-matches.ts', 'utf8')
  const cacheWrite = action.indexOf('cache.set(key')
  const catchReturn = action.indexOf('return []\n  }')
  assert.ok(catchReturn > 0 && catchReturn < cacheWrite, 'a failure returns before anything is cached')
  assert.match(action, /ttl: books\.length \? TTL_MS : EMPTY_TTL_MS/, 'a real answer is held long, a genuine no-match briefly')
  assert.match(action, /const EMPTY_TTL_MS = 5 \* 60 \* 1000/)
})

// A reader can act on the picks before the catalogue answers: remove one, ask for more, or clear. The answer must never
// put the list it started with back, and must never drop what the reader added.
const picks = ['a', 'b', 'c'].map(t => ({ id: t, title: t, author: 'X', cover: '' }))
const stored = (recs, cat = null) => JSON.stringify({ prompt: 'The Reluctant Spy', recommendations: recs, catalogue: cat, savedAt: 1 })
const goodman = { id: 'ol:/works/OL38011661W', title: 'A Reluctant Spy', author: 'David Goodman', cover: '' }

test('a pick removed before the catalogue answers stays removed', () => {
  const kept = [picks[0], picks[2]]  // the reader removed b
  const next = addCatalogueRow(stored(kept), [goodman], 'The Reluctant Spy')
  assert.deepEqual(next.recommendations.map(b => b.id), ['a', 'c'], 'the removal is not undone')
  assert.deepEqual(next.catalogue.map(b => b.id), ['ol:/works/OL38011661W'], 'and the catalogue row is added')
  assert.equal(next.prompt, 'The Reluctant Spy', 'the stored words are kept')
})

test('picks added by Show me more before the catalogue answers are kept', () => {
  const more = [...picks, { id: 'd', title: 'd', author: 'Y', cover: '' }]
  const next = addCatalogueRow(stored(more), [goodman], 'The Reluctant Spy')
  assert.deepEqual(next.recommendations.map(b => b.id), ['a', 'b', 'c', 'd'], 'the extra picks survive')
  assert.ok(next.catalogue.length === 1)
})

test('with nothing stored the catalogue row still shows, and an empty answer is not stored at all', () => {
  const alone = addCatalogueRow(null, [goodman], 'The Reluctant Spy')
  assert.equal(alone.recommendations, null, 'no picks to keep')
  assert.equal(alone.catalogue.length, 1, 'the row survives on its own')
  assert.equal(alone.prompt, 'The Reluctant Spy', 'the words typed are kept')
  assert.equal(addCatalogueRow(null, [], 'The Reluctant Spy'), null, 'nothing to store means the key goes')
  assert.equal(addCatalogueRow('not json', [], 'x'), null, 'a broken stored session does not throw')
})
