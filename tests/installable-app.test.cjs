const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8')
function load(p){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:'commonjs',target:'es2020'}}).outputText)(()=>({}),m,m.exports);return m.exports}
// PNG width/height live in the IHDR chunk at bytes 16-23.
const pngSize=p=>{const b=fs.readFileSync(p);assert.equal(b.toString('ascii',1,4),'PNG',p+' is not a PNG');return [b.readUInt32BE(16),b.readUInt32BE(20)]}

const m=load('app/manifest.ts').default()

test('manifest makes BookLog installable: name, standalone, library start, theme colours',()=>{
 assert.equal(m.name,'BookLog');assert.equal(m.short_name,'BookLog')
 assert.ok(m.description&&m.description.length>10)
 assert.equal(m.start_url,'/books');assert.equal(m.scope,'/');assert.equal(m.display,'standalone')
 assert.equal(m.theme_color,'#c17f3e');assert.match(m.background_color,/^#[0-9a-f]{6}$/)
})
test('manifest icons: 192 and 512 "any" plus a 512 maskable, each file present at its declared size',()=>{
 const want=[['/icons/icon-192.png',192,'any'],['/icons/icon-512.png',512,'any'],['/icons/icon-maskable-512.png',512,'maskable']]
 assert.equal(m.icons.length,want.length)
 for(const [src,px,purpose] of want){
  const i=m.icons.find(x=>x.src===src);assert.ok(i,src+' missing from manifest')
  assert.equal(i.sizes,`${px}x${px}`);assert.equal(i.type,'image/png');assert.equal(i.purpose,purpose)
  assert.deepEqual(pngSize('public'+src),[px,px])
 }
 assert.deepEqual(pngSize('public/icons/apple-touch-icon.png'),[180,180])
})
test('no service worker: the installed app always runs the live site',()=>{
 for(const p of ['public/sw.js','public/service-worker.js','app/sw.ts'])assert.equal(fs.existsSync(p),false,p+' should not exist')
 assert.doesNotMatch(read('app/layout.tsx'),/serviceWorker/)
})
test('root layout links the icons and sets theme colour via the viewport export',()=>{
 const l=read('app/layout.tsx')
 assert.match(l,/apple:\s*\[\{\s*url:\s*"\/icons\/apple-touch-icon\.png"/)
 assert.match(l,/url:\s*"\/icons\/icon-192\.png"/)
 assert.match(l,/export const viewport: Viewport = \{\s*themeColor:\s*"#c17f3e"/)
})
test('start page exists and handles signed-out visitors without a redirect loop',()=>{
 const b=read('app/books/page.tsx')
 assert.match(b,/Log in to view your library/)
 assert.doesNotMatch(read('app/page.tsx'),/\/books/)
})
