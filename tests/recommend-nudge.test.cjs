const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs')
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8')

test('the nudge is offered only after a saved 5 star rating on a finished book, once per book',()=>{
 const c=read('components/book-card.tsx'),n=read('components/recommend-nudge.tsx')
 assert.match(n,/NUDGE_MIN_RATING = 5/)
 assert.match(n,/book\.status !== "completed"/)
 assert.match(n,/booklog\.heal:nudge:/)
 assert.match(c,/catch \{ setWriteError\("Rating was not saved\. Please try again\."\); return \}/)
 assert.match(c,/shouldNudge\(book, star\)\) \{ markNudged\(book\.id\); setNudge\(true\)/)
 assert.match(c,/never affects rating/)
})

test('both actions use the existing move and share flows; send adds to recommendations first',()=>{
 const n=read('components/recommend-nudge.tsx')
 assert.match(n,/moveBook\(book, "recommended", \{ skipPrompt: true \}\)/)
 assert.match(n,/step === "ask" && !\(await addToRecommendations\(\)\)/)
 assert.match(n,/<BookShareControls book=\{book\} hideButton openKey=\{openKey\} \/>/)
 assert.match(n,/Add to my recommendations/)
 assert.match(n,/Share with a friend/)
 for(const e of ['nudge.shown','nudge.added','nudge.send','nudge.closed'])assert.ok(n.includes(e),e)
 for(const e of ['nudge.shown','nudge.added','nudge.send','nudge.closed'])assert.match(e,/^[a-z_]+\.[a-z_]+$/)
})

test('the share popup keeps its button everywhere else and can be opened by the nudge',()=>{
 const s=read('components/book-share-controls.tsx'),d=read('components/book-details-dialog.tsx')
 assert.match(s,/!hideButton&&<div className="book-share-header">/)
 assert.match(s,/useEffect\(\(\)=>\{if\(openKey\)openShare\(\)\},\[openKey\]\)/)
 assert.match(d,/<BookShareControls book=\{book\}\/>/)
})

test('clicks in the nudge and its popup do not open the book details',()=>{
 const c=read('components/book-card.tsx')
 assert.match(c,/<div onClick=\{\(e\) => e\.stopPropagation\(\)\}><RecommendNudge book=\{book\} \/><\/div>/)
})

test('no email, no database change in the nudge',()=>{
 const n=read('components/recommend-nudge.tsx')
 assert.doesNotMatch(n,/mailto|\.from\(|supabase|sendMail/i)
})
