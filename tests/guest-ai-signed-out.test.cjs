// Signed-out Ask AI (29 Dec 2026). The owner's decision supersedes the 29 Nov rule that Ask AI needs a sign-in.
// These tests hold the bounds that keep it cheap: the input cap, one retry, five books, and a small per-device
// daily cap checked in the database before any model call.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const read = f => fs.readFileSync(f, 'utf8')
const load = (file) => { const mod = { exports: {} }; new Function('require', 'module', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(() => ({}), mod, mod.exports); return mod.exports }

const guest = load('lib/guest-ai.ts')
const bounds = load('lib/ai-bounds.ts')
const action = read('app/actions/ai-recommendations.ts')
const sql = read('supabase/migrations/20261229_guest_ai.sql')

test('the input cap is the same 1000 characters signed in and signed out', () => {
  assert.equal(bounds.AI_MAX_QUERY_CHARS, 1000)
  assert.equal(bounds.checkQuery('x'.repeat(1000)), 'x'.repeat(1000))
  assert.equal(bounds.checkQuery('x'.repeat(1001)), null, 'over the cap is refused, never truncated')
  assert.equal(bounds.checkQuery('   '), null)
  assert.match(action, /getGuestAIBookRecommendations[\s\S]{0,400}checkQuery\(query\)/, 'the guest path checks the cap first')
})

test('one retry, and a fixed five books for a guest', () => {
  assert.equal(bounds.AI_MAX_RETRIES, 1)
  assert.match(action, /new Anthropic\(\{ apiKey: process\.env\.ANTHROPIC_API_KEY, maxRetries: AI_MAX_RETRIES \}\)/)
  assert.match(action, /return await recommendBooks\(request, 5, \[\]\)/, 'a guest request is always five books, no exclude list')
})

test('the per-device cap is checked before the model, and fails closed', () => {
  const guestFn = action.slice(action.indexOf('export async function getGuestAIBookRecommendations'))
  assert.ok(guestFn.indexOf('guestAllowedToAsk(device)') < guestFn.indexOf('recommendBooks('), 'cap check runs before the model call')
  assert.match(action, /async function guestAllowedToAsk\(device: string\): Promise<boolean> \{[\s\S]*?if \(!db\) return false/)
  assert.match(action, /if \(error\) \{[\s\S]*?return false/, 'a database error refuses the call')
  assert.match(action, /db\.rpc\("guest_ai_allow", \{ p_device: device \}\)/)
  assert.match(action, /db\.rpc\("guest_ai_left", \{ p_device: device \}\)/)
  assert.equal(bounds.GUEST_AI_MAX_CALLS, 3)
})

test('a device id is 32 hex characters, and the browser keeps one', () => {
  assert.equal(guest.isDeviceId('a'.repeat(32)), true)
  assert.equal(guest.isDeviceId('0123456789abcdef0123456789abcdef'), true)
  for (const bad of ['', 'A'.repeat(32), 'a'.repeat(31), 'a'.repeat(33), 'g'.repeat(32), 'a-b', null, 42, undefined])
    assert.equal(guest.isDeviceId(bad), false, String(bad))
  const id = guest.newDeviceId()
  assert.equal(guest.isDeviceId(id), true, id)
  assert.notEqual(guest.newDeviceId(), id, 'two ids differ')
  assert.match(read('lib/guest-ai.ts'), /localStorage\.setItem\(GUEST_AI_DEVICE_KEY/)
})

test('the migration is additive and only anon and authenticated may call the cap', () => {
  assert.doesNotMatch(sql, /^\s*drop\s/im, 'nothing is dropped')
  assert.doesNotMatch(sql, /alter table (?!public\.guest_ai_calls)/i, 'no existing table is altered')
  assert.match(sql, /create table public\.guest_ai_calls/)
  assert.match(sql, /check \(device ~ '\^\[a-f0-9\]\{32\}\$'\)/)
  assert.match(sql, /check \(calls between 1 and 3\)/)
  assert.match(sql, /where g\.calls < 3/, 'the increment refuses the fourth request atomically')
  assert.match(sql, /enable row level security/)
  assert.match(sql, /revoke all on public\.guest_ai_calls from public, anon, authenticated/)
  assert.match(sql, /grant execute on function public\.guest_ai_allow\(text\) to anon, authenticated/)
  assert.match(sql, /grant execute on function public\.guest_ai_left\(text\) to anon, authenticated/)
  assert.match(sql, /security definer set search_path = ''/)
  assert.match(sql, /return greatest\(3 - coalesce\(used, 0\), 0\)/)
})

test('30 Dec: the allowance is five a day, and only the guest objects change', () => {
  const m = read('supabase/migrations/20261230_guest_ai_five.sql')
  assert.match(m, /drop constraint guest_ai_calls_calls_check;\nalter table public\.guest_ai_calls add constraint guest_ai_calls_calls_check check \(calls between 1 and 5\)/)
  assert.match(m, /where g\.calls < 5/, 'the sixth request is refused atomically')
  assert.match(m, /return greatest\(5 - coalesce\(used, 0\), 0\)/)
  assert.doesNotMatch(m, /drop (table|function|policy)/i)
  assert.doesNotMatch(m, /alter table (?!public\.guest_ai_calls)/i, 'no other table is touched')
  assert.doesNotMatch(m, /^\s*(grant|revoke)\s/im, 'grants stay as they are')
  assert.equal((m.match(/security definer set search_path = ''/g) || []).length, 2)
})
