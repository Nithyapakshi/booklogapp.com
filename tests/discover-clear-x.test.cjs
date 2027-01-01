const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), ts = require("typescript")
const s = fs.readFileSync("app/books/page.tsx", "utf8")
const m = { exports: {} }
new Function("require", "module", "exports", ts.transpileModule(fs.readFileSync("lib/discover-session.ts", "utf8"), { compilerOptions: { module: "commonjs", target: "es2020" } }).outputText)(() => ({}), m, m.exports)
const body = (from, to) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)))

test("discover search: a clear x appears only when there is text", () => {
  assert.match(s, /const clearField = \(label: string\) => prompt \? \(/, "helper renders only when prompt has text")
  assert.strictEqual((s.match(/clearField\("Clear the search"\)/g) || []).length, 2, "both the phone bar and the desktop box use it")
})

test("discover search: the x never submits the form and never changes the field size", () => {
  assert.match(s, /aria-label=\{label\}/, "the button is labelled")
  assert.match(s, /type="button" onClick=\{\(\) => handleClearField\(\)\}/, "a plain button, not a submit")
  assert.match(s, /position: "absolute"/, "overlaid on the field, outside the flow")
  assert.match(s, /paddingRight: prompt \?/, "typed text never runs under the x")
  assert.doesNotMatch(s, /(height|minHeight): prompt \?/, "the field height never changes")
})

// Owner, 1 Jan 2027, late: the books stay on screen until the next search replaces them. So the x empties the words
// only, and Clear still clears everything.
test("discover search: the x empties the words and leaves the books alone", () => {
  assert.match(s, /type="button" onClick=\{\(\) => handleClearField\(\)\}/, "the x empties the field")
  const field = body("const handleClearField = () =>", "const handleClearHistory")
  assert.ok(field.includes('setPrompt("")'), "the words go")
  assert.ok(field.includes('saveDiscover("", recommendations, catalogue)'), "and the books stay, saved with them")
  for (const keep of ["setRecommendations(null)", "setCatalogue(null)", "catalogueRun.current++", "setIsLoading(false)"]) {
    assert.equal(field.includes(keep), false, keep + " would take the books away or kill the search in flight")
  }
})

test("discover search: the Clear link clears the words, the books and the saved search", () => {
  assert.match(s, /onClick=\{\(\) => handleClearHistory\(\)\}/)
  const clear = body("const handleClearHistory = () =>", "const submitBtn")
  for (const step of ["setRecommendations(null)", "setCatalogue(null)", 'setPrompt("")', "setIsLoading(false)", 'saveDiscover("", null, null)', "catalogueRun.current++"]) assert.ok(clear.includes(step), step)
  assert.match(clear, /track\("discover\.cleared", \{ from: "link" \}\)/, "recorded, without the words")
})

test("discover search: the books swap only when the new ones arrive", () => {
  const ask = body("const handleSubmit = async", "const handleShowMore")
  assert.equal(ask.includes("setRecommendations(null)"), false, "the old picks stay up while the new search runs")
  assert.ok(ask.indexOf("setRecommendations(results)") < ask.indexOf("setCatalogue(null)"), "the swap happens when the new picks land")
  assert.ok(ask.indexOf("setCatalogue(null)") < ask.indexOf("setSearchRowSeq"), "and the row goes back to its start as they render")
})

test("discover search: the wait line says what it is doing", () => {
  assert.match(s, /\{askSlow \? "Still working, almost there" : "Searching"\}/, "just Searching")
  assert.equal(s.includes("usually 10 to 20 seconds"), false, "no count and no time estimate")
})
test("discover search: an answer that lands after clearing is dropped", () => {
  const ask = body("const handleSubmit = async", "const handleShowMore"), more = body("const handleShowMore = async", "const handleClearHistory")
  assert.ok(ask.indexOf("if (run !== catalogueRun.current) return") < ask.indexOf("setRecommendations(results)"))
  assert.ok(more.indexOf("if (run !== catalogueRun.current) return") < more.indexOf("setRecommendations(merged)"))
  for (const f of [ask, more]) assert.match(f, /finally \{\n\s+if \(run === catalogueRun\.current\)/, "an old search never ends the loading state of a new one")
})
test("discover search: a saved search lasts for one visit", () => {
  const now = 1e12, min = 60 * 1000
  assert.equal(m.exports.isCurrentVisit(now - 5 * min, now), true)
  assert.equal(m.exports.isCurrentVisit(now - 59 * min, now), true)
  assert.equal(m.exports.isCurrentVisit(now - 61 * min, now), false)
  for (const bad of [undefined, null, "x", NaN]) assert.equal(m.exports.isCurrentVisit(bad, now), false)
  assert.doesNotMatch(s, /localStorage\.(get|set)Item\(discoverKey/, "never kept past the browser tab")
  assert.match(s, /localStorage\.removeItem\(discoverKey\)/, "searches saved by the old version are removed")
})

test("discover search: Show me more still works after the x empties the field", () => {
  const more = body("const handleShowMore = async", "const handleClearField")
  assert.match(more, /const words = askedFor\.current \|\| prompt/, "it goes by the words the books were asked with")
  assert.match(more, /isLoadingMore \|\| isLoading\) return/, "and never runs beside a new search")
  const saved = m.exports.addCatalogueRow(JSON.stringify({ prompt: "", asked: "spies", recommendations: [{ id: "1" }] }), [], "x")
  assert.equal(saved.asked, "spies"); assert.equal(saved.prompt, "", "an emptied field stays empty after a reload")
})
