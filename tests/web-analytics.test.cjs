const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),ts=require('typescript')
const read=p=>fs.readFileSync(p,'utf8')
function load(p){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(read(p),{compilerOptions:{module:'commonjs',target:'es2020'}}).outputText)(()=>({}),m,m.exports);return m.exports}
const {cleanAnalyticsUrl,beforeSendAnalytics}=load('lib/analytics-redact.ts')
const O='https://www.booklogapp.com'

test('public pages pass through, keeping only utm tags',()=>{
 assert.equal(cleanAnalyticsUrl(O+'/home?utm_source=bookclub&utm_medium=outreach&utm_campaign=safar'),O+'/home?utm_source=bookclub&utm_medium=outreach&utm_campaign=safar')
 assert.equal(cleanAnalyticsUrl(O+'/goodreads-alternative'),O+'/goodreads-alternative')
 assert.equal(cleanAnalyticsUrl(O+'/books?section=stats'),O+'/books')
 assert.equal(cleanAnalyticsUrl(O+'/demo/safar'),O+'/demo/safar')
})

test('sign-in, reset and unsubscribe codes never leave the browser',()=>{
 assert.equal(cleanAnalyticsUrl(O+'/auth/callback?code=abc123&next=/books'),O+'/auth/callback')
 assert.equal(cleanAnalyticsUrl(O+'/reset-password#access_token=secret&type=recovery'),O+'/reset-password')
 assert.equal(cleanAnalyticsUrl(O+'/unsubscribe?t=tok123'),O+'/unsubscribe')
})

test('share codes and usernames are masked to their route shape',()=>{
 assert.equal(cleanAnalyticsUrl(O+'/s/abcDEF123'),O+'/s/[token]')
 assert.equal(cleanAnalyticsUrl(O+'/s/books/XYZ789?utm_source=share'),O+'/s/books/[code]?utm_source=share')
 assert.equal(cleanAnalyticsUrl(O+'/u/pakshi'),O+'/u/[username]')
 assert.equal(cleanAnalyticsUrl(O+'/the-hobbit/k3j9x'),O+'/[book]/[share]')
})

test('beforeSend keeps the event and only replaces its url; bad urls pass unchanged',()=>{
 assert.deepEqual(beforeSendAnalytics({type:'pageview',url:O+'/u/someone?x=1'}),{type:'pageview',url:O+'/u/[username]'})
 assert.equal(cleanAnalyticsUrl('not a url'),'not a url')
})

test('layout mounts the analytics component with the filter, after the app',()=>{
 const l=read('app/layout.tsx'),c=read('components/web-analytics.tsx')
 assert.match(c,/^"use client"/)
 assert.match(c,/<Analytics beforeSend=\{beforeSendAnalytics\} \/>/)
 assert.match(l,/<\/ThemeProvider>\s*<WebAnalytics \/>\s*<\/body>/)
})

test('privacy notice explains Web Analytics',()=>{
 const p=read('app/privacy/page.tsx')
 assert.match(p,/Vercel Web Analytics\. It sets no cookies\./)
 assert.match(p,/remove sign-in codes, shared-link codes and usernames/)
})
