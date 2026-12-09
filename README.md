# EarnCircle (MVP prototype)

A student-focused sponsored task and referral rewards prototype built with plain HTML, CSS and JavaScript.

**All data is fictional. Balances are DEMO credits with no monetary value. There are no payments, withdrawals, investment returns or earning promises.**

## Backend (Milestone 1: accounts and security)

EarnCircle now has a real backend foundation on **Supabase** (Postgres, Auth, Row Level Security). **Milestone 1 covers sign-up, login, profiles and roles only.**

| Area | Status |
|---|---|
| Real sign-up and login (email + password, email confirmation, 18+ check, password reset) | Done (needs your Supabase project, see `supabase/README.md`) |
| Profiles, student/admin roles, consent records, audit log, Row Level Security | Done, with 88 SQL security tests |
| Tasks, submissions, proof uploads | Still DEMO data in the browser (Milestone 2) |
| Referrals, wallet, ledger, withdrawals, notifications | Still DEMO data in the browser (Milestone 2+) |

**Two modes.** If `js/config.js` has empty Supabase values, the app runs in the original local **demo mode**. If you fill them in, sign-up and login use real accounts. In real mode a banner reminds you that tasks, wallet and admin data are still local DEMO data until Milestone 2. Demo credits are never real money and cannot be withdrawn.

**Security rules in place now:** roles live in a database table users cannot write; the browser only ever holds the public (anon) key and refuses to start if it finds a service-role or secret key; date of birth is stored for the age check but cannot be read back through the API; admins are created only by an operator running SQL, and that is logged.

Full setup, admin bootstrap and test instructions: **`supabase/README.md`**. Change history: `docs/schema-changes.md`.

## Run it locally

No install or build step.

**Recommended (local server)**, from inside the `earncircle` folder:

    python3 -m http.server 8000     # Windows: py -m http.server 8000

Then open http://localhost:8000

You can also double-click `index.html`. A local server is more reliable, because some browsers restrict storage and clipboard access for `file://` pages.

## Sample accounts

| Role    | Email                      | How |
|---------|----------------------------|-----|
| Student | `sam@student.example`      | "Continue as demo student" |
| Admin   | `admin@earncircle.example` | "Continue as demo admin" |

There are no passwords. The login session is per browser tab, so you can keep a student in one tab and the admin in another.

## Walkthrough

1. Log in as the demo student, open **Tasks**, pick a task and submit it. It becomes *Pending*.
2. Log out, log in as admin, open **Review** and approve or reject it (rejecting needs a reason).
3. Log back in as the student to see the dashboard and wallet update.
4. Referral test: copy the link in **Referrals**, log out, open the link, sign up, and submit a task as the new student. Sam's referral shows *In review*. Once the admin approves it, Sam gets a one-time 25 DEMO referral reward.

## File structure

    index.html          Landing page (entry point)
    signup.html         Demo registration
    login.html          Demo login
    dashboard.html      Student dashboard
    tasks.html          Task centre
    referrals.html      Referral centre
    wallet.html         Wallet
    admin.html          Admin console (overview, review, tasks, users, transactions, referrals, withdrawals)
    css/base.css        Colours, buttons, forms, states
    css/landing.css     Landing and sign-in pages
    css/app.css         Dashboard layout and components
    js/data.js          Fictional seed data and settings
    js/config.js        Supabase URL + public key (empty = demo mode)
    js/auth-service.js  Real sign-in via Supabase, with demo fallback
    js/store.js         Local demo data layer and business rules
    supabase/           Config, SQL migrations and security tests
    docs/               Schema change record
    js/ui.js            Shared layout, navigation, page guard, states
    js/<page>.js        Logic for each page
    assets/logo.svg     Logo

## Redesign notes (v2)

- New emerald, navy and off-white design system in `css/base.css` (tokens at the top, shared buttons, cards, badges, forms, states).
- Landing page: how it works, sponsored tasks, referrals, benefits, trust, FAQ and footer. No fake statistics or testimonials.
- Student: dashboard with total and pending earnings, available tasks, recent transactions and referral summary. Tasks have a Start task flow, proof fields (description plus optional link) and a **My submissions** tracker with pending, approved and rejected states.
- Referrals: copy and (on supporting phones) native Share button, statistics and history.
- Admin: overview statistics, review queue, task management (create, pause, resume), users, transactions, referral activity and a withdrawals page that explains why there is nothing to manage.
- Keep the `css/`, `js/` and `assets/` folders next to the HTML files. If pages look unstyled, those folders were separated from the HTML.

### Admin features that still need a backend
User suspension, deletion and role changes; manual referral overrides; withdrawal processing; audit logs; sponsor onboarding.

## Reward rules

- A submission starts as *pending*. Only an admin account can approve or reject it, and only once.
- A student can have one active submission per task, and may resubmit after a rejection.
- Available balance equals approved rewards, since nothing can be withdrawn.
- Pending and approved task rewards count against the campaign budget.
- A referral earns nothing at sign-up. It is pending while the friend's first task is in review, and approved once the friend has an approved task.
- Referral rewards are not deducted from campaign budgets.

## Testing states

- **Loading:** a short simulated delay shows placeholders on app pages.
- **Empty:** sign up a new student, search for nonsense in Tasks, or clear the admin queue.
- **Error:** add `?simulate=error` to an app page (e.g. `wallet.html?simulate=error`), open `tasks.html?task=nope`, submit a form with missing fields, or open `admin.html` as a student.
- **Reset:** use "Reset demo data" on the login or sign-up page.

## What is a prototype, and what needs a backend

| Feature | Now (prototype) | Needed for a real product |
|---|---|---|
| Accounts | Email only, no password | Server authentication, email verification, secure sessions, password reset |
| Roles and approval | Checked in browser JavaScript | Server-side authorisation on every request, audit log |
| Data | `localStorage` in one browser | Database shared across users and devices |
| Tasks and submissions | Text only | File uploads, moderation, anti-spam, rate limits |
| Referrals | Link works only in the same browser | Server-tracked codes, fraud and duplicate-account detection |
| Balances | Calculated in the browser | Server-side ledger with tamper-proof, transactional records |
| Campaigns and budgets | Fixed sample campaigns | Sponsor onboarding, contracts, campaign management, server-enforced budgets |
| Withdrawals and payments | Disabled, not implemented | Payment provider, identity checks, tax, accounting and legal review |
| Notifications | On-screen messages | Email or push service |

## Security notes

The role checks stop students approving submissions **through the interface**, but this is **not real security**. Anyone can pick the demo admin account or edit browser storage. Do not use this with real users, personal data or anything of value. All authorisation must move to a server.

Before launching a real version, also get advice on privacy law, rules for users under 18, advertising disclosure for sponsored content, and referral programme regulations.
