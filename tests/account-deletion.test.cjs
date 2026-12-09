// Self-service account deletion: Settings button, typed confirmation, the database function and its limits.
// The database behaviour itself is checked on preview with tests/account-deletion.sql (rolls back).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path")
const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8")

const sql = read("supabase/migrations/20261209_account_deletion.sql")
const ui = read("components/delete-account.tsx")
const settings = read("app/settings/page.tsx")

test("only the signed-in reader can delete, only their own account, only with the typed word", () => {
  assert.match(sql, /uid uuid := auth\.uid\(\)/)
  assert.match(sql, /if uid is null then return jsonb_build_object\('status', 'not_signed_in'\)/)
  assert.match(sql, /p_confirm is distinct from 'DELETE' then return jsonb_build_object\('status', 'not_confirmed'\)/)
  assert.match(sql, /delete from auth\.users where id = uid;/)
  assert.doesNotMatch(sql, /delete_my_account\([^)]*uuid/, "the function must not take a user id")
  assert.match(sql, /revoke all on function public\.delete_my_account\(text\) from public, anon;/)
  assert.match(sql, /grant execute on function public\.delete_my_account\(text\) to authenticated;/)
})

test("demo libraries can never be deleted", () => {
  assert.match(sql, /demo_accounts where user_id = uid\) then\s*return jsonb_build_object\('status', 'demo'\)/)
  assert.match(settings, /isDemo === false && <>/)
})

test("every row is scoped to the reader and usage records are kept without the user", () => {
  assert.match(sql, /execute format\('delete from public\.%I where %I = \$1', t\.table_name, t\.column_name\) using uid/)
  assert.match(sql, /c\.table_name <> 'usage_events'/)
  assert.match(sql, /on delete set null/)
  assert.match(sql, /alter column user_id drop not null/)
  assert.match(sql, /set deleted_reader = anon_id where user_id = uid/)
  // The deletion's own trigger records are dropped so it never shows as shelf removals.
  assert.match(sql, /delete from public\.usage_events where user_id = uid and txid = txid_current\(\)/)
  assert.match(sql, /'account\.deleted'/)
})

test("the button needs DELETE typed exactly, can be cancelled, and is measured", () => {
  assert.match(ui, /typed\.trim\(\) === DELETE_WORD/)
  assert.match(ui, /export const DELETE_WORD = "DELETE"/)
  assert.match(ui, /deleteMyAccount\(token, DELETE_WORD\)/)
  assert.match(ui, /refreshSession\(\)/)
  assert.match(ui, /track\("account\.delete_opened"\)/)
  assert.match(ui, /track\("account\.delete_cancelled"\)/)
  assert.match(ui, /Nothing was deleted/)
  assert.match(ui, /\/login\?deleted=1/)
})

test("login confirms the deletion and the privacy notice describes it", () => {
  assert.match(read("app/login/page.tsx"), /searchParams\.get\("deleted"\) === "1"/)
  const privacy = read("app/privacy/page.tsx")
  assert.match(privacy, /delete your account yourself in Settings/)
  assert.doesNotMatch(privacy, /no self-service account-deletion button/)
})

test("shared pages of a deleted reader are cleared at once, not after the 24-hour cache", async () => {
  const action = read("app/actions/delete-account.ts")
  assert.match(action, /rpc\("delete_my_account", \{ p_confirm: confirm \}\)/)
  assert.match(action, /revalidatePath\(path\)/)
  assert.match(sql, /'links', links/)
  assert.match(sql, /from public\.book_shares s where s\.owner_id = uid/)
  assert.match(sql, /from public\.collection_shares c where c\.owner_id = uid/)
  // The path list, run for real (the action file transpiled with its share-path helper).
  const ts = require("typescript"), Module = require("module")
  const helper = (() => { const m = { exports: {} }; new Function("require", "module", "exports", ts.transpileModule(read("lib/public-share-path.ts"), { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText)(require, m, m.exports); return m.exports })()
  const m = { exports: {} }
  const js = ts.transpileModule(action, { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText
  new Function("require", "module", "exports", js)((r) => r === "@/lib/public-share-path" ? helper : r === "next/cache" ? { revalidatePath() {} } : { createClient() {} }, m, m.exports)
  const token = "55555555-5555-4555-8555-555555555555"
  const paths = await m.exports.sharePathsToClear({ books: [{ token, title: "The Hobbit" }], collections: [token], username: "reader_1" })
  assert.ok(paths.includes(`/s/${token}`))
  assert.ok(paths.includes(helper.codedSharePath("The Hobbit", token)))
  assert.ok(paths.includes(`/s/books/${helper.shareCode(token)}`))
  assert.ok(paths.includes("/u/reader_1"))
  assert.deepEqual(await m.exports.sharePathsToClear(null), [])
  assert.deepEqual(await m.exports.sharePathsToClear({ books: [{ token: "not-a-token", title: "x" }], username: "../x" }), [])
})
