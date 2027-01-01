// One row for a Discover search, 1 Jan 2027: the catalogue's real matches lead, the AI picks follow, and a book that
// lands in both is shown once where the catalogue put it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const load = (file, req) => {
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(req, mod, mod.exports)
  return mod.exports
}
const rows = load('lib/discover-rows.ts', require)
const { mergeSearchRow } = load('lib/discover-search-row.ts', (id) => (String(id).indexOf('discover-rows') > -1 ? rows : require(id)))

const b = (title, author, id = title) => ({ id, title, author, cover: '' })
// The real search that started this: five catalogue matches for "The Reluctant Spy", then the model's picks.
const kiriakou = b('The Reluctant Spy', 'John Kiriakou')
const caldwell = b('A Reluctant Spy', 'Miller Caldwell')
const goodman = b('A Reluctant Spy', 'David Goodman')
const catalogue = [kiriakou, caldwell, goodman]
const picks = [b('A Perfect Spy', 'John le Carré'), b('The Bourne Identity', 'Robert Ludlum')]

test('the catalogue matches lead and the AI picks follow in the same row', () => {
  const got = mergeSearchRow(catalogue, picks).map(x => `${x.title} | ${x.author}`)
  assert.deepEqual(got, [
    'The Reluctant Spy | John Kiriakou',
    'A Reluctant Spy | Miller Caldwell',
    'A Reluctant Spy | David Goodman',
    'A Perfect Spy | John le Carré',
    'The Bourne Identity | Robert Ludlum',
  ])
})

test('a book in both lists shows once, in the catalogue position', () => {
  const again = b('The Reluctant Spy', 'John Kiriakou', 'google-copy')
  const got = mergeSearchRow(catalogue, [again, ...picks])
  assert.equal(got.length, 5, 'one card for the book that appears twice')
  assert.equal(got[0].id, kiriakou.id, 'and it keeps the catalogue card, not the pick')
})

test('an article or a subtitle does not slip a duplicate through', () => {
  const got = mergeSearchRow([b('The Reluctant Spy', 'John Kiriakou')], [b('Reluctant Spy: My Secret Life in the CIA', 'John Kiriakou', 'other')])
  assert.equal(got.length, 1, 'the same book by the same author is one card')
})

test('one list alone still fills the row, and no search leaves it empty', () => {
  assert.deepEqual(mergeSearchRow(null, picks).length, 2, 'picks alone')
  assert.deepEqual(mergeSearchRow(catalogue, null).length, 3, 'catalogue alone')
  assert.deepEqual(mergeSearchRow(null, null), [], 'nothing searched, nothing shown')
  assert.deepEqual(mergeSearchRow([], []), [], 'an empty answer shows no row at all')
})

// The row fills in two steps: picks first, then the catalogue matches inserted in front of them. Scroll snapping
// re-snaps to the card already in view, so the new matches landed off-screen to the left (measured 580px on a 390px
// phone). The row goes back to its start when the matches land, but never over the reader's own hand, and never for an
// answer that has nothing to show.
test('the row returns to its start when matches land, and only then', () => {
  const carousel = fs.readFileSync('components/discover-carousel.tsx', 'utf8')
  assert.match(carousel, /resetToken\?: string \| number/, 'a token for a new search')
  assert.match(carousel, /revealToken\?: string \| number/, 'and one for matches landing in front of the picks')
  assert.match(carousel, /useEffect\(\(\) => \{\n\s+const el = ref\.current\n\s+if \(el\) el\.scrollLeft = 0\n\s+touched\.current = false\n\s+\}, \[resetToken\]\)/, 'a new search always starts the row over')
  assert.match(carousel, /if \(el && !touched\.current\) el\.scrollLeft = 0\n\s+\}, \[revealToken\]\)/, 'matches landing start it over only if the reader has not taken hold')
  // What counts as taking hold: a finger, a wheel, a key, or the desktop arrows.
  assert.match(carousel, /addEventListener\("pointerdown", mark/, 'a touch or a click on the row')
  assert.match(carousel, /addEventListener\("wheel", mark/, 'a wheel')
  assert.match(carousel, /addEventListener\("keydown", mark/, 'a key')
  assert.match(carousel, /const scrollBy = \(dir: number\) => \{ touched\.current = true;/, 'and the arrow buttons')
  const page = fs.readFileSync('app/books/page.tsx', 'utf8')
  assert.match(page, /resetToken=\{searchRowSeq\} revealToken=\{matchRowSeq\}/, 'the search row is given both')
  assert.equal((page.match(/setSearchRowSeq\(n => n \+ 1\)/g) || []).length, 1, 'the new-search token moves once, on a new search')
  assert.match(page, /if \(found\.length\) setMatchRowSeq\(n => n \+ 1\)/, 'an empty answer has nothing to show, so the row stays put')
  assert.doesNotMatch(page, /handleShowMore = async[\s\S]{0,900}(setSearchRowSeq|setMatchRowSeq)/, 'Show me more leaves the scroll position alone')
  assert.doesNotMatch(page, /onDismiss=\{\(b\) => \{[\s\S]{0,700}(setSearchRowSeq|setMatchRowSeq)/, 'dismissing a card leaves it alone')
  assert.doesNotMatch(carousel, /onClick=\{\(\) => setAll[\s\S]{0,200}scrollLeft/, 'expanding the row does not reset it')
})

test('the search row is one row the reader swipes, never a grid', () => {
  const carousel = fs.readFileSync('components/discover-carousel.tsx', 'utf8')
  const page = fs.readFileSync('app/books/page.tsx', 'utf8')
  assert.match(carousel, /expandable\?: boolean/, 'a row can be told not to expand')
  assert.match(carousel, /\{expandable && <button type="button" style=\{link\} onClick=\{\(\) => setAll/, 'no See all on a row that cannot expand')
  assert.match(carousel, /style=\{all && expandable\n\s+\? \{ display: "flex", flexWrap: "wrap", gap: 12 \}/, 'and nothing can put it into the wrapping grid')
  assert.match(page, /books=\{searchCards\} mobile=\{!desktop\} expandable=\{false\}/, 'the search row is that row')
  assert.match(page, /<button type="button" style=\{linkBtn\} onClick=\{\(handleShowMore|onClick=\{handleShowMore\}/, 'Show me more stays')
  assert.match(page, /onClick=\{\(\) => handleClearHistory\(\)\}>Clear<\/button>/, 'and Clear stays')
})
