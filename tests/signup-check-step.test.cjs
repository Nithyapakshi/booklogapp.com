const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs')

test('common domain typos get a suggestion',async()=>{
 const {suggestEmail}=await import('../lib/email-typo.mjs')
 const cases={'a@gmial.com':'a@gmail.com','a@gamil.com':'a@gmail.com','a@gmai.com':'a@gmail.com','a@gmail.con':'a@gmail.com','a@gmail.co':'a@gmail.com','a@gmail':'a@gmail.com','a@hotmial.com':'a@hotmail.com','a@outlok.com':'a@outlook.com','a@yaho.com':'a@yahoo.com','a@iclod.com':'a@icloud.com','a@yaho.co.uk':'a@yahoo.co.uk','a@hotmai.co.uk':'a@hotmail.co.uk','a@company.con':'a@company.com','First.Last+books@GMIAL.COM':'First.Last+books@gmail.com'}
 for(const [typed,want] of Object.entries(cases)) assert.equal(suggestEmail(typed),want,typed)
})

test('real addresses get no suggestion',async()=>{
 const {suggestEmail}=await import('../lib/email-typo.mjs')
 for(const e of ['a@gmail.com','a@mail.com','a@email.com','a@me.com','a@live.co.uk','a@yahoo.co.uk','a@hotmail.fr','a@outlook.de','a@yahoo.fr','a@company.co','a@gmx.net','a@outlook.ae','a@proton.me','a@koiride.com','a@uni.ac.uk','a@live.ca','notanemail','a@','@gmail.com','',null]) assert.equal(suggestEmail(e),null,String(e))
})

test('suggesting never changes the typed address by itself',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 // The only place the suggestion is written into the field is the "Use this" click.
 assert.equal((s.match(/setEmail\(suggestion\)/g)||[]).length,1)
 assert.match(s,/const acceptSuggestion = \(\) =>/)
 assert.match(s,/Keep what I typed/)
})

test('cooldown seconds come from the per-address message, else 60',async()=>{
 const {cooldownSeconds,isRateLimited}=await import('../lib/signup-error.mjs')
 assert.equal(cooldownSeconds({status:429,message:'For security purposes, you can only request this after 42 seconds.'}),42)
 assert.equal(cooldownSeconds({status:429,message:'For security purposes, you can only request this after 1 second.'}),1)
 assert.equal(cooldownSeconds({status:429,message:'email rate limit exceeded'}),60)
 assert.equal(cooldownSeconds(null),60)
 assert.ok(isRateLimited({message:'For security purposes, you can only request this after 42 seconds.'}))
 assert.ok(isRateLimited({status:429}))
 assert.ok(!isRateLimited({message:'Password should be at least 6 characters.'}))
})

test('wait wording counts down and never says an email was sent',async()=>{
 const {waitText}=await import('../lib/signup-error.mjs')
 assert.equal(waitText(42,'signup'),'No email was sent just now. You can try again in 42 seconds. If you signed up earlier, check your inbox and spam for a BookLog email.')
 assert.match(waitText(1,'signup'),/in 1 second\./)
 assert.equal(waitText(0,'signup'),'You can try again now.')
 assert.match(waitText(30,'resend'),/^No new email was sent\. You can resend in 30 seconds\./)
 assert.equal(waitText(0,'resend'),'You can resend the email now.')
 for(const t of [waitText(42,'signup'),waitText(30,'resend')]) assert.doesNotMatch(t,/we sent|we've sent|has been sent/i)
})

test('an address that already has an account gets no "we sent" message',async()=>{
 const {looksAlreadyRegistered,ALREADY_REGISTERED_TEXT}=await import('../lib/signup-error.mjs')
 assert.ok(looksAlreadyRegistered({id:'x',identities:[]}))
 assert.ok(!looksAlreadyRegistered({id:'x',identities:[{provider:'email'}]}))
 assert.ok(!looksAlreadyRegistered({id:'x'}))
 assert.doesNotMatch(ALREADY_REGISTERED_TEXT,/sent/i)
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/looksAlreadyRegistered\(data\.user\)/)
})

test('code errors are plain and point to resend',async()=>{
 const {codeErrorText}=await import('../lib/signup-error.mjs')
 assert.match(codeErrorText({code:'otp_expired',message:'Token has expired or is invalid'}),/expired or is not valid\. Resend/)
 assert.match(codeErrorText({message:'nope'}),/did not work/)
 assert.match(codeErrorText({status:429}),/wait a minute/)
})

test('the check step uses the code, resend and a countdown',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/verifyOtp\(\{ email: pendingEmail, token, type: "email" \}\)/)
 assert.match(s,/auth\.resend\(\{ type: "signup", email: pendingEmail/)
 assert.match(s,/Resend email in \$\{resendWait\}s/)
 assert.match(s,/Try again in \$\{formWait\}s/)
 assert.match(s,/autoComplete="one-time-code"/)
 assert.match(s,/track\("signup\.code_verified"/)
})

test('signup keeps consent unticked, source capture and Google sign-in',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/useState\(false\)\s*\n\s*const \[error/)
 assert.match(s,/signupConsentMetadata\(marketingOptIn\)/)
 assert.match(s,/signupSourceMetadata\(readStoredSource\(\)\)/)
 assert.match(s,/<GoogleSignInButton onError=\{setError\} prominent \/>/)
 const login=fs.readFileSync(__dirname+'/../app/login/page.tsx','utf8')
 assert.match(login,/<GoogleSignInButton onError=\{setError\} \/>/)
})
