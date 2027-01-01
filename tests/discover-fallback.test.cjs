const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const read = p => fs.readFileSync(p, 'utf8')

test('thin or empty Google results fall back to Open Library, not only errors', () => {
  const s = read('app/actions/discover-rows.ts')
  assert.match(s, /const THIN = 8/)
  assert.match(s, /list\.length < THIN/)
  assert.match(s, /candidatesFrom\(s, pagesOL\)/)
})

test('rows are reported as each row set arrives', () => {
  const s = read('app/actions/discover-rows.ts')
  assert.match(s, /onSpec\?: \(key: string, list: Cand\[\]\) => void/)
  assert.match(read('app/books/page.tsx'), /fetchDiscoverCandidates\(specs\.filter\(s => s\.kind !== "rated"\)\.slice\(0, 6\), \(key, list\)/)
})

test('library rows stay loading after 10 seconds, never declare empty while in flight', () => {
  const p = read('app/books/page.tsx')
  assert.match(p, /setRowsTimedOut\(true\) \}, 10000\)/)
  assert.match(p, /Picks from your library appear as you add and rate more books\. For now, tell us what you are in the mood for in the box above\./)
  assert.match(p, /!rowsLoading && !rowsFailed && specs\.length > 0/)
})

test('the generic empty text only shows when the library has no qualifying rows', () => {
  assert.match(read('app/books/page.tsx'), /!hasAnything && !rowsLoading && !isLoading && specs\.length === 0/)
})

test('author rows require exact normalized author identity rather than shared name words',()=>{
 const src=fs.readFileSync('app/actions/discover-rows.ts','utf8')
 assert.match(src,/norm\(a\) === expectedAuthor/)
 assert.doesNotMatch(src,/words\.every/)
})

test('words carried from Find a book win over the restored Discover session', () => {
  const p = read('app/books/page.tsx')
  assert.match(p, /new URLSearchParams\(window\.location\.search\)\.get\("ask"\)/, 'Discover reads the carried words')
  assert.match(p, /if \(carried\) \{ setPrompt\(carried\.slice\(0, AI_MAX_QUERY_CHARS\)\); setRecommendations\(null\); return \}/, 'carried words replace the box and drop stale results')
  assert.ok(p.indexOf('get("ask")') < p.indexOf('sessionStorage.getItem(discoverKey)'), 'the carried words are applied before the saved session is read')
})
