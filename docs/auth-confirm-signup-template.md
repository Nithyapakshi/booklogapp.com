# Confirm signup email: adding the code

The signup check step (app/signup/page.tsx) asks for the code from the confirmation email.
Supabase only puts a code in that email if the "Confirm signup" template contains `{{ .Token }}`.
The link (`{{ .ConfirmationURL }}`) stays, so readers who click the link are unaffected.

Where: Supabase Dashboard > Authentication > Emails > Templates > Confirm signup.
Do it on the preview project first, then production. Production is changed only after the
owner approves the wording (emails to readers always need his approval).

## Before editing: save the current template

Copy the current subject and body into the PR thread or a note. That copy is the rollback.

## Approved confirmation email

Subject: Confirm your BookLog email

```html
<p>Enter this code on the BookLog signup page:</p>
<p><strong>{{ .Token }}</strong></p>
<p>Or confirm your email using this link: <a href="{{ .ConfirmationURL }}">Confirm my email</a></p>
<p>If you didn't sign up for BookLog, you can ignore this email.</p>
```

## Release gates

- Confirm email stays on. Verify that the Auth project's Confirm signup template in effect contains both `{{ .Token }}` and `{{ .ConfirmationURL }}`. Confirm the existing Email OTP length is eight in each project; the app is designed to match it, not change it. Do not copy a preview template into production without approval for the exact reader-facing subject and body.
- `NEXT_PUBLIC_BOOKLOG_SIGNUP_CODE` is a build-time flag and is off by default. Leave it off until the exact target project and template are verified. With it off, the page gives link-only confirmation instructions and never asks for a code.
- Test the enabled flag in an isolated preview against synthetic mail before changing production. Verify real receipt, the link and code independently, retry/resend, and callback destinations. Do not merge, promote a preview, or change production provider settings as a shortcut to QA.
- For an approved production release, verify the production template first, then build and verify production with the flag on. Do not use the preview deployment as the production build. No quota change is part of this release.

## Rollback

Disable the code flag and rebuild if the code path needs to be turned off. The confirmation link works regardless of the flag. Restore the saved template only if that rollback is separately authorized.
