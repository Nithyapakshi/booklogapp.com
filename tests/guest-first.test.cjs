// Find a book first (22 Dec 2026): guest search, save request, safe resume after sign-in, name after the save.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const read = f => fs.readFileSync(f, 'utf8')
const load = (file, req = () => ({})) => { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: 'commonjs', target: 'es2020', jsx: ts.JsxEmit.React } }).outputText)(req, mod, mod.exports); return mod.exports }
const g = load('lib/guest-save.ts')
const helper = load('lib/public-share-path.ts')
const auth = load('lib/auth-return.ts', () => helper)
const nonce = 'abcdefghijklmnopqrstuvwx'
const book = { id: 'g1', title: 'Jane Eyre', author: 'Charlotte Brontë', cover: 'https://books.google.com/x.jpg' }
const T = 1_800_000_000_000

test('only the exact find-a-book-first return survives sign-in', () => {
  assert.equal(auth.safeAuthReturn(`/home/find?resume=${nonce}`), `/home/find?resume=${nonce}`)
  for (const bad of [`/home/find?resume=${nonce}&x=1`, `/home/find?resume=short`, `/home/find?q=x`, `//evil.com/home/find?resume=${nonce}`, `/home/find?resume=${nonce}\n`, `https://evil.com/home/find?resume=${nonce}`, '/home/find'])
    assert.equal(auth.safeAuthReturn(bad), '/books', bad)
  assert.equal(g.guestNonceFromReturn(`/home/find?resume=${nonce}`), nonce)
  assert.equal(g.guestNonceFromReturn(`/home/find?resume=${nonce}&a=b`), null)
  assert.equal(g.isGuestReturn('/books'), false)
})

test('a stored request is used only when well formed and unexpired', () => {
  const ok = g.parseGuestSave({ nonce, book, createdAt: T }, T + 1000)
  assert.equal(ok.book.title, 'Jane Eyre')
  assert.equal(g.parseGuestSave({ nonce, book, createdAt: T }, T + g.GUEST_SAVE_TTL_MS), null, 'expired')
  assert.equal(g.parseGuestSave({ nonce: 'x', book, createdAt: T }, T), null, 'bad nonce')
  assert.equal(g.parseGuestSave({ nonce, book: { ...book, title: '' }, createdAt: T }, T), null, 'no title')
  assert.equal(g.parseGuestSave({ nonce, book: { ...book, cover: 'javascript:alert(1)' }, createdAt: T }, T).book.cover, '', 'unsafe cover dropped')
  assert.equal(g.parseGuestSave({ nonce, book, createdAt: T + 10 * 60 * 1000 }, T), null, 'from the future')
  assert.equal(g.parseGuestSave('nonsense', T), null)
})

test('the save finishes only for the matching request, a fresh sign-in and the same email', () => {
  const save = g.parseGuestSave({ nonce, book, createdAt: T, email: 'Maya@Example.com' }, T)
  const fresh = { email: 'maya@example.com', last_sign_in_at: new Date(T + 60_000).toISOString() }
  assert.equal(g.matchGuestSave(save, nonce, fresh, T + 90_000), true)
  assert.equal(g.matchGuestSave(save, 'zzzzzzzzzzzzzzzzzzzzzzzz', fresh, T + 90_000), false, 'other request')
  assert.equal(g.matchGuestSave(save, nonce, null, T + 90_000), false, 'signed out')
  assert.equal(g.matchGuestSave(save, nonce, { ...fresh, email: 'other@example.com' }, T + 90_000), false, 'wrong account')
  assert.equal(g.matchGuestSave(save, nonce, { ...fresh, last_sign_in_at: new Date(T - 3600_000).toISOString() }, T + 90_000), false, 'account already open before the tap')
  assert.equal(g.matchGuestSave(save, nonce, fresh, T + g.GUEST_SAVE_TTL_MS), false, 'stale request')
  const google = g.parseGuestSave({ nonce, book, createdAt: T }, T)
  assert.equal(g.matchGuestSave(google, nonce, { email: 'anyone@gmail.com', last_sign_in_at: new Date(T + 5000).toISOString() }, T + 6000), true, 'Google: no email typed, fresh sign-in')
})

