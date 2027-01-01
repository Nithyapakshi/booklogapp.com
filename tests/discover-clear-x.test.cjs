const test = require("node:test"), assert = require("node:assert"), fs = require("fs")
const s = fs.readFileSync("app/books/page.tsx", "utf8")

test("discover search: a clear x appears only when there is text", () => {
  assert.match(s, /const clearField = \(label: string\) => prompt \? \(/, "helper renders only when prompt has text")
  assert.match(s, /onClick=\{\(\) => setPrompt\(""\)\}/, "tapping it empties the field")
  assert.strictEqual((s.match(/clearField\("Clear the search"\)/g) || []).length, 2, "both the phone bar and the desktop box use it")
})

test("discover search: the x never submits the form and never changes the field size", () => {
  assert.match(s, /aria-label=\{label\}/, "the button is labelled")
  assert.match(s, /type="button"[\s\S]{0,80}setPrompt\(""\)/, "a plain button, not a submit")
  assert.match(s, /position: "absolute"/, "overlaid on the field, outside the flow")
  assert.match(s, /paddingRight: prompt \?/, "typed text never runs under the x")
  assert.doesNotMatch(s, /(height|minHeight): prompt \?/, "the field height never changes")
})

test("discover search: clearing the results is still the separate Clear link", () => {
  assert.match(s, /const handleClearHistory = \(\) => \{/, "results Clear link untouched")
})
