
-- =====================================================================
-- Milestone 2 / migration 02: secure campaign administration
-- EarnCircle
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. AUTOMATIC UPDATED_AT
-- ---------------------------------------------------------------------

create trigger campaigns_touch_updated_at
before update on public.campaigns
for each row execute function private.touch_updated_at();


-- ---------------------------------------------------------------------
-- 2. CREATE CAMPAIGN
-- ---------------------------------------------------------------------

create or replace function public.admin_create_campaign(
  p_title text,
  p_description text,
  p_sponsor_name text,
  p_target_pool_kobo bigint default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_title is null
     or char_length(btrim(p_title)) not between 3 and 120 then
    raise exception 'Campaign title must be between 3 and 120 characters';
  end if;

  if p_description is null
     or char_length(btrim(p_description)) not between 10 and 5000 then
    raise exception 'Campaign description must be between 10 and 5000 characters';
  end if;

  if p_sponsor_name is null
     or char_length(btrim(p_sponsor_name)) not between 2 and 120 then
    raise exception 'Sponsor name must be between 2 and 120 characters';
  end if;

  if p_target_pool_kobo is not null and p_target_pool_kobo <= 0 then
    raise exception 'Target pool must be greater than zero';
  end if;

  if p_starts_at is not null
     and p_ends_at is not null
     and p_ends_at <= p_starts_at then
    raise exception 'Campaign end must be after its start';
  end if;

  insert into public.campaigns (
    title, description, sponsor_name,
    target_pool_kobo, starts_at, ends_at, created_by
  )
  values (
    btrim(p_title), btrim(p_description), btrim(p_sponsor_name),
    p_target_pool_kobo, p_starts_at, p_ends_at, auth.uid()
  )
  returning id into v_id;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(), 'campaign.created', 'campaign', v_id::text,
    jsonb_build_object(
      'title', btrim(p_title),
      'sponsor_name', btrim(p_sponsor_name)
    )
  );

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. UPDATE CAMPAIGN
-- ---------------------------------------------------------------------

create or replace function public.admin_update_campaign(
  p_campaign_id uuid,
  p_title text,
  p_description text,
  p_sponsor_name text,
  p_target_pool_kobo bigint,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_title is null
     or char_length(btrim(p_title)) not between 3 and 120 then
    raise exception 'Invalid campaign title';
  end if;

  if p_description is null
     or char_length(btrim(p_description)) not between 10 and 5000 then
    raise exception 'Invalid campaign description';
  end if;

  if p_sponsor_name is null
     or char_length(btrim(p_sponsor_name)) not between 2 and 120 then
    raise exception 'Invalid sponsor name';
  end if;

  if p_target_pool_kobo is not null and p_target_pool_kobo <= 0 then
    raise exception 'Invalid target pool';
  end if;

  if p_starts_at is not null
     and p_ends_at is not null
     and p_ends_at <= p_starts_at then
    raise exception 'Campaign end must be after its start';
  end if;

  update public.campaigns
  set
    title = btrim(p_title),
    description = btrim(p_description),
    sponsor_name = btrim(p_sponsor_name),
    target_pool_kobo = p_target_pool_kobo,
    starts_at = p_starts_at,
    ends_at = p_ends_at
  where id = p_campaign_id
    and status in ('draft', 'paused');

  if not found then
    raise exception 'Campaign not found or cannot be edited in its current status';
  end if;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id
  )
  values (
    auth.uid(), 'campaign.updated', 'campaign', p_campaign_id::text
  );
end;
$$;


-- ---------------------------------------------------------------------
-- 4. RECORD SPONSOR FUNDING
-- ---------------------------------------------------------------------

create or replace function public.admin_record_campaign_funding(
  p_campaign_id uuid,
  p_amount_kobo bigint,
  p_payment_method text default 'bank_transfer',
  p_payment_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_status public.campaign_status;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'Funding amount must be greater than zero';
  end if;

  if p_payment_method not in ('bank_transfer', 'other') then
    raise exception 'Invalid payment method';
  end if;

  select status into v_status
  from public.campaigns
  where id = p_campaign_id
  for update;

  if not found then
    raise exception 'Campaign not found';
  end if;

  if v_status not in ('draft', 'pending_funding', 'paused') then
    raise exception 'Funding cannot be recorded for this campaign status';
  end if;

  insert into public.campaign_funding (
    campaign_id, amount_kobo, payment_method,
    payment_reference, recorded_by
  )
  values (
    p_campaign_id, p_amount_kobo, p_payment_method,
    nullif(btrim(p_payment_reference), ''), auth.uid()
  )
  returning id into v_id;

  update public.campaigns
  set status = 'pending_funding'
  where id = p_campaign_id
    and status = 'draft';

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(), 'campaign.funding_recorded',
    'campaign_funding', v_id::text,
    jsonb_build_object(
      'campaign_id', p_campaign_id,
      'amount_kobo', p_amount_kobo
    )
  );

  return v_id;
end;
$$;


-- ---------------------------------------------------------------------
-- 5. VERIFY OR REJECT FUNDING
-- ---------------------------------------------------------------------

