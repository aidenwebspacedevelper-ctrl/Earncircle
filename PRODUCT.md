# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: students in Nigeria at launch — typically university-age, currently gated at 18+ in the prototype — who want to turn short blocks of spare time into real cash and useful skills. Longer term the confirmed audience is any student globally who meets their market's legal age minimum.

Secondary roles confirmed by the product model: sponsors who fund campaigns to get verified student insight, and admins who review submissions.

## Product Purpose

EarnCircle connects students with short, sponsor-funded tasks and pays real cash for work an admin has approved, while giving sponsors verified, human-reviewed student insight instead of unverified panel or bot traffic. It exists to make paid student activity trustworthy for both sides: students see requirements and reward up front, and sponsors pay only for activity that has been checked.

Success for the first launch means students complete tasks and get paid, and sponsors fund repeat campaigns.

## Positioning

Verified student insight: every paid task is real work by a real student, reviewed by a human admin before any reward, so sponsor budget only reaches activity that has been checked. This trades the reach-and-volume claim of survey and cashback products for authenticity and review quality. The claim is pre-launch and not yet proven in market.

## Operating Context

Students work on phones between classes; tasks are short (currently 5–30 minutes) and ask for written proof (a description plus an optional link). Admins clear a review queue, approving or rejecting with feedback, and rejected work can be resubmitted. Sponsors fund campaigns with fixed budgets and manage tasks.

The prototype runs in two modes: browser-local demo data, or real Supabase accounts with demo task/wallet data still local. Real launch adds cash payouts, which brings payment providers, identity/KYC, tax and accounting handling, and legal review per market.

## Capabilities and Constraints

Current, working:

- Real sign-up and login on Supabase (email + password, email confirmation, password reset), profiles, student/admin roles, consent records, an append-only audit log, Row Level Security, and 88 SQL security tests.
- Browser-demo flows for tasks, submissions, referrals, wallet and notifications, plus an admin console covering overview, review, task management, users, transactions, referrals and withdrawals.

Confirmed durable constraints:

- **Admin-only human review:** students never approve their own submissions; review is a separate admin action.
- **Supabase security model:** roles live in the database, RLS enforces access, and the browser holds only the public anon key and refuses a service-role or secret key.

Pre-launch changes from the prototype:

- Real cash payouts replace DEMO credits.
- The age floor follows the law of each market; the current prototype enforces 18+.
- Fictional sample data is a placeholder to be replaced by real campaigns and users.

Open decisions: payout provider and rails, identity/KYC scope, sponsor contracts and onboarding, tax and accounting handling, and the Milestone 2+ backend for tasks, submissions, referrals, wallet and withdrawals.

## Brand Commitments

Rebrand open: no name, logo, voice or visual identity is binding for launch. The current name EarnCircle, `assets/logo.svg` and the plain-spoken demo copy are incumbent placeholders, free to be replaced.

## Evidence on Hand

- `js/data.js`: fictional seed data — 3 campaigns, 7 tasks, 7 submissions, 2 referrals, all explicitly invented.
- `README.md`: documented flows, reward rules, test states, security notes and a table of what is still front-end-only.
- `supabase/migrations/` and `supabase/tests/01_auth_roles_rls.sql`: Milestone 1 schema and 88 security checks.
- `assets/logo.svg`: incumbent logo.

No real sponsors, testimonials, user numbers, revenue or payout records exist yet — do not fabricate them.

## Product Principles

1. Verified work before reward: no payout until an admin has approved the submission.
2. Sponsor money buys authentic student insight, not vanity reach.
3. Security is server-side truth: roles, budgets and money rules belong in the database, never the browser.
4. Pay for real work transparently: requirements, reward and status are visible before and after the task.
5. Earn trust market by market: prove completion and sponsor renewal in Nigeria before expanding.
