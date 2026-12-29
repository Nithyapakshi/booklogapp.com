// Guest Find-a-book dead end (29 Dec 2026): a description typed into the title/author box used to end at
// "No books found". It now offers the route onward to Ask AI, and a title-shaped miss keeps the plain note.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const read = f => fs.readFileSync(f, 'utf8')
const load = (file) => { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), mod, mod.exports); return mod.exports }
const { readsLikePhrase } = load('lib/search-intent.ts')

test('a description of a book reads like a phrase', () => {
  for (const q of [
    'books about lighthouses and the sea',
    'Books about lighthouses and sea',
    'dark literary fiction',
    'something with a slow burn and a big twist',
    'novels like Elena Ferrante',
    'I want a book that feels like autumn',
    'recommend a story set in a lighthouse',
  ]) assert.equal(readsLikePhrase(q), true, q)
})

test('a title or an author does not', () => {
  for (const q of [
    'Jane Eyre',
    'Frankenstein',
    'The Light Between Oceans',
    'the light between oceans',
    'Moby Dick',
    'Charlotte Brontë',
    'lighthouse',
    'The Lighthouse',
    '100 Years of Solitude',
    '',
    '   ',
  ]) assert.equal(readsLikePhrase(q), false, q)
})

test('the find page offers Ask AI on a description and keeps the plain note for a title', () => {
  const s = read('components/guest-find.tsx')
  assert.match(s, /import \{ readsLikePhrase \} from "@\/lib\/search-intent"/)
  assert.match(s, /readsLikePhrase\(q\)/, 'the empty state branches on the phrase test')
  assert.match(s, /Ask AI for ideas/)
  assert.match(s, /\/signup\?next=%2Fbooks/, 'a signed-out reader is offered a free sign-up first')
  assert.match(s, /user \? "\/books" : "\/signup\?next=%2Fbooks"/, 'a signed-in reader goes straight to Ask AI')
  assert.match(s, /No books found for/, 'the no-results message is still there')
  assert.match(s, /Check the spelling, or try the author\./, 'a title miss still gets the spelling hint')
  assert.doesNotMatch(s, /useDebounce/, 'still no search while typing')
})
