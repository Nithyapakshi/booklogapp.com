// The phone install bar, 1 Jan 2027. Approved from mockups: a slim bar above the phone tab bar with the app icon, the
// approved line and an x that hides it for the session. Android gets an Install button that opens the browser's own
// prompt; iPhone gets the same bar with no button, because iOS offers nothing to press, and a line that names where
// Share sits in the browser the reader is actually holding.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const banner = fs.readFileSync('components/install-banner.tsx', 'utf8')
const sidebar = fs.readFileSync('components/sidebar.tsx', 'utf8')

test('the Android bar carries the approved words, one line and one button', () => {
  assert.match(banner, /Get BookLog on your home screen/, 'the line he approved')
  assert.match(banner, /phone \? "Get BookLog on your home screen" : "Get BookLog on your computer"/, 'a computer has no home screen')
  assert.match(banner, /phone \? "android" : "desktop"/, 'and is counted as a desktop')
  assert.match(banner, />\s*Install\s*</, 'one Install button')
  assert.equal((banner.match(/<button/g) || []).length, 2, 'the Install button and the x, nothing else')
  assert.match(banner, /aria-label="Dismiss install prompt"/, 'the x is labelled')
})

test('it appears only when the browser has offered its own prompt', () => {
  assert.match(banner, /window\.addEventListener\(INSTALL_READY, onPrompt\)/, 'it waits for the browser')
  assert.match(banner, /onPrompt\(\)\n/, 'and picks up an offer that came before the bar existed')
  assert.match(banner, /if \(!prompt\) return null/, 'no prompt offered means no Android bar')
  assert.match(banner, /await prompt\.prompt\(\)/, 'Install opens the browser prompt itself')
})

test('it never appears once installed, or inside the installed app', () => {
  assert.match(banner, /matchMedia\("\(display-mode: standalone\)"\)\.matches/, 'nothing when running as the installed app')
  assert.match(banner, /standalone === true/, 'including iOS-style standalone')
  assert.match(banner, /addEventListener\("appinstalled", onInstalled\)/, 'and it goes away the moment the app is installed')
  assert.match(banner, /if \(installed \|\| dismissed\) return/, 'no listener is even attached in those cases')
})

test('the x hides it for that session only', () => {
  assert.match(banner, /const SESSION_KEY = "booklog\.install\.dismissed"/, 'one session key, shared by both bars')
  assert.match(banner, /sessionStorage\.getItem\(SESSION_KEY\) === "1"/, 'read when the page opens')
  assert.match(banner, /sessionStorage\.setItem\(SESSION_KEY, "1"\)/, 'written when the reader dismisses it')
  assert.doesNotMatch(banner, /localStorage/, 'not remembered forever: it is a per-session dismissal')
})

