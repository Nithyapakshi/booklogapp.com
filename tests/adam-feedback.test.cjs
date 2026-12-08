// Adam's feedback (30 Nov 2026): one shelf name everywhere, land where the book went, Ask AI never silent.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const ts = require("typescript")
const read = p => fs.readFileSync(p, "utf8")
function load(path) { const mod = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(read(path), { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText)(mod, mod.exports, require); return mod.exports }
const shelves = load("lib/shelf-labels.ts")

test("one name per shelf, and stored values are unchanged", () => {
  assert.deepEqual(shelves.SHELF_LABEL, { reading: "Reading", queued: "Want to Read", completed: "Completed", onHold: "On Hold", recommended: "Recommendations" })
  assert.equal(shelves.shelfLabel("queued"), "Want to Read")
  assert.equal(shelves.shelfLabel("unknown"), "unknown")
})

test("tab keys stay as they were, so shelf.opened usage history stays comparable", () => {
  assert.equal(shelves.TAB_FOR_STATUS.queued, "Queued")
  assert.equal(shelves.TAB_LABEL.Queued, "Want to Read")
  const page = read("app/books/page.tsx")
  assert.match(page, /track\("shelf\.opened", \{ shelf: tab\.name \}\)/)
  assert.match(page, /\{ name: "Queued",/)
})

test("no add screen offers the old names", () => {
  for (const f of ["components/book-details-dialog.tsx", "app/books/add/page.tsx", "components/starter-books.tsx", "components/book-search.tsx"]) {
    const s = read(f)
    for (const old of ["Currently Reading", ">Want to Read<", "My Recommendation\"", "\"Queued\""]) assert.equal(s.includes(old), false, `${f}: ${old}`)
  }
})

test("add by hand lands on the book's shelf with a toast", () => {
  const s = read("app/books/add/page.tsx")
  assert.match(s, /router\.push\(`\/books\?show=\$\{encodeURIComponent\(result\.books\[0\]\.id\)\}`\)/)
  assert.match(s, /toast\(\{ title: `Added to \$\{shelfLabel\(bookData\.status\)\}`/)
  assert.equal(s.includes('router.push("/books")'), false)
})

test("search and barcode adds open the book's shelf; only My Books and Recommendations search pass it", () => {
  assert.match(read("components/book-details-dialog.tsx"), /onClose\(\); onAdded\?\.\(status, result\.books\[0\]\.id\)/)
  const page = read("app/books/page.tsx")
  assert.equal((page.match(/<BookSearch onAdded=\{openAddedBook\} \/>/g) || []).length, 2)
  assert.match(page, /const openAddedBook = \(_status: string, bookId: string\) => \{ setLocateId\(bookId\); setLocateStage\("tab"\) \}/)
  // Discover's own dialog does not switch shelves.
  assert.match(page, /source="discover" \/>/)
})

test("Ask AI is disabled while the box is empty and says how long it takes", () => {
  const page = read("app/books/page.tsx")
  assert.match(page, /disabled=\{isLoading \|\| !prompt\.trim\(\)\}/)
  assert.match(page, /Finding \$\{ASK_AI_COUNT\} books, usually 10 to 20 seconds/)
  assert.match(page, /"Still working, almost there"/)
  assert.match(page, /const ASK_AI_SLOW_MS = 20000/)
  assert.equal(page.includes("Analysing your preferences..."), false)
})

test("point 3: book_membership copies date precision on every row it creates", () => {
  const sql = read("supabase/migrations/20261201_membership_keeps_precision.sql")
  assert.equal((sql.match(/auto_completed,started_at,finished_at,started_precision,finished_precision\)/g) || []).length, 4)
  assert.equal((sql.match(/st,fi,stp,fip\);/g) || []).length, 4)
  assert.match(sql, /security invoker/)
  assert.match(sql, /grant execute on function public\.book_membership\(text,text,boolean\) to authenticated;/)
})

test("point 3: no second date prompt when a finished book is recommended", () => {
  const ctx = read("lib/book-context.tsx")
  assert.match(ctx, /else if \(status === "recommended" && !isValidDate\(existingBook!\.finishedAt\)\) setFinishPrompt/)
  assert.match(ctx, /if \(status === "recommended" && existingStatus === "reading"\) setFinishPrompt/)
})

test("point 3: Recommend label, hidden once recommended, and a Recommended mark on the Completed copy", () => {
  const card = read("components/book-card.tsx"), page = read("app/books/page.tsx")
  for (const s of [card, page]) { assert.match(s, /!alsoRecommended/); assert.match(s, /<RecommendedMark \/>/); assert.equal(s.includes("Move to Recommendations<"), false) }
  const mod = { exports: {} }
  const src = card.slice(card.indexOf("export function isAlsoRecommended"), card.indexOf("export function RecommendedMark"))
  new Function("module", "exports", require("typescript").transpileModule(src, { compilerOptions: { module: "commonjs" } }).outputText)(mod, mod.exports)
  assert.equal(mod.exports.isAlsoRecommended({ id: "a", status: "completed" }, { recommended: [{ id: "a" }] }), true)
  assert.equal(mod.exports.isAlsoRecommended({ id: "a", status: "completed" }, { recommended: [] }), false)
  assert.equal(mod.exports.isAlsoRecommended({ id: "a", status: "recommended" }, { recommended: [{ id: "a" }] }), false)
})

test("both add dropdowns list shelves in the same order, and the home page uses Want to Read", () => {
  const order = s => [...s.matchAll(/<option value="(\w+)">/g)].map(m => m[1])
  const expected = ["reading", "queued", "completed", "onHold", "recommended"]
  assert.deepEqual(order(read("components/book-details-dialog.tsx")), expected)
  assert.deepEqual(order(read("app/books/add/page.tsx")), expected)
  const home = read("app/home/home-sections.tsx")
  assert.equal(home.includes('"QUEUED"'), false)
  assert.ok(home.includes('"WANT TO READ"'))
})

test("starter books open the shelf the book went to, after a successful add only", () => {
  const s = read("components/starter-books.tsx")
  assert.match(s, /if \(result\.outcome !== "duplicate" && result\.books\[0\]\) onAdded\?\.\(status, result\.books\[0\]\.id\)/)
  const handler = s.slice(s.indexOf("const result = await createBook(book, status"), s.indexOf("} catch {", s.indexOf("const result = await createBook(book, status")))
  assert.match(handler, /setBook\(null\)\s*\n\s*\/\/[^\n]*\n\s*if \(result\.outcome !== "duplicate"/, "runs after the dialog closes, inside the try block")
  assert.match(read("app/books/page.tsx"), /<StarterBooksLine onAdded=\{openAddedBook\} \/>/)
})
