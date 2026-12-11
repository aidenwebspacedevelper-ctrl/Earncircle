
-- =====================================================================
-- Milestone 2 / migration 01: campaigns, funding and budget tracking
-- EarnCircle
--
-- Campaigns can contain multiple tasks (tasks are added in a later
-- migration). All tasks in a campaign share its funded prize pool.
--
-- No direct client-side financial writes are permitted.
-- Secure admin functions will be added in the next backend stage.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ENUM TYPES
-- ---------------------------------------------------------------------

create type public.campaign_status as enum (
  'draft',
  'pending_funding',
  'active',
  'paused',
  'completed',
  'cancelled'
);

create type public.campaign_funding_status as enum (
  'pending',
  'verified',
  'rejected'
);

create type public.campaign_budget_entry_type as enum (
  'reserve',
  'release',
  'payout'
);

-- ---------------------------------------------------------------------
-- 2. CAMPAIGNS
-- ---------------------------------------------------------------------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),

  title text not null
    constraint campaigns_title_len
    check (char_length(btrim(title)) between 3 and 120),

  description text not null
    constraint campaigns_description_len
    check (char_length(btrim(description)) between 10 and 5000),

  sponsor_name text not null
    constraint campaigns_sponsor_name_len
    check (char_length(btrim(sponsor_name)) between 2 and 120),

  -- Path inside the campaign-covers Supabase Storage bucket.
  cover_image_path text,

  -- Optional intended funding target, stored in kobo.
  target_pool_kobo bigint
    check (target_pool_kobo is null or target_pool_kobo > 0),

  currency text not null default 'NGN'
    check (currency = 'NGN'),

  status public.campaign_status not null default 'draft',

  starts_at timestamptz,
  ends_at timestamptz,

  created_by uuid references auth.users(id) on delete set null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint campaigns_valid_dates
    check (
      starts_at is null
      or ends_at is null
      or ends_at > starts_at
    )
);

create index campaigns_status_idx
  on public.campaigns(status);

create index campaigns_created_at_idx
  on public.campaigns(created_at desc);

create index campaigns_dates_idx
  on public.campaigns(starts_at, ends_at);

comment on table public.campaigns is
  'Sponsored campaigns. Multiple tasks can share one campaign budget.';

comment on column public.campaigns.cover_image_path is
  'Supabase Storage object path in campaign-covers, not an arbitrary URL.';

comment on column public.campaigns.target_pool_kobo is
  'Optional target funding amount. Actual funding comes from verified funding records.';

-- ---------------------------------------------------------------------
-- 3. CAMPAIGN FUNDING
-- ---------------------------------------------------------------------

create table public.campaign_funding (
  id uuid primary key default gen_random_uuid(),

  campaign_id uuid not null
    references public.campaigns(id) on delete restrict,

  amount_kobo bigint not null
    check (amount_kobo > 0),

  payment_method text not null default 'bank_transfer'
    check (payment_method in ('bank_transfer', 'other')),

  payment_reference text,

  status public.campaign_funding_status not null default 'pending',

  recorded_by uuid references auth.users(id) on delete set null,

  verified_by uuid references auth.users(id) on delete set null,

  verified_at timestamptz,

  rejection_reason text,

  created_at timestamptz not null default now(),

  constraint campaign_funding_verification_consistency
    check (
      (status = 'verified' and verified_at is not null and verified_by is not null)
      or
      (status <> 'verified' and verified_at is null and verified_by is null)
    ),

  constraint campaign_funding_rejection_consistency
    check (
      (status = 'rejected' and rejection_reason is not null)
      or
      (status <> 'rejected' and rejection_reason is null)
    )
);

create index campaign_funding_campaign_idx
  on public.campaign_funding(campaign_id);

create index campaign_funding_status_idx
  on public.campaign_funding(status);

comment on table public.campaign_funding is
  'Sponsor payments. Only verified payments count towards the campaign pool.';

-- ---------------------------------------------------------------------
-- 4. CAMPAIGN BUDGET ENTRIES
--
-- Append-only financial events:
-- reserve = money committed to an approved reward
-- release = a previous reservation returned to available funds
-- payout  = a reserved reward actually paid/credited
--
-- A payout moves money from reserved to spent. It does not subtract
-- the same money from the available pool a second time.
-- ---------------------------------------------------------------------

create table public.campaign_budget_entries (
  id uuid primary key default gen_random_uuid(),

  campaign_id uuid not null
    references public.campaigns(id) on delete restrict,

  entry_type public.campaign_budget_entry_type not null,

  amount_kobo bigint not null
    check (amount_kobo > 0),

  reference_type text not null
    check (char_length(btrim(reference_type)) between 1 and 40),

  reference_id uuid not null,

  actor_id uuid references auth.users(id) on delete set null,

  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now()
);

create index campaign_budget_entries_campaign_idx
  on public.campaign_budget_entries(campaign_id, created_at);

