-- =====================================================================
-- Milestone 1 / migration 01: core identity tables
--   profiles, user_roles, consents, audit_logs
-- No task, referral, wallet or ledger tables exist yet (Milestone 2+).
-- =====================================================================

create type public.app_role       as enum ('student', 'admin');
create type public.account_status as enum ('active', 'suspended');

-- ---------------------------------------------------------------------
-- profiles: one row per auth user. Holds only what the product needs.
-- Email is NOT duplicated here; it lives in auth.users.
-- ---------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  full_name         text        not null
                      constraint profiles_full_name_len check (char_length(btrim(full_name)) between 2 and 60),
  phone             text
                      constraint profiles_phone_format check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  -- Used only to enforce the 18+ rule. Never readable through the API (see RLS migration).
  date_of_birth     date        not null
                      constraint profiles_adult_only check (
                        date_of_birth >= date '1900-01-01'
                        and date_of_birth <= (current_date - interval '18 years')::date),
  email_verified_at timestamptz,
  status            public.account_status not null default 'active',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
comment on table  public.profiles is 'One row per user. Created only by the signup trigger.';
comment on column public.profiles.date_of_birth is 'Age check only. Excluded from API column grants.';

-- ---------------------------------------------------------------------
-- user_roles: the ONLY source of authority. Never user-editable.
-- ---------------------------------------------------------------------
create table public.user_roles (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid        references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
comment on table public.user_roles is 'Roles. Written only by the signup trigger or by an operator with database access.';

-- ---------------------------------------------------------------------
-- consents: what the user agreed to, and which version. Append-only.
-- ---------------------------------------------------------------------
create table public.consents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  kind        text        not null check (kind in ('terms', 'privacy')),
  version     text        not null check (char_length(version) between 1 and 40),
  accepted_at timestamptz not null default now(),
  unique (user_id, kind, version)
);

-- ---------------------------------------------------------------------
-- audit_logs: append-only record of sensitive events.
-- actor_id deliberately has no foreign key so history survives deletions.
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  action      text        not null,
  target_type text,
  target_id   text,
  metadata    jsonb       not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_target_idx     on public.audit_logs (target_type, target_id);
create index consents_user_idx         on public.consents (user_id);
