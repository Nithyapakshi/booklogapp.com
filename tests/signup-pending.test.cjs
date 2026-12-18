const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const book = '/s/22222222-2222-4222-8222-222222222222?save=1';
const other = '/s/33333333-3333-4333-8333-333333333333?save=1';
const synthetic = 'reader@synthetic.invalid';

test('only an unexpired pending signup on the same sanitized intent resumes', async () => {
  const { makePendingSignup, matchingPendingSignup, PENDING_SIGNUP_TTL_MS } = await import('../lib/signup-pending.mjs');
  const waiting = makePendingSignup(synthetic, book, 1000);
  assert.deepEqual(matchingPendingSignup(JSON.parse(JSON.stringify(waiting)), book, 1050), waiting);
  assert.equal(matchingPendingSignup(waiting, other, 1050), null);
  assert.equal(matchingPendingSignup(waiting, '/books', 1050), null);
  assert.equal(matchingPendingSignup(waiting, book, 1000 + PENDING_SIGNUP_TTL_MS), null);
  assert.equal(matchingPendingSignup({email: synthetic}, book, 1050), null);
  assert.equal(matchingPendingSignup({...waiting, expiresAt: Infinity}, book, 1050), null);
  assert.equal(matchingPendingSignup({...waiting, expiresAt: 1050 + PENDING_SIGNUP_TTL_MS + 1}, book, 1050), null);
  assert.equal(matchingPendingSignup({...waiting, email: 'not-an-email'}, book, 1050), null);
});

test('generic callbacks and unrelated logins never consume the tab pending signup', () => {
 for (const entry of ['app/auth/callback/page.tsx', 'app/login/page.tsx', 'app/forgot-password/page.tsx', 'app/reset-password/page.tsx']) {
   const source = fs.readFileSync(entry, 'utf8');
   assert.doesNotMatch(source, /signup-pending|PENDING_SIGNUP_KEY|booklog\.signup\.pending|sessionStorage\.clear/);
 }
});

test('OTP sign-in does not wait for redundant writes and the public recovery link uses the established reset route', () => {
 const source = fs.readFileSync('app/signup/page.tsx','utf8');
 const verify = source.slice(source.indexOf('const handleVerify'), source.indexOf('const handleResend'));
 assert.doesNotMatch(verify, /firstName|updateUser|\.from\(/);
 assert.match(verify, /router\.push\(intent\.next\)/);
 assert.match(source, /href="\/forgot-password" style=\{\{ textDecoration: "underline" \}\}>reset your password/);
 const recovery = fs.readFileSync('app/forgot-password/page.tsx','utf8');
 assert.match(recovery, /window\.location\.origin}\/reset-password/);
});
