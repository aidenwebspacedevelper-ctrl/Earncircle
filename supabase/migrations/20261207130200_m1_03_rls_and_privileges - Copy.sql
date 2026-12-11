-- =====================================================================
-- Milestone 1 / migration 03: Row Level Security and privileges
-- Principle: deny by default. Clients get SELECT on a few columns and
-- UPDATE on two profile columns. Nothing else. Roles, consents and audit
-- logs are written only by database-side code.
-- =====================================================================

alter table public.profiles   enable row level security;
alter table public.user_roles enable row level security;
alter table public.consents   enable row level security;
alter table public.audit_logs enable row level security;

-- Start from zero: remove anything inherited from Supabase default grants.
revoke all on public.profiles, public.user_roles, public.consents, public.audit_logs from public, anon, authenticated;
revoke all on sequence public.audit_logs_id_seq from public, anon, authenticated;

-- ---------------- profiles ----------------
-- Column-level grants: date_of_birth, and every other unlisted column, are unreadable.
grant select (id, full_name, phone, email_verified_at, status, created_at, updated_at)
  on public.profiles to authenticated;
-- Users may edit ONLY these two columns. status, email_verified_at, id, date_of_birth cannot be changed.
grant update (full_name, phone) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_admin on public.profiles
  for select to authenticated
  using ((select public.is_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------- user_roles ----------------
grant select on public.user_roles to authenticated;

create policy user_roles_select_own on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_roles_select_admin on public.user_roles
  for select to authenticated
  using ((select public.is_admin()));
-- No INSERT / UPDATE / DELETE policies and no such grants: roles cannot be changed through the API.

-- ---------------- consents ----------------
grant select on public.consents to authenticated;

create policy consents_select_own on public.consents
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------- audit_logs ----------------
grant select on public.audit_logs to authenticated;

create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using ((select public.is_admin()));
