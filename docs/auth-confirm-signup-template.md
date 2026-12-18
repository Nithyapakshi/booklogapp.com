# Confirm signup email: adding the code

The signup check step (app/signup/page.tsx) asks for the code from the confirmation email.
Supabase only puts a code in that email if the "Confirm signup" template contains `{{ .Token }}`.
The link (`{{ .ConfirmationURL }}`) stays, so readers who click the link are unaffected.

Where: Supabase Dashboard > Authentication > Emails > Templates > Confirm signup.
Do it on the preview project first, then production. Production is changed only after the
owner approves the wording (emails to readers always need his approval).

## Before editing: save the current template

Copy the current subject and body into the PR thread or a note. That copy is the rollback.

## Proposed body (draft for approval)

Subject: keep the current subject.

```html
<h2>Confirm your email for BookLog</h2>
<p>Enter this code on the BookLog signup page:</p>
<p style="font-size:24px;letter-spacing:4px;font-weight:bold">{{ .Token }}</p>
<p>Or confirm with this link: <a href="{{ .ConfirmationURL }}">Confirm my email</a></p>
<p>If you did not sign up for BookLog, you can ignore this email.</p>
```

## Also check (no change expected)

- Authentication > Providers > Email > Email OTP Length: 6. The page accepts 6 to 10 digits, so
  another length still works, but the email says "code", not "6-digit code", either way.
- Email OTP Expiration: leave as is.

## Order of release

1. Update the template (code + link). Safe on its own: the live page only uses the link.
2. Then merge the PR. If the PR went live first, the page would ask for a code the email does not have
   (the link would still work, and the page says so).

## Rollback

Paste the saved template back. The page still works with link-only emails: readers click the link.