test('find page: search on submit only, distinct no-results and failure, saves once to Want to Read', () => {
  const s = read('components/guest-find.tsx')
  assert.match(s, /searchGuestBooks\(q\)/)
  assert.doesNotMatch(s, /useDebounce/, 'no search while typing')
  assert.match(s, /No books found for/)
  assert.match(s, /Search is not working right now/)
  assert.match(s, /"queued", \{ skipPrompts: true \}/)
  assert.match(s, /matchGuestSave\(request, nonce, user\)/)
  assert.match(s, /lock\.current/)
  assert.match(s, /writeGuestSave\(null\)/)
  assert.match(s, /You are signed in[\s\S]*This book is not saved yet/)
  assert.match(s, /You are signed in, but the book was not saved/)
  assert.match(s, /is in your library/, 'an owned book says so in plain words')
  assert.doesNotMatch(s, /Already on your shelf/, 'the old owned-book wording is gone')
  // A plain anchor, not a Link: a same-route Link to /home/find with only a query change is a router
  // no-op in this app, which is what made "Find another book" dead on the saved card (28 Dec).
  assert.match(s, /<a href="\/home\/find"[^>]*>Find another book<\/a>/)
  assert.doesNotMatch(s, /<Link href="\/home\/find"/)
  assert.match(s, /welcome=guest/)
  assert.match(read('app/home/find/page.tsx'), /index: false/)
})

