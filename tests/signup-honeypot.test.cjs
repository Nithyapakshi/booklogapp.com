const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs')
const page=()=>fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')

test('honeypot is on for Vercel preview and production builds, off elsewhere',async()=>{
 const {honeypotEnabled}=await import('../lib/signup-honeypot.mjs')
 for(const v of ['preview','production']) assert.equal(honeypotEnabled(v),true,v)
 for(const v of ['development','',undefined,null,'Preview','Production']) assert.equal(honeypotEnabled(v),false,String(v))
})

test('any content trips it, empty does not',async()=>{
 const {honeypotTripped}=await import('../lib/signup-honeypot.mjs')
 for(const v of ['x',' ','https://spam.example','0']) assert.equal(honeypotTripped(v),true,JSON.stringify(v))
 for(const v of ['',undefined,null,0]) assert.equal(honeypotTripped(v),false,String(v))
})

test('field name avoids autofill and password-manager tokens',async()=>{
 const {HONEYPOT_FIELD}=await import('../lib/signup-honeypot.mjs')
 assert.doesNotMatch(HONEYPOT_FIELD,/name|mail|phone|tel|addr|company|org|url|website|nick|user|login|pass|zip|postal|city|country/i)
})

test('stop happens before any Supabase call and before the first-name check',()=>{
 const s=page()
 const stop=s.indexOf('honeypotTripped(honeypotRef.current.value)')
 assert.ok(stop>0)
 assert.ok(stop<s.indexOf('await signUp('),'before signUp')
 assert.ok(stop<s.indexOf('if (!firstName.trim())'),'before first-name check')
 // The stop branch returns without touching the network.
 const branch=s.slice(stop,s.indexOf('}',s.indexOf('return',stop))+1)
 assert.match(branch,/return/)
 assert.doesNotMatch(branch,/supabase|signUp|track\(|console\./)
})

test('hidden from readers, keyboard and screen readers; never autofilled',()=>{
 const s=page()
 const box=s.slice(s.indexOf('data-testid="signup-honeypot"')-200,s.indexOf('data-form-type="other"')+40)
 for(const want of [/aria-hidden="true"/,/\binert\b/,/tabIndex=\{-1\}/,/autoComplete="off"/,/left: "-10000px"/,/data-1p-ignore/,/data-lpignore/,/data-bwignore/]) assert.match(box,want)
 assert.doesNotMatch(box,/<label/)
 assert.match(s,/\{HONEYPOT_ON && \(/)
})

test('value and email are never logged or stored',()=>{
 const s=page()
 assert.doesNotMatch(s,/console\.[a-z]+\([^)]*honeypot/i)
 assert.doesNotMatch(s,/useState[^\n]*honeypot/i)
 assert.doesNotMatch(s,/track\([^)]*honeypot/i)
})
