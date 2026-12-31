const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const page = fs.readFileSync('app/home/page.tsx','utf8'), css = fs.readFileSync('app/home/home.module.css','utf8')
test('approved editorial copy and only account, Goodreads-page and privacy links remain', () => {
 for(const copy of ['Remember more of what you read.','A bookshelf worth sharing.','Find a book that fits your mood.','Start your reading log for free']) assert.ok(page.includes(copy))
 for(const forbidden of ['Your reading log, in one place.','Handpicked by you.','Ideas for your next read.','WhatsApp','Queued']) assert.equal(page.includes(forbidden),false,forbidden)
 assert.deepEqual([...page.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),['/login','/signup','/signup','/goodreads-alternative','/goodreads-alternative','/best-book-tracker-app','/free-book-tracker','/track-books-i-have-read','/share-book-recommendations','/contact','/privacy'])
 // Find a book first (22 Dec 2026): one GET search form to /home/find is the only button on the page.
 assert.equal((page.match(/<button/g)||[]).length,1)
 assert.ok(page.includes('action="/home/find" method="get"'))
 assert.ok(page.includes('Moving from Goodreads? Bring your books with you'))
 assert.equal((page.match(/<h1 /g)||[]).length,1)
})
test('homepage has scoped dark styling, sticky signup header, and narrow layouts', () => {
 assert.ok(css.includes(':global(.dark) .home'))
 assert.match(css,/\.header\{position:sticky;top:0;z-index:30/)
 assert.ok(css.includes('@media(max-width:700px)'))
 assert.ok(css.includes('@media(max-width:360px)'))
 assert.ok(css.includes(':focus-visible'))
 assert.ok(css.includes('min-height:44px'))
 assert.equal(page.includes('localStorage'),false)
})

test('each tile uses distinct original decorative sample covers', () => {
 const sources = [...page.matchAll(/src="(\/home-covers\/[^"]+)"/g)].map(x=>x[1])
 assert.equal(sources.length,6)
 assert.equal(new Set(sources).size,6)
 for(const src of sources) { const svg=fs.readFileSync('public'+src,'utf8');assert.ok(svg.startsWith('<svg'));assert.doesNotMatch(svg, /<script|(?:href|src)=["']https?:|<foreignObject/) }
})