create index campaign_budget_entries_reference_idx
  on public.campaign_budget_entries(reference_type, reference_id);

comment on table public.campaign_budget_entries is
  'Append-only record of campaign reward reservations, releases and payouts.';

-- Prevent financial history from being edited or deleted.
create trigger campaign_budget_entries_append_only
before update or delete on public.campaign_budget_entries
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------
-- 5. CAMPAIGN POOL SUMMARY
--
-- The displayed remaining pool is calculated, not manually edited:
--
-- Available = verified funding - reservations + releases
-- Reserved  = reservations - releases - payouts
-- Paid      = payouts
--
-- This view exposes aggregate totals, not individual sponsor payments.
-- ---------------------------------------------------------------------

create or replace view public.campaign_pool_summary as
select
  c.id as campaign_id,

  coalesce(f.funded_kobo, 0)::bigint as funded_kobo,

  coalesce(b.reserved_total_kobo, 0)::bigint
    as reserved_total_kobo,

  coalesce(b.released_total_kobo, 0)::bigint
    as released_total_kobo,

  coalesce(b.paid_total_kobo, 0)::bigint
    as paid_total_kobo,

  (
    coalesce(f.funded_kobo, 0)
    - coalesce(b.reserved_total_kobo, 0)
    + coalesce(b.released_total_kobo, 0)
  )::bigint as remaining_kobo,

  (
    coalesce(b.reserved_total_kobo, 0)
    - coalesce(b.released_total_kobo, 0)
    - coalesce(b.paid_total_kobo, 0)
  )::bigint as committed_kobo,

  coalesce(b.paid_total_kobo, 0)::bigint as spent_kobo

from public.campaigns c

left join lateral (
  select sum(cf.amount_kobo) as funded_kobo
  from public.campaign_funding cf
  where cf.campaign_id = c.id
    and cf.status = 'verified'
) f on true

left join lateral (
  select
    coalesce(
      sum(amount_kobo) filter (where entry_type = 'reserve'), 0
    ) as reserved_total_kobo,

    coalesce(
      sum(amount_kobo) filter (where entry_type = 'release'), 0
    ) as released_total_kobo,

    coalesce(
      sum(amount_kobo) filter (where entry_type = 'payout'), 0
    ) as paid_total_kobo

  from public.campaign_budget_entries
  where campaign_id = c.id
) b on true

where c.status = 'active'
   or public.is_admin();

comment on view public.campaign_pool_summary is
  'Aggregate campaign pool totals for active campaigns and admins.';

-- ---------------------------------------------------------------------
-- 6. SUPABASE STORAGE BUCKET FOR CAMPAIGN IMAGES
-- ---------------------------------------------------------------------

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'campaign-covers',
  'campaign-covers',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- Public campaign images can be viewed without admin privileges.
-- Only admins can upload, replace or delete campaign images.

create policy "Campaign covers are publicly viewable"
on storage.objects
for select
to public
using (bucket_id = 'campaign-covers');

create policy "Admins upload campaign covers"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'campaign-covers'
  and public.is_admin()
);

create policy "Admins update campaign covers"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'campaign-covers'
  and public.is_admin()
)
with check (
  bucket_id = 'campaign-covers'
  and public.is_admin()
);

create policy "Admins delete campaign covers"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'campaign-covers'
  and public.is_admin()
);

-- ---------------------------------------------------------------------
-- 7. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------

alter table public.campaigns enable row level security;
alter table public.campaign_funding enable row level security;
alter table public.campaign_budget_entries enable row level security;

-- Campaigns: authenticated students see active campaigns.
-- Admins can see all campaigns.
create policy "Users view active campaigns and admins view all"
on public.campaigns
for select
to authenticated
using (
  status = 'active'
  or public.is_admin()
);

-- Funding: admin-only visibility.
create policy "Admins view campaign funding"
on public.campaign_funding
for select
to authenticated
using (public.is_admin());

-- Budget events: admin-only visibility.
create policy "Admins view campaign budget entries"
on public.campaign_budget_entries
for select
to authenticated
using (public.is_admin());

-- ---------------------------------------------------------------------
-- 8. PRIVILEGES
--
-- No direct client-side inserts, updates or deletes.
-- Secure database functions will perform these operations later.
-- ---------------------------------------------------------------------

revoke all on public.campaigns
  from public, anon, authenticated;

revoke all on public.campaign_funding
  from public, anon, authenticated;

revoke all on public.campaign_budget_entries
  from public, anon, authenticated;

grant select on public.campaigns to authenticated;
grant select on public.campaign_funding to authenticated;
grant select on public.campaign_budget_entries to authenticated;

revoke all on public.campaign_pool_summary
  from public, anon, authenticated;

grant select on public.campaign_pool_summary to authenticated;

-- ---------------------------------------------------------------------
-- END MILESTONE 2 / MIGRATION 01
-- ---------------------------------------------------------------------