test('signup: guest return drops the name row and keeps the book in view; ordinary signup unchanged', () => {
  const s = read('app/signup/page.tsx')
  assert.match(s, /\{!guest && \(\n\s*<div style=\{\{ display: "grid"/)
  assert.match(s, /if \(!firstName\.trim\(\)\) \{\n\s*if \(!guest\) \{/)
  assert.match(s, /guest \? <GuestBookContext nextPath=\{nextPath\} \/> : <SharedBookContext nextPath=\{nextPath\} \/>/)
  assert.match(s, /if \(guest\) rememberGuestEmail\(guestNonce, address\)/)
  assert.match(s, /Google sign-in did not finish\. Nothing was saved\./)
})

test('guest gate: two buttons first, then an email-only code step; normal signup keeps its password', () => {
  const s = read('app/signup/page.tsx')
  assert.match(s, /guest && !emailStep \? \(\n\s*<div data-testid="guest-gate">\n\s*<GoogleSignInButton onError=\{setError\} prominent \/>[\s\S]*?Continue with email/)
  assert.match(s, /\{!guest && <GoogleSignInButton onError=\{setError\} prominent \/>\}/)
  assert.match(s, /\{!guest && <div style=\{\{ marginBottom: "1rem" \}\}>\n\s*<label htmlFor="password"/)
  assert.match(s, /if \(guest\) \{\n\s*try \{[\s\S]*?signInWithOtp\(\{ email: address, options: \{ shouldCreateUser: true, emailRedirectTo: callbackUrl\(nextPath\), data: \{ \.\.\.signupConsentMetadata\(marketingOptIn\)/)
  // The honeypot and the typo check still run before the guest branch.
  const submit = s.slice(s.indexOf('const handleSubmit'), s.indexOf('if (guest) {\n      try'))
  assert.match(submit, /honeypotTripped/)
  assert.match(submit, /suggestEmail\(address\)/)
  assert.match(s, /guest\n\s*\? await supabase\.auth\.signInWithOtp\(\{ email: intent\.email, options: \{ shouldCreateUser: true/)
  assert.match(s, /: await supabase\.auth\.resend\(\{ type: "signup"/)
  assert.match(s, /signUp\(email, password, \{ first_name: firstName/, 'ordinary signup unchanged')
  assert.match(s, /Have a BookLog password\?/)
})

test('auth callback: guest errors keep the book; other callbacks unchanged', () => {
  const s = read('app/auth/callback/page.tsx')
  assert.match(s, /oauthError && isGuestReturn\(guestNext\)/)
  assert.match(s, /google=failed/)
  assert.match(s, /This link did not work here/)
  assert.match(s, /That sign-in link did not work here\. It may have expired/, 'existing message kept for everyone else')
})

test('My Books: guest arrival holds the survey and email card and asks the name once, optional', () => {
  const s = read('app/books/page.tsx')
  assert.match(s, /if \(guestWelcomeRef\.current\) return/)
  assert.match(s, /if \(emailPromptAskedRef\.current\) return\n\s*if \(guestWelcomeRef\.current\) return/)
  const p = read('components/guest-name-prompt.tsx')
  assert.match(p, /What should we call you\?/)
  assert.match(p, /Optional/)
  assert.match(p, /name_prompt: "skipped"/)
  assert.match(p, /from\("profiles"\)\.update\(\{ name: first \}\)/)
  assert.doesNotMatch(p, /role="dialog"/, 'not a pop-up')
  const { namePromptEligible } = load('components/guest-name-prompt.tsx', m => m === 'react' ? { useState: () => [] } : {})
  assert.equal(namePromptEligible({ app_metadata: { provider: 'email' }, user_metadata: { first_name: '' } }), true)
  assert.equal(namePromptEligible({ app_metadata: { provider: 'google' }, user_metadata: {} }), false)
  assert.equal(namePromptEligible({ app_metadata: { provider: 'email' }, user_metadata: { first_name: 'Maya' } }), false)
  assert.equal(namePromptEligible({ app_metadata: { provider: 'email' }, user_metadata: { name_prompt: 'skipped' } }), false)
})

test('login: an emailed code is an extra option; it signs in, or creates the account for a new address; password and Google unchanged', () => {
  const l = read('app/login/page.tsx')
  assert.match(l, /signInWithPassword\(\{\n\s*email,\n\s*password,/)
  assert.match(l, /<GoogleSignInButton onError=\{setError\} \/>/)
  assert.match(l, /<LoginCodeOption initialEmail=\{email\} redirectPath=\{redirectPath\} guestNonce=\{guestNonce\} openFor=\{openCodeFor\} \/>/)
  const c = read('components/login-code.tsx')
  assert.match(c, /shouldCreateUser: true, emailRedirectTo: callbackUrl\(redirectPath\), data: signupSourceMetadata\(readStoredSource\(\)\)/)
  assert.doesNotMatch(c, /shouldCreateUser: false/)
  assert.doesNotMatch(c, /signupConsentMetadata|marketing_opt_in/, 'consent was not asked here, so it is not recorded')
  assert.match(c, /creates your account if you are new/)
  assert.doesNotMatch(c, /has a BookLog account/)
  assert.doesNotMatch(c, /updateUser/)
  assert.match(c, /verifyOtp\(\{ email: sentTo, token, type: "email" \}\)/)
  assert.ok(c.indexOf('if (sendError) { setError(') > 0 && c.indexOf('if (sendError) { setError(') < c.indexOf('setSentTo(to)'), 'a refused send never reaches the code step')
  assert.match(c, /window\.location\.href = redirectPath/)
})

test('unconfirmed password login offers the existing code section without automatically requesting a code', () => {
  const page = read('app/login/page.tsx')
  const code = read('components/login-code.tsx')
  assert.match(page, /code === "email_not_confirmed" \|\| \/email not confirmed\/i\.test\(error\.message\)/)
  assert.match(page, /setConfirmationEmail\(email\)/)
  assert.match(page, /You can also use the confirmation link in your email/)
  assert.match(page, /type="button" aria-controls="login-code" onClick=\{\(\) => \{ setOpenCodeFor\(\{ email: confirmationEmail \}\); setConfirmationEmail\(null\) \}\}/)
  assert.match(code, /if \(!openFor\) return[\s\S]*?setEmail\(openFor.email\)[\s\S]*?setOpen\(true\)/)
  assert.doesNotMatch(code.split('if (!openFor) return')[1].split('[openFor]')[0], /send\(|signInWithOtp/)
  assert.match(page, /Log in with password/)
  assert.match(code, /Verify code and log in/)
})

test('guest search skips the work-level Bronte Story cover and uses the matching Jane Eyre edition', async () => {
  const docs = [
    { key: '/works/OL1095427W', title: 'Jane Eyre', author_name: ['Charlotte Brontë'], first_publish_year: 1847, cover_i: 8235363, editions: { docs: [{ key: '/books/OL37937784M', title: 'Jane Eyre', cover_i: 12752089 }] } },
    { key: '/works/OL28935078W', title: 'Jane Eyre', author_name: ['Charlotte Brontë'], first_publish_year: 2017, cover_i: 15328852, editions: { docs: [{ key: '/books/OL46728455M', title: 'Jane Eyre' }] } },
  ]
  const mod = { exports: {} }
  let fields
  const fetch = async url => {
    const u = new URL(url)
    if (u.hostname === 'www.googleapis.com') return { ok: false, status: 403 }
    fields = u.searchParams.get('fields')
    return { ok: true, json: async () => ({ docs }) }
  }
  new Function('module', 'exports', 'fetch', ts.transpileModule(read('lib/google-books-api.ts'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(mod, mod.exports, fetch)
  const [book] = await mod.exports.searchGuestBooks('Jane Eyre')
  assert.equal(book.id, 'ol:/works/OL1095427W')
  assert.match(book.cover, /\/12752089-M\.jpg$/)
  assert.match(fields, /editions\.cover_i/)
  docs.splice(0, 1)
  docs[0].editions.docs[0] = { key: '/books/OL40903413M', title: 'The Bronte Story', cover_i: 15328852 }
  const [withPlaceholder] = await mod.exports.searchGuestBooks('Jane Eyre')
  assert.equal(withPlaceholder.cover, '')
  const [legacy] = await mod.exports.searchBooks('Jane Eyre')
  assert.match(legacy.cover, /\/15328852-M\.jpg$/, 'existing non-guest fallback is unchanged')
  assert.doesNotMatch(fields, /editions/)
})
