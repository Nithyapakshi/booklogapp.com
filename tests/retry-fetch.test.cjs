const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), Module = require("module")
const ts = require("typescript")
const src = fs.readFileSync(path.join(__dirname, "../lib/supabase/retry-fetch.ts"), "utf8")
const js = ts.transpileModule(src, { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText

function load(fetchImpl) {
  const m = new Module("retry-fetch"); m.paths = Module._nodeModulePaths(__dirname)
  const realFetch = global.fetch; global.fetch = fetchImpl
  m._compile(js, "retry-fetch.js")
  return { mod: m.exports, restore: () => { global.fetch = realFetch } }
}
const res = (status) => ({ status, ok: status < 400 })

test("GET is retried once on a 500 and the second answer is returned", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; return res(calls === 1 ? 500 : 200) })
  const out = await mod.fetchWithRetry("https://sb/rest/v1/books", { method: "GET" }); restore()
  assert.strictEqual(calls, 2); assert.strictEqual(out.status, 200)
})

test("GET is not retried on a 400 or 429", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; return res(429) })
  const out = await mod.fetchWithRetry("https://sb/rest/v1/books", { method: "GET" }); restore()
  assert.strictEqual(calls, 1); assert.strictEqual(out.status, 429)
})

test("a write (POST /rest) is never retried, even on a 500", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; return res(500) })
  const out = await mod.fetchWithRetry("https://sb/rest/v1/books", { method: "POST", body: "{}" }); restore()
  assert.strictEqual(calls, 1); assert.strictEqual(out.status, 500)
})

test("the sign-in token call (POST /auth/v1/token) is retried once on a 504", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; return res(calls === 1 ? 504 : 200) })
  const out = await mod.fetchWithRetry("https://sb/auth/v1/token?grant_type=password", { method: "POST", body: "{}" }); restore()
  assert.strictEqual(calls, 2); assert.strictEqual(out.status, 200)
})

test("a network failure on a read gets one retry, then the second failure surfaces", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; throw new TypeError("fetch failed") })
  await assert.rejects(() => mod.fetchWithRetry("https://sb/rest/v1/books", { method: "GET" }), /fetch failed/)
  restore(); assert.strictEqual(calls, 2)
})

test("a second 500 is returned as-is: exactly two calls, no third", async () => {
  let calls = 0
  const { mod, restore } = load(async () => { calls++; return res(500) })
  const out = await mod.fetchWithRetry("https://sb/rest/v1/books", { method: "GET" }); restore()
  assert.strictEqual(calls, 2); assert.strictEqual(out.status, 500)
})

test("a caller cancel is never retried", async () => {
  let calls = 0
  const ctl = new AbortController()
  const { mod, restore } = load(async () => { calls++; ctl.abort(); throw new DOMException("The operation was aborted.", "AbortError") })
  await assert.rejects(() => mod.fetchWithRetry("https://sb/rest/v1/books", { method: "GET", signal: ctl.signal }))
  restore(); assert.strictEqual(calls, 1)
})
