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

test('wait wording is "Try again in N seconds" and counts down',async()=>{
 const {waitText,SIGNUP_RATE_LIMIT_TEXT}=await import('../lib/signup-error.mjs')
 assert.equal(SIGNUP_RATE_LIMIT_TEXT,'Try again in 60 seconds.')
 assert.equal(waitText(60,'signup'),'Try again in 60 seconds.')
 assert.equal(waitText(42.2,'signup'),'Try again in 43 seconds.')
 assert.equal(waitText(1,'signup'),'Try again in 1 second.')
 assert.equal(waitText(30,'resend'),'Try again in 30 seconds.')
 assert.equal(waitText(0,'signup'),'You can try again now.')
 assert.equal(waitText(0,'resend'),'You can resend the email now.')
 for(const t of [waitText(42,'signup'),waitText(30,'resend'),SIGNUP_RATE_LIMIT_TEXT]){
  assert.doesNotMatch(t,/No email was sent/i)
  assert.doesNotMatch(t,/we sent|we've sent|has been sent/i)
 }
})

test('the wait timer stays on screen while counting, outside the button',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/\{formWait > 0 && \(\s*<div role="timer"/)
 assert.match(s,/\{showResendWait && resendWait > 0 && \(\s*<div role="timer"/)
 assert.doesNotMatch(s,/No email was sent/)
})

test('first name is required, last name is optional',async()=>{
 const {FIRST_NAME_REQUIRED_TEXT}=await import('../lib/signup-error.mjs')
 assert.equal(FIRST_NAME_REQUIRED_TEXT,'Please enter your first name.')
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/>First name<\/label>/)
 assert.match(s,/>Last name \(optional\)<\/label>/)
 assert.doesNotMatch(s,/First name \(optional\)/)
 assert.match(s,/aria-required="true"/)
 // The check runs before anything is sent, and a blank last name is never checked.
 const submit=s.slice(s.indexOf('const handleSubmit'),s.indexOf('const acceptSuggestion'))
 assert.ok(submit.indexOf('if (!firstName.trim())')!==-1)
 assert.ok(submit.indexOf('if (!firstName.trim())')<submit.indexOf('await signUp('))
 assert.doesNotMatch(submit,/lastName\.trim\(\)/)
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
