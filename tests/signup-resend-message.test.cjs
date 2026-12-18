const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs')

test('a rate-limited signup never claims an email was sent',async()=>{
 const {signupErrorText,SIGNUP_RATE_LIMIT_TEXT}=await import('../lib/signup-error.mjs')
 assert.equal(signupErrorText({status:429,code:'over_email_send_rate_limit',message:'email rate limit exceeded'}),SIGNUP_RATE_LIMIT_TEXT)
 assert.equal(signupErrorText({message:'Email rate limit exceeded'}),SIGNUP_RATE_LIMIT_TEXT)
 assert.match(SIGNUP_RATE_LIMIT_TEXT,/^No email was sent just now\./)
 assert.match(SIGNUP_RATE_LIMIT_TEXT,/inbox/)
 assert.match(SIGNUP_RATE_LIMIT_TEXT,/spam/)
 assert.doesNotMatch(SIGNUP_RATE_LIMIT_TEXT,/we sent|we've sent|has been sent/i)
})

test('other signup errors keep their own text',async()=>{
 const {signupErrorText}=await import('../lib/signup-error.mjs')
 assert.equal(signupErrorText({message:'Password should be at least 6 characters.'}),'Password should be at least 6 characters.')
 assert.equal(signupErrorText({}),'An unexpected error occurred')
 assert.equal(signupErrorText(null),'An unexpected error occurred')
})

test('the signup page uses it and shows the address back for checking',()=>{
 const s=fs.readFileSync(__dirname+'/../app/signup/page.tsx','utf8')
 assert.match(s,/setError\(signupErrorText\(error\)\)/)
 assert.equal((s.match(/look in spam or promotions too/g)||[]).length,0)
 assert.match(s,/We sent a code to/)
 assert.match(s,/Start again/)
 assert.match(s,/Check spam if you cannot find it/)
})


test('login shows a polite message for an unconfirmed email and keeps other errors',()=>{
 const s=fs.readFileSync(__dirname+'/../app/login/page.tsx','utf8')
 assert.match(s,/email_not_confirmed/)
 assert.match(s,/Please check your inbox and spam, and click the link to confirm your email\./)
 assert.match(s,/`Login error: \$\{error\.message\}`/)
})
