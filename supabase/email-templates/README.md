# VTG authentication e-mail templates

Paste each file into Supabase → Authentication → Emails → Templates (or set it through the Management API). The logo is centred and the one-time code is shown with `{{ .Token }}`.

Subjects:

- confirmation: Your VTG verification code
- recovery: Reset your VTG password
- magic_link: Your VTG sign-in code
- invite: You are invited to Vintage Trade Global
- email_change: Confirm your new VTG email address
- reauthentication: Your VTG confirmation code
