# EarnCircle backend: Milestone 1 setup

Scope: **accounts, profiles, roles and security only.** Tasks, referrals, wallet and withdrawals are not built yet.

## 1. Create the Supabase project
1. Create a free project at supabase.com. Note the **Project URL** and the **anon / publishable key** (Settings → API).
2. **Never** copy the `service_role` or secret key into this project. The app refuses to start if it finds one.

## 2. Apply the database migrations (in order)
Either use the Supabase CLI (`supabase link --project-ref <ref>` then `supabase db push`), or open the SQL editor and run these files one after another:
1. `migrations/20261207130000_m1_01_schema_roles_profiles.sql`
2. `migrations/20261207130100_m1_02_functions_triggers.sql`
3. `migrations/20261207130200_m1_03_rls_and_privileges.sql`

Never edit a migration that has been applied. Add a new one and record it in `docs/schema-changes.md`.

## 3. Configure Auth (Dashboard → Authentication)
- **Providers → Email:** enabled, **Confirm email = ON**.
- **Password policy:** minimum length **8**, require lower case, upper case and digits (the app enforces the same rules).
- **URL configuration:** set *Site URL* to where the site is hosted, and add `<your-site>/login.html` (and `http://localhost:8000/login.html` for local testing) to *Redirect URLs*. Confirmation and reset links will not work without this.
- **Email delivery:** Supabase's built-in sender is meant for testing and is heavily limited. Configure a custom SMTP provider before inviting real users.
- Consider enabling CAPTCHA protection (Cloudflare Turnstile) before launch.

## 4. Connect the frontend
Edit `js/config.js`:
```js
window.EC_CONFIG = {
  SUPABASE_URL: 'https://<your-ref>.supabase.co',
  SUPABASE_ANON_KEY: '<anon or sb_publishable_ key>'
};
```
Serve the site (`python3 -m http.server 8000`) and open http://localhost:8000.

## 5. Create the first administrator
There is deliberately **no way to become admin from the website**.
1. Sign up normally and confirm the email.
2. In the SQL editor, run (replace the address):
```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com';
```
3. Log out and in again. The grant is recorded in `public.audit_logs`.
4. Enrol a TOTP authenticator for this account (Dashboard → Authentication → MFA). The database does not yet *require* MFA for admins; that is planned hardening.

To suspend an account: `update public.profiles set status = 'suspended' where id = '<uuid>';` (a suspended admin loses admin powers immediately).

## 6. Test registration and login
1. Open `signup.html`, enter a name, email, password (8+ chars, upper, lower, number), a date of birth 18+ years ago, tick the box, submit. You should see **Check your email**.
2. Try logging in before confirming: you should be told to confirm your email.
3. Open the email link. It lands on `login.html?confirmed=1` and takes you to the dashboard.
4. Check **Table editor**: one row each in `profiles`, `user_roles` (role `student`), two in `consents`, and an `account.created` row in `audit_logs`.
5. Try to sign up with a date of birth under 18: it is refused and nothing is created.
6. Log out. Opening `dashboard.html` should send you back to login.

## SQL security tests
```bash
supabase/tests/run_local_tests.sh
```
Needs PostgreSQL 14+ server binaries (no Docker, no Supabase CLI). It builds a throw-away database, applies a small stand-in for Supabase's `auth` schema, applies the migrations and runs 88 checks covering anonymous access, cross-user access, role escalation, column-level protection, signup validation, append-only tables and default privileges. It exits non-zero if any check fails.