test('it sits above the tab bar on a phone and in the corner on a desktop', () => {
  assert.match(banner, /bottom-\[60px\][^`]*md:left-auto md:right-6 md:bottom-6/, 'above the tab bar on a phone; on a desktop a corner card that never covers the sidebar')
  const tag = banner.slice(banner.indexOf('data-testid="install-banner"')).split('>')[0]
  assert.doesNotMatch(tag, /display:|position:|bottom:|zIndex/, 'placement is classes only: an inline style would win over the breakpoints')
  assert.match(banner, /src="\/icons\/icon-192\.png"/, 'the app icon he saw in the mockup')
  assert.match(sidebar, /import \{ InstallBanner \} from "@\/components\/install-banner"/, 'mounted in the app shell')
  assert.match(sidebar, /<\/nav>\s*\n\s*\{?\/\* The install bar sits above the phone tab bar[\s\S]{0,120}<InstallBanner \/>/, 'rendered after the tab bar')
})

test('the iPhone hint uses his two lines, word for word', () => {
  assert.match(banner, /safari: "tap the Share button at the bottom of your screen, then Add to Home Screen\."/, 'the Safari line he approved')
  assert.match(banner, /chrome: "tap Share next to the address bar, then Add to Home Screen\."/, 'the Chrome on iPhone line he approved')
  assert.match(banner, /<strong[^>]*>Add BookLog to your Home Screen:<\/strong>/, 'the point comes first, in heavier weight, as mocked')
})

test('the iPhone line is chosen by the browser the reader is holding', () => {
  assert.match(banner, /if \(\/CriOS\/\.test\(userAgent\)\) return "chrome"/, 'Chrome on iPhone says Chrome')
  assert.match(banner, /\/iPhone\|iPad\|iPod\//, 'iPhones and iPads are recognised')
  assert.match(banner, /\/Macintosh\/\.test\(userAgent\) && maxTouchPoints > 1/, 'and iPadOS, which calls itself a Mac')
  assert.match(banner, /FxiOS\|EdgiOS\|OPiOS\|GSA\\\//, 'the other iPhone browsers get no line rather than the wrong one')
  assert.match(banner, /return \/Safari\/\.test\(userAgent\) \? "safari" : null/, 'Safari is the fallback, not every browser')
  assert.match(banner, /iosBrowser\(navigator\.userAgent \|\| "", navigator\.maxTouchPoints \|\| 0\)/, 'detected from the real browser at load')
})

test('the iPhone bar has nothing to press', () => {
  const start = banner.indexOf('if (ios) {')
  const end = banner.indexOf('if (!prompt) return null')
  assert.ok(start > 0 && end > start, 'the iPhone branch is there')
  const iosBranch = banner.slice(start, end)
  assert.doesNotMatch(iosBranch, /InstallButton/, 'no Install button on iPhone: iOS offers nothing to open')
  assert.match(iosBranch, /<Bar onDismiss=\{dismiss\} phoneOnly>/, 'the same bar, icon and x')
  assert.match(iosBranch, /\{hintLine\(ios\)\}/, 'and the detected browser\'s line')
})

test('the Share glyph is drawn inline in the sentence', () => {
  assert.match(banner, /const at = line\.indexOf\("Share"\)/, 'the glyph goes right before the word Share')
  assert.match(banner, /<ShareGlyph \/>/, 'drawn inline')
  assert.match(banner, /aria-hidden="true"[\s\S]{0,300}M6 1v8/, 'decoration for a screen reader, the real iOS shape for the eye')
})

test('an offer that comes before the library has loaded is kept for the bar', () => {
  const ts = require('typescript'), m = { exports: {} }
  new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/install-prompt.ts', 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText)(m, m.exports)
  const window = new EventTarget(); let told = 0, stopped = 0
  window.addEventListener(m.exports.INSTALL_READY, () => told++)
  new Function('window', m.exports.CAPTURE_INSTALL_PROMPT)(window)
  const offer = new Event('beforeinstallprompt', { cancelable: true }); window.dispatchEvent(offer)
  assert.equal(window.__booklogInstall, offer); assert.equal(told, 1); assert.equal(offer.defaultPrevented, true)
  window.dispatchEvent(new Event('appinstalled')); assert.equal(window.__booklogInstall, null)
  const layout = fs.readFileSync('app/layout.tsx', 'utf8')
  assert.ok(layout.indexOf('CAPTURE_INSTALL_PROMPT }}') < layout.indexOf('<AuthProvider>'), 'it runs before the app does')
})
test('every step is recorded', () => {
  for (const e of ['install.shown', 'install.clicked', 'install.answered', 'install.dismissed']) assert.ok(banner.includes(`track("${e}"`), e)
})

test('the install bar shows on a desktop too, and the iPhone hint stays on phones', () => {
  assert.ok(banner.includes('${phoneOnly ? "md:hidden " : ""}flex fixed'), 'only the phone-only bar is hidden on a wide screen')
  const install = banner.slice(banner.indexOf('if (!prompt) return null'))
  assert.match(install, /<Bar onDismiss=\{dismiss\} action=\{<InstallButton/, 'the install bar is not phone-only: desktop Chrome and Edge offer the same prompt')
  assert.doesNotMatch(install.slice(0, install.indexOf('function hintLine')), /phoneOnly/, 'and it is never hidden by width')
  assert.match(banner, /<Bar onDismiss=\{dismiss\} phoneOnly>/, 'the iPhone Share hint only makes sense on a phone')
})
