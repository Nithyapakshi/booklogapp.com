// Yearly reading goal: wording and limits, where it shows, and what it is allowed to touch.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript")
const load = p => { const m = { exports: {} }; new Function("module", "exports", "require", ts.transpileModule(fs.readFileSync(p, "utf8"), { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText)(m, m.exports, require); return m.exports }
const G = load("lib/reading-goal.ts")
const comp = fs.readFileSync("components/reading-goal.tsx", "utf8")
const hook = fs.readFileSync("hooks/use-reading-goal.ts", "utf8")
const page = fs.readFileSync("app/books/page.tsx", "utf8")
const sql = fs.readFileSync("supabase/migrations/20261231_reading_goals.sql", "utf8")

test("any whole number from 1 to 999 can be typed; anything else cannot be saved", () => {
  for (const [t, n] of [["1", 1], ["52", 52], ["100", 100], ["365", 365], ["999", 999], ["007", 7]]) assert.equal(G.parseGoal(t), n)
  for (const bad of ["", "0", "000", "1000", "-5", "12.5", "abc", " 12"]) assert.equal(G.parseGoal(bad), null, bad)
  assert.equal(G.cleanGoalInput("1a0b0"), "100")
  assert.equal(G.cleanGoalInput("12345"), "123")
  assert.equal(G.cleanGoalInput("twelve"), "")
})
test("the pace line reads properly at every size", () => {
  assert.equal(G.goalPace(12), "About one a month")
  assert.equal(G.goalPace(52), "About one a week")
  assert.equal(G.goalPace(100), "About 1.9 a week")
  assert.equal(G.goalPace(30), "About 2.5 a month")
  assert.equal(G.goalPace(4), "About one every 3 months")
  assert.equal(G.goalPace(1), "One book this year")
  assert.match(G.goalPace(null), /1 to 999/)
})
test("the card never says a reader is behind, and never passes 100%", () => {
  assert.equal(G.goalNote(0, 24, 2027), "Your first finished book of 2027 will show here. Only books with a 2027 finish date count.")
  assert.equal(G.goalNote(11, 24, 2027), "13 to go. Counts books with a 2027 finish date.")
  assert.equal(G.goalNote(24, 24, 2027), "You reached your goal.")
  assert.equal(G.goalNote(27, 24, 2027), "You reached your goal, and read 3 more.")
  for (let d = 0; d < 40; d++) assert.doesNotMatch(G.goalNote(d, 24, 2027), /behind|late|missed|streak/i)
  assert.equal(G.goalPercent(27, 24), 100); assert.equal(G.goalPercent(0, 24), 0); assert.equal(G.goalPercent(12, 24), 50)
  assert.equal(G.goalBooks(1), "1 book"); assert.equal(G.goalBooks(2), "2 books")
})
test("the My Books line shows January to October and rests in November and December", () => {
  for (let m = 0; m < 12; m++) assert.equal(G.goalLineInSeason(new Date(2027, m, 15)), m < 10)
  assert.equal(G.goalLineInSeason(new Date(2027, 9, 31, 23, 59)), true)
  assert.equal(G.goalLineInSeason(new Date(2027, 10, 1)), false)
  assert.equal(G.goalLineInSeason(new Date(2028, 0, 1)), true)
})
test("closing the line lasts for that reader and year only", () => {
  assert.notEqual(G.goalLineKey("a", 2027), G.goalLineKey("a", 2028))
  assert.notEqual(G.goalLineKey("a", 2027), G.goalLineKey("b", 2027))
})
test("the wording works all year round", () => {
  assert.doesNotMatch(comp, /new year/i)
  assert.match(comp, /Set a reading goal for \{goal\.year\}/)
  assert.doesNotMatch(comp, /2027/, "the year is never written into the screens")
  assert.match(hook, /new Date\(\)\.getFullYear\(\)/)
})
test("goals hide themselves if they cannot be read, and never show in demo libraries", () => {
  assert.match(hook, /ready: !error/)
  assert.match(comp, /if \(!goal\.ready\) return null/)
  assert.match(comp, /const visible = goal\.ready && goal\.target === null/)
  assert.match(page, /useReadingGoal\(isDemo === false \? user\?\.id : undefined\)/)
})
test("the line never stacks on the starter suggestions", () => {
  assert.equal(G.GOAL_LINE_MIN_BOOKS, Number(fs.readFileSync("components/starter-books.tsx", "utf8").match(/MAX_BOOKS_FOR_LINE = (\d+)/)[1]))
})
test("only the goals table is written, and Stats itself stays read-only", () => {
  assert.deepEqual([...new Set([...hook.matchAll(/\.from\("([a-z_]+)"\)/g)].map(m => m[1]))], ["reading_goals"])
  assert.doesNotMatch(comp, /createClientSupabaseClient|useBooks|\.from\(/)
})
test("the migration is additive, private and recorded", () => {
  assert.doesNotMatch(sql, /\b(drop|truncate)\b/i)
  assert.doesNotMatch(sql, /alter table (?!public\.reading_goals)/i)
  assert.match(sql, /enable row level security/)
  assert.match(sql, /check \(target between 1 and 999\)/)
  assert.match(sql, /grant insert \(year, target\), update \(year, target\)/)
  assert.doesNotMatch(sql, /to anon\b|to public\b/)
  for (const e of ["goal.set", "goal.changed", "goal.removed"]) assert.ok(sql.includes(`'${e}'`), e)
  for (const e of ["goal.line_shown", "goal.line_closed", "goal.opened"]) assert.ok(comp.includes(`track("${e}"`), e)
  assert.match(page, /track\("goal\.stats_opened"\)/)
})
test("with a goal, the My Books line shows progress: one book, several, and past the goal", () => {
  assert.equal(G.goalProgress(8, 24, 2027), "8 of 24 books in 2027")
  assert.equal(G.goalProgress(1, 1, 2027), "1 of 1 book in 2027")
  assert.equal(G.goalProgress(0, 12, 2027), "0 of 12 books in 2027")
  assert.equal(G.goalProgress(27, 24, 2027), "27 of 24 books in 2027")
})
// Renders the real component with a minimal React: state by call order, effects run after each pass.
function renderLine(props, store = {}, month = 0) {
  const states = [], events = []
  let i, fx
  const react = { useState: v => { const k = i++; if (!(k in states)) states[k] = v; return [states[k], n => { states[k] = n }] }, useEffect: f => fx.push(f) }
  const jsx = (type, p) => ({ type, props: p || {} })
  const window = { localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v } } }
  const RealDate = Date
  const FakeDate = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(2027, month, 15) } }
  const mods = { react, "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "f" }, "@/lib/usage": { track: (e, d) => events.push([e, d]) }, "@/lib/reading-goal": G, "@/components/stats-ui": {}, "@/components/ui/dialog": {} }
  const m = { exports: {} }
  new Function("module", "exports", "require", "window", "Date", ts.transpileModule(comp, { compilerOptions: { module: "commonjs", target: "es2020", jsx: ts.JsxEmit.ReactJSX } }).outputText)(m, m.exports, k => mods[k], window, FakeDate)
  const pass = () => { i = 0; fx = []; const out = m.exports.GoalLine(props); fx.forEach(f => f()); return out }
  const draw = () => { pass(); return pass() }
  const find = (n, ok, acc = []) => { if (Array.isArray(n)) n.forEach(x => find(x, ok, acc)); else if (n && n.props) { if (ok(n)) acc.push(n); find(n.props.children, ok, acc) } return acc }
  const text = n => n == null || typeof n === "boolean" ? "" : Array.isArray(n) ? n.map(text).join("") : typeof n === "object" ? text(n.props.children) : String(n)
  return { draw, text, buttons: n => find(n, x => x.type === "button"), events, store }
}
const goal = (target, ready = true) => ({ year: 2027, target, ready })
test("the line: progress opens Stats, never invites again, and shows in December too", () => {
  for (const month of [0, 11]) {
    let opened = 0
    const r = renderLine({ goal: goal(24), done: 8, userId: "a", onOpenStats: () => opened++ }, {}, month)
    const out = r.draw()
    assert.match(r.text(out), /^8 of 24 books in 2027/)
    assert.doesNotMatch(r.text(out), /Set a reading goal/)
    r.buttons(out)[0].props.onClick(); assert.equal(opened, 1)
    assert.deepEqual(r.events.map(e => e[0]), ["goal.progress_shown"])
  }
  assert.equal(renderLine({ goal: goal(null), done: 0, userId: "a" }, {}, 11).draw(), null, "the invitation still rests in December")
  const invite = renderLine({ goal: goal(null), done: 0, userId: "a" })
  assert.match(invite.text(invite.draw()), /Set a reading goal for 2027/)
})
test("a closed line stays closed in both states, and nothing shows until the goal is read", () => {
  const r = renderLine({ goal: goal(24), done: 8, userId: "a", onOpenStats() {} })
  r.buttons(r.draw())[1].props.onClick()
  assert.equal(r.draw(), null)
  assert.equal(renderLine({ goal: goal(24), done: 8, userId: "a" }, r.store).draw(), null, "after a reload")
  assert.equal(renderLine({ goal: goal(null), done: 8, userId: "a" }, r.store).draw(), null, "and after removing the goal")
  assert.equal(renderLine({ goal: goal(null, false), done: 8, userId: "a" }).draw(), null)
})
test("My Books and Stats count finished books the same way", () => {
  assert.match(page, /readingStats\(books\)\.finishedThisYear/)
  assert.match(page, /<GoalLine goal=\{readingGoal\} done=\{finishedThisYear\}/)
})