create or replace function public.admin_review_campaign_funding(
  p_funding_id uuid,
  p_approve boolean,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_funding public.campaign_funding%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_funding
  from public.campaign_funding
  where id = p_funding_id
  for update;

  if not found then
    raise exception 'Funding record not found';
  end if;

  if v_funding.status <> 'pending' then
    raise exception 'This funding record has already been reviewed';
  end if;

  if p_approve then
    update public.campaign_funding
    set
      status = 'verified',
      verified_by = auth.uid(),
      verified_at = now(),
      rejection_reason = null
    where id = p_funding_id;
  else
    if p_rejection_reason is null
       or char_length(btrim(p_rejection_reason)) < 3 then
      raise exception 'A rejection reason is required';
    end if;

    update public.campaign_funding
    set
      status = 'rejected',
      rejection_reason = btrim(p_rejection_reason)
    where id = p_funding_id;
  end if;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    case when p_approve
      then 'campaign.funding_verified'
      else 'campaign.funding_rejected'
    end,
    'campaign_funding',
    p_funding_id::text,
    jsonb_build_object(
      'campaign_id', v_funding.campaign_id,
      'amount_kobo', v_funding.amount_kobo,
      'reason', case
        when p_approve then null
        else btrim(p_rejection_reason)
      end
    )
  );
end;
$$;


-- ---------------------------------------------------------------------
-- 6. CHANGE CAMPAIGN STATUS
-- ---------------------------------------------------------------------

create or replace function public.admin_set_campaign_status(
  p_campaign_id uuid,
  p_new_status public.campaign_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status public.campaign_status;
  v_funded_kobo bigint;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_new_status not in ('active', 'paused', 'completed') then
    raise exception 'Unsupported status transition';
  end if;

  select status into v_old_status
  from public.campaigns
  where id = p_campaign_id
  for update;

  if not found then
    raise exception 'Campaign not found';
  end if;

  if p_new_status = 'active' then
    if v_old_status not in ('draft', 'pending_funding', 'paused') then
      raise exception 'Campaign cannot be activated from its current status';
    end if;

    select coalesce(sum(amount_kobo), 0)
    into v_funded_kobo
    from public.campaign_funding
    where campaign_id = p_campaign_id
      and status = 'verified';

    if v_funded_kobo <= 0 then
      raise exception 'Campaign needs verified funding before publishing';
    end if;

    if exists (
      select 1
      from public.campaigns
      where id = p_campaign_id
        and ends_at is not null
        and ends_at <= now()
    ) then
      raise exception 'Campaign end date has already passed';
    end if;

  elsif p_new_status = 'paused' then
    if v_old_status <> 'active' then
      raise exception 'Only active campaigns can be paused';
    end if;

  elsif p_new_status = 'completed' then
    if v_old_status not in ('active', 'paused') then
      raise exception 'Only active or paused campaigns can be completed';
    end if;
  end if;

  update public.campaigns
  set status = p_new_status
  where id = p_campaign_id;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(), 'campaign.status_changed',
    'campaign', p_campaign_id::text,
    jsonb_build_object(
      'old_status', v_old_status,
      'new_status', p_new_status
    )
  );
end;
$$;


-- ---------------------------------------------------------------------
-- 7. SET CAMPAIGN COVER IMAGE
-- ---------------------------------------------------------------------

create or replace function public.admin_set_campaign_cover(
  p_campaign_id uuid,
  p_cover_image_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_cover_image_path is null
     or char_length(btrim(p_cover_image_path)) = 0 then
    raise exception 'Image path is required';
  end if;

  if not exists (
    select 1
    from storage.objects
    where bucket_id = 'campaign-covers'
      and name = p_cover_image_path
  ) then
    raise exception 'Campaign image does not exist in storage';
  end if;

  update public.campaigns
  set cover_image_path = p_cover_image_path
  where id = p_campaign_id
    and status in ('draft', 'paused');

  if not found then
    raise exception 'Campaign not found or cannot be edited in its current status';
  end if;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(), 'campaign.cover_updated',
    'campaign', p_campaign_id::text,
    jsonb_build_object('image_path', p_cover_image_path)
  );
end;
$$;


-- ---------------------------------------------------------------------
-- 8. DATE-AWARE CAMPAIGN VISIBILITY
--
-- The original policy already lets students see active campaigns.
-- This additional restrictive policy narrows student visibility to
-- campaigns within their start/end dates. Admins remain unaffected.
-- ---------------------------------------------------------------------

create policy "Restrict student campaign visibility by dates"
on public.campaigns
as restrictive
for select
to authenticated
using (
  public.is_admin()
  or (
    status = 'active'
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  )
);


-- ---------------------------------------------------------------------
-- 9. FUNCTION PRIVILEGES
-- ---------------------------------------------------------------------

revoke all on function public.admin_create_campaign(
  text, text, text, bigint, timestamptz, timestamptz
) from public, anon;

revoke all on function public.admin_update_campaign(
  uuid, text, text, text, bigint, timestamptz, timestamptz
) from public, anon;

revoke all on function public.admin_record_campaign_funding(
  uuid, bigint, text, text
) from public, anon;

revoke all on function public.admin_review_campaign_funding(
  uuid, boolean, text
) from public, anon;

revoke all on function public.admin_set_campaign_status(
  uuid, public.campaign_status
) from public, anon;

revoke all on function public.admin_set_campaign_cover(
  uuid, text
) from public, anon;


grant execute on function public.admin_create_campaign(
  text, text, text, bigint, timestamptz, timestamptz
) to authenticated;

grant execute on function public.admin_update_campaign(
  uuid, text, text, text, bigint, timestamptz, timestamptz
) to authenticated;

grant execute on function public.admin_record_campaign_funding(
  uuid, bigint, text, text
) to authenticated;

grant execute on function public.admin_review_campaign_funding(
  uuid, boolean, text
) to authenticated;

grant execute on function public.admin_set_campaign_status(
  uuid, public.campaign_status
) to authenticated;

grant execute on function public.admin_set_campaign_cover(
  uuid, text
) to authenticated;

-- =====================================================================
-- END MILESTONE 2 / MIGRATION 02
-- =====================================================================
