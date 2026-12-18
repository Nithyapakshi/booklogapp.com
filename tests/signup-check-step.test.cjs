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

test('only a specific provider per-address interval gets a countdown',async()=>{
 const {cooldownSeconds,isRateLimited}=await import('../lib/signup-error.mjs')
 assert.equal(cooldownSeconds({status:429,message:'For security purposes, you can only request this after 42 seconds.'}),42)
 assert.equal(cooldownSeconds({status:429,message:'For security purposes, you can only request this after 1 second.'}),1)
 assert.equal(cooldownSeconds({status:429,message:'email rate limit exceeded'}),null)
 assert.equal(cooldownSeconds({status:429,code:'over_request_rate_limit',message:'Retry after 20 seconds'}),null)
 assert.equal(cooldownSeconds(null),null)
 assert.ok(isRateLimited({message:'For security purposes, you can only request this after 42 seconds.'}))
 assert.ok(isRateLimited({status:429}))
 assert.ok(!isRateLimited({message:'Password should be at least 6 characters.'}))
})

test('wait wording is "Try again in N seconds" and counts down',async()=>{
 const {waitText,SIGNUP_RATE_LIMIT_TEXT}=await import('../lib/signup-error.mjs')
 assert.match(SIGNUP_RATE_LIMIT_TEXT,/Wait before trying again/)
 assert.doesNotMatch(SIGNUP_RATE_LIMIT_TEXT,/\d+\s*seconds?/)
 assert.equal(waitText(60,'signup'),'Try again in 60 seconds.')
 assert.equal(waitText(42.2,'signup'),'Try again in 43 seconds.')
 assert.equal(waitText(1,'signup'),'Try again in 1 second.')
 assert.equal(waitText(30,'resend'),'You can resend in 30 seconds.')
 assert.equal(waitText(60,'resend',true),'BookLog lets you request another email in 60 seconds.')
 assert.equal(waitText(0,'signup'),'You can try again now.')
 assert.equal(waitText(0,'resend'),'You can resend the email now.')
 for(const t of [waitText(42,'signup'),waitText(30,'resend'),SIGNUP_RATE_LIMIT_TEXT]){
  assert.doesNotMatch(t,/No email was sent/i)
  assert.doesNotMatch(t,/we sent|we've sent|has been sent/i)
 }
})

test('the wait timer stays on screen while counting, outside the button',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/\{formWait > 0 && exactWait && \(\s*<div role="timer"/)
 assert.match(s,/\{resendWait > 0 && exactWait && \(\s*<div role="timer"/)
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

test('signup maps new and existing addresses to the same neutral next step',async()=>{
 const {isExistingSignupError}=await import('../lib/signup-error.mjs')
 assert.ok(isExistingSignupError({code:'user_already_exists'}))
 assert.ok(isExistingSignupError({code:'email_exists'}))
 assert.ok(!isExistingSignupError({code:'validation_failed'}))
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.doesNotMatch(s,/identities|looksAlreadyRegistered|may already have a BookLog account/)
 assert.match(s,/isExistingSignupError\(error\) \|\| \(!error && data\.user && !data\.session\)/)
 assert.match(s,/isExistingSignupError\(error\)\) \{/)
 assert.match(s,/Check for a BookLog email at/)
 assert.match(s,/reset your password/)
})

test('code errors are plain and point to resend',async()=>{
 const {codeErrorText}=await import('../lib/signup-error.mjs')
 assert.match(codeErrorText({code:'otp_expired',message:'Token has expired or is invalid'}),/expired or is not valid\. Resend/)
 assert.match(codeErrorText({message:'nope'}),/did not work/)
 assert.match(codeErrorText({status:429}),/Wait before/)
})

test('the check step uses the code, resend and a countdown',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/verifyOtp\(\{ email: intent.email, token, type: "email" \}\)/)
 assert.match(s,/auth\.resend\(\{ type: "signup", email: intent.email/)
 assert.match(s,/Resend email in \$\{resendWait\}s/)
 assert.match(s,/Try again in \$\{formWait\}s/)
 assert.match(s,/autoComplete="one-time-code"/)
 assert.doesNotMatch(s,/signup\.code_verified|typoOutcome|setResends/)
 assert.match(s,/const SIGNUP_CODE_ENABLED = process\.env\.NEXT_PUBLIC_BOOKLOG_SIGNUP_CODE === "true"/)
 assert.match(s,/SIGNUP_CODE_ENABLED && <form onSubmit=\{handleVerify\}/)
 assert.match(s,/!SIGNUP_CODE_ENABLED \|\| !intent \|\| !stillOnIntent\(\) \|\| pendingAction\.current/)
 const verify=s.slice(s.indexOf('const handleVerify'),s.indexOf('const handleResend'))
 const resend=s.slice(s.indexOf('const handleResend'),s.indexOf('const startAgain'))
 assert.ok(verify.indexOf('pendingAction.current = "verify"')<verify.indexOf('await supabase.auth.verifyOtp'))
 assert.match(verify,/!data.session \|\| !data.user/)
 assert.ok(resend.indexOf('pendingAction.current = "resend"')<resend.indexOf('await supabase.auth.resend'))
 assert.match(s,/If you receive a BookLog email, open its link to confirm your address/)
 assert.match(s,/callbackUrl\(intent\.next\)/)
 assert.match(s,/stillOnIntent\(\)\) router\.push\(intent\.next\)/)
 assert.match(s,/key=\{nextPath\} nextPath=\{nextPath\}/)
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


test('signup accepts exactly eight ASCII digits, preserves leading zeros and supports pasted whitespace', async()=>{
 const { parseSignupOtp } = await import('../lib/signup-error.mjs');
 assert.equal(parseSignupOtp('01234567'),'01234567');
 assert.equal(parseSignupOtp(' 0123 4567\n'),'01234567');
 for (const invalid of ['123456','1234567','123456789','1234-5678','１２３４５６７８','1234abcd','',null,12345678]) assert.equal(parseSignupOtp(invalid),null);
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8');
 assert.match(s,/8-digit code from the email/);
 assert.match(s,/Enter the eight-digit code from the email/);
 assert.match(s,/const token = parseSignupOtp\(code\)/);
});
