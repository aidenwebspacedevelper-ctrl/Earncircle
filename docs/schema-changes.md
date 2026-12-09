# Schema change record

Every database change is a numbered migration in `supabase/migrations/`. Never edit an applied migration; add a new one and record it here.

| Migration | Milestone | Summary |
|---|---|---|
| `20261207130000_m1_01_schema_roles_profiles.sql` | 1 | Enums `app_role`, `account_status`. Tables `profiles`, `user_roles`, `consents`, `audit_logs` with constraints (18+ DOB check, name and phone formats, append-only intent). |
| `20261207130100_m1_02_functions_triggers.sql` | 1 | `private` schema (not exposed by the API). Default privileges tightened. Signup trigger `handle_new_user` (validates metadata, creates profile, student role, consents, audit row). Email-confirmation sync. Role-change audit trigger. Append-only guards on `audit_logs` and `consents`. `public.is_admin()`. |
| `20261207130200_m1_03_rls_and_privileges.sql` | 1 | RLS enabled on all four tables. Column-level grants (no `date_of_birth` access; users may update only `full_name` and `phone`). Owner-only and admin-read policies. No client write access to roles, consents or audit logs. |

## Planned (not yet created)
Milestone 2 onward: campaigns, tasks, submissions, proof files, referrals, ledger, wallet, withdrawals, notifications.
