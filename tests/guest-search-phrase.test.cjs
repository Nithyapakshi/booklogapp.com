// Guest Find-a-book, 29 Dec 2026: a description typed into the title/author box is answered by Ask AI for a
// signed-out visitor, and a title-shaped miss keeps the plain "check the spelling" note.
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

test('the find page asks AI for a description, signed out, and keeps the plain note for a title', () => {
  const s = read('components/guest-find.tsx')
  assert.match(s, /import \{ readsLikePhrase \} from "@\/lib\/search-intent"/)
  assert.match(s, /if \(!user && readsLikePhrase\(q\)\)/, 'only a signed-out description goes to Ask AI')
  assert.match(s, /getGuestAIBookRecommendations\(device, q\)/)
  assert.match(s, /guestDeviceId\(\)/)
  assert.match(s, /No books found for/, 'the no-results message is still there')
  assert.match(s, /Check the spelling, or try the author\./, 'a title miss still gets the spelling hint')
  assert.match(s, /Sign in only when you want to save one\./, 'saving is what needs an account')
  // 30 Dec launch fixes: five free searches, no dead wall, and Google's own results instead of a false zero.
  // 30 Dec, owner's wording: a used allowance is one short tappable line, with the books still shown below.
  assert.match(s, /Create a free account to search more books<\/Link>/, 'the used allowance is one short link, not a paragraph')
  assert.doesNotMatch(s, /Create a free account to keep searching/, 'the long allowance sentence is gone')
  // 30 Dec, owner's wording: a signed-in miss points at Discover and carries the typed words instead of dead-ending.
  assert.match(s, /Search more books with AI<\/Link>/, 'a signed-in miss offers one link to Ask AI')
  assert.match(s, /\/books\?section=discover&ask=\$\{encodeURIComponent\(q\)\}/, 'the link carries the typed words')
  assert.doesNotMatch(s, /Ask AI on your shelf for a description like this\./, 'the old shelf line is gone')
  assert.equal((s.match(/getGuestAIBookRecommendations\(device, q\)/g) || []).length, 1, 'one AI call per search, no automatic retry')
  assert.match(s, /return fallBack\(left === 0\)/, 'a failure goes to the catalogue, worded for a used allowance')
  assert.match(s, /Try AI suggestions again/, 'the reader can ask again by hand')
  assert.match(s, /const AI_WAIT_MS = 30_000/)
  assert.match(s, /e\.message === "timed out"\) \{ if \(active\) fallBack\(false\); return \}/, 'a timeout goes straight to the catalogue, without waiting on a second server action')
  assert.match(s, /if \(found\.length\) \{[^\n]*\}\n(\s*\/\/.*\n)*\s*return fallBack\(false\)/, 'an empty answer goes to the catalogue, not to "no books found"')
  assert.match(s, /const found = await searchBooksRaw\(q, undefined, true\)/, 'the fallback keeps Google relevance order, not the title rule')
  assert.doesNotMatch(s, /closestBooks/, 'the single-word literal fallback is gone')
  assert.match(s, /AI suggestions did not load just now\./)
  assert.match(s, /This can take up to 30 seconds\./)
  assert.doesNotMatch(s, /Ask AI suggests/, 'no product name on the guest results heading')
  assert.doesNotMatch(s, /Ask AI for ideas/, 'the rejected pointer is gone')
  assert.doesNotMatch(s, /useDebounce/, 'still no search while typing')
})
