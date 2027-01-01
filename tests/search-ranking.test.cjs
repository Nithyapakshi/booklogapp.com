// Search ranking, 1 Jan 2027: "The Reluctant Spy" hid "A Reluctant Spy". A leading article never decides a match, and
// an exact match leads the list instead of emptying it.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const mod = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('lib/google-books-api.ts', 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), mod, mod.exports)
const b = (id, title, author, extra = {}) => ({ id, title, author, cover: 'c', ...extra })
const ids = (q, books) => mod.exports.rankSearchResults(q, books).map(x => x.id)
const goodman = b('goodman', 'A Reluctant Spy', 'David Goodman', { publishedYear: 2024 })
const kiriakou = b('kiriakou', "The Reluctant Spy: My Secret Life in the CIA's War on Terror", 'John Kiriakou', { publishedYear: 2010 })
const wickstrom = b('wickstrom', 'Reluctant Spy', 'Lois June Wickstrom')
const cooking = b('cooking', 'Cooking in Paris', 'Other')

test('The Reluctant Spy: the typed title first, A Reluctant Spy second', () => {
  assert.deepEqual(ids('The Reluctant Spy', [goodman, cooking, kiriakou]), ['kiriakou', 'goodman'])
  assert.deepEqual(ids('reluctant spy', [goodman, kiriakou, wickstrom]), ['wickstrom', 'goodman', 'kiriakou'])
  assert.deepEqual(ids('reluctant spy goodman', [kiriakou, goodman]), ['goodman'])
  assert.deepEqual(ids('The Reluctant Spy David Goodman', [kiriakou, goodman]), ['goodman'])
})
test('a leading article is ignored on both sides, when no title matches as typed', () => {
  assert.deepEqual(ids('The Reluctant Spy', [goodman]), ['goodman'])
  assert.deepEqual(ids('Hobbit', [b('h', 'The Hobbit', 'Tolkien')]), ['h'])
  assert.deepEqual(ids('An American Tragedy', [b('t', 'American Tragedy', 'Dreiser')]), ['t'])
  assert.deepEqual(ids('A', [b('a', 'A', 'Andy Warhol')]), ['a'])
  assert.deepEqual(ids('The', [b('the', 'The', 'X')]), ['the'])
})
test('an exact title leads and other strong matches follow, five at most', () => {
  const dune = ['Dune Messiah', 'Children of Dune', 'God Emperor of Dune', 'Heretics of Dune', 'Chapterhouse: Dune'].map((t, i) => b('d' + i, t, 'Frank Herbert'))
  const r = ids('Dune', [dune[0], b('dune', 'Dune', 'Frank Herbert'), ...dune.slice(1), cooking])
  assert.deepEqual(r, ['dune', 'd0', 'd1', 'd2', 'd3'])
})
test('translations, workbooks and books about the match stay out', () => {
  const r = ids('Dune', [b('dune', 'Dune', 'Frank Herbert'), b('ta', 'Dune (Tamil)', 'Frank Herbert'), b('wb', 'The Dune Workbook', 'X'), b('su', 'Summary of Dune', 'Y'), b('ab', "Frank Herbert and Dune", 'Z')])
  assert.deepEqual(r, ['dune'])
  assert.ok(ids('Dune workbook', [b('wb', 'The Dune Workbook', 'X')]).includes('wb'), 'a reader who types workbook still finds it')
})
test('short titles match whole words only', () => {
  assert.deepEqual(ids('It', [b('it', 'It', 'Stephen King'), b('italy', 'Italy by Train', 'X')]), ['it'])
  assert.deepEqual(ids('The Stand', [b('stand', 'The Stand', 'Stephen King'), b('by', 'Stand by Me', 'X')]), ['stand'])
})
test('an exact author leads and co-written books follow, never a biography', () => {
  const r = ids('Stephen King', [b('bio', 'Stephen King', 'A Writer'), b('co', 'The Talisman', 'Stephen King, Peter Straub'), b('it', 'It', 'Stephen King'), b('about', 'Stephen King: A Companion', 'B Writer')])
  assert.deepEqual(r, ['it', 'co'])
})
test('the same book with and without its article shows once', () => {
  assert.deepEqual(ids('The Hobbit', [b('no', 'Hobbit', 'Tolkien'), b('yes', 'The Hobbit', 'Tolkien')]), ['yes'])
})
test('with both catalogues busy with the same title, the swapped article ranks above the missing one', () => {
  assert.deepEqual(ids('The Reluctant Spy', [kiriakou, b('fraser', 'Reluctant Spy', 'Arianna Fraser'), goodman]), ['kiriakou', 'goodman', 'fraser'])
})
test('the Open Library fallback also asks without the leading article, typed results first', async () => {
  const asked = []
  const doc = (key, title, author) => ({ key, title, author_name: [author] })
  const fetch = async url => {
    if (String(url).includes('googleapis')) return { ok: false, status: 503 }
    const q = new URL(url).searchParams.get('q'); asked.push(q)
    const typed = [doc('/works/1', 'The Reluctant Spy', 'John Kiriakou')]
    return { ok: true, json: async () => ({ docs: /^the /i.test(q) ? typed : [doc('/works/2', 'A Reluctant Spy', 'David Goodman'), ...typed] }) }
  }
  const m = { exports: {} }
  new Function('require', 'module', 'exports', 'fetch', 'process', ts.transpileModule(fs.readFileSync('lib/google-books-api.ts', 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), m, m.exports, fetch, { env: {} })
  assert.deepEqual((await m.exports.searchGuestBooks('The Reluctant Spy')).map(x => x.author), ['John Kiriakou', 'David Goodman'])
  assert.deepEqual(asked, ['The Reluctant Spy', 'Reluctant Spy'])
  asked.length = 0
  await m.exports.searchGuestBooks('Dune')
  assert.deepEqual(asked, ['Dune'], 'no second request without an article')
})
test('journals, trackers, bundles and bracketed series names stay out (seen on preview, 1 Jan)', () => {
  assert.deepEqual(ids('Atomic Habits', [b('ok', 'Atomic Habits', 'James Clear'), b('j', 'Atomic Habits Journal', 'X'), b('d', 'Atomic Habits Daily Journal', 'Y'), b('t', 'Atomic Habits Tracker', 'Z')]), ['ok'])
  assert.deepEqual(ids('The Midnight Library', [b('ok', 'The Midnight Library', 'Matt Haig'), b('set', 'The Thursday Murder Club / The Midnight Library / Hamnet', 'Richard Osman, Matt Haig'), b('series', 'Liar (Midnight Library)', 'Damien Graves')]), ['ok'])
  assert.deepEqual(ids('The Notebook', [b('n', 'The Notebook', 'Nicholas Sparks')]), ['n'])
})
test('same title but for the article, different authors: up to three are shown, five books at most', () => {
  const caldwell = b('caldwell', 'A Reluctant Spy', 'Miller Caldwell', { publishedYear: 2019 })
  assert.deepEqual(ids('The Reluctant Spy', [kiriakou, caldwell, wickstrom, goodman]), ['kiriakou', 'caldwell', 'goodman', 'wickstrom'])
  const same = n => b('s' + n, 'A Home', ['Toni Morrison', 'Marilynne Robinson', 'Harlan Coben', 'Bill Bryson'][n])
  assert.deepEqual(ids('The Home', [same(0), same(1)]), ['s0', 's1'])
  assert.deepEqual(ids('The Home', [same(0), same(1), same(2)]), ['s0', 's1', 's2'])
  const more = [b('x', 'The Home Fire', 'Kamila Shamsie'), b('y', 'The Home Body', 'Rupi Kaur'), b('z', 'The Home Front', 'A B')]
  assert.deepEqual(ids('The Home', [same(0), same(1), same(2), same(3), ...more]), ['s0', 's1', 's2', 'x', 'y'])
})
test('a title exactly as typed still shows one book, so copycats stay out', () => {
  assert.deepEqual(ids('Atomic Habits', [b('ok', 'Atomic Habits', 'James Clear'), b('copy', 'Atomic Habits', 'R.H Rizvi', { description: 'd', publishedYear: 2026 })]), ['ok'])
})
test('one author spelled several ways, editions and summaries never count as different books', () => {
  const t = 'A Hobbit'
  assert.deepEqual(ids('The Hobbit', [b('a', t, 'J.R.R. Tolkien'), b('b', t, 'Tolkien'), b('c', t, 'John Ronald Reuel Tolkien, Alan Lee'), b('d', t, 'Unknown Author')]), ['a'])
  assert.deepEqual(ids('The Habit', [b('ok', 'A Habit', 'James Clear'), b('s', 'A Habit: Summary', 'Quick Reads'), b('n', 'A Habit', 'SparkNotes'), b('c', 'A Habit: Lessons from James Clear', 'Some One')]), ['ok'])
  assert.deepEqual(ids('The Home', [b('m', 'A Home', 'Toni Morrison'), b('old', 'A Home', 'Harlan Coben', { publishedYear: 1990 }), b('new', 'A Home', 'Harlan Coben', { publishedYear: 2016 })]), ['m', 'new'])
})
test('the lead book stays first when its newer edition sits further down the list', () => {
  assert.deepEqual(ids('The Home', [b('old', 'A Home', 'Toni Morrison', { publishedYear: 2000 }), b('o', 'A Home', 'Harlan Coben'), b('new', 'A Home', 'Toni Morrison', { publishedYear: 2012 })]), ['new', 'o'])
})
