
-- ============================================================
-- EarnCircle Milestone 2 / Migration 03
-- Tasks, student submissions and reward reservations
-- ============================================================

-- 1. Types
create type public.task_status as enum (
  'draft',
  'active',
  'paused',
  'closed'
);

create type public.task_submission_status as enum (
  'pending',
  'approved',
  'rejected'
);

-- 2. Tasks
create table public.campaign_tasks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  title text not null,
  description text not null,
  instructions text not null,
  reward_kobo bigint not null check (reward_kobo > 0),
  max_completions integer not null check (max_completions > 0),
  proof_types text[] not null default array['text']::text[],
  proof_instructions text not null default '',
  status public.task_status not null default 'draft',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint task_title_length check (
    char_length(trim(title)) between 3 and 120
  ),
  constraint task_description_length check (
    char_length(trim(description)) between 10 and 3000
  ),
  constraint task_instructions_length check (
    char_length(trim(instructions)) between 5 and 5000
  ),
  constraint task_proof_types_valid check (
    cardinality(proof_types) > 0
  )
);

create index campaign_tasks_campaign_idx
  on public.campaign_tasks(campaign_id);

create index campaign_tasks_status_idx
  on public.campaign_tasks(status);

-- 3. Student submissions
create table public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.campaign_tasks(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  proof jsonb not null,
  status public.task_submission_status not null default 'pending',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),

  constraint submission_proof_is_object check (
    jsonb_typeof(proof) = 'object'
  ),
  constraint submission_review_consistency check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or
    (status in ('approved', 'rejected')
      and reviewed_by is not null
      and reviewed_at is not null)
  ),
  constraint submission_rejection_reason check (
    status <> 'rejected'
    or (
      rejection_reason is not null
      and char_length(trim(rejection_reason)) >= 3
    )
  )
);

create index task_submissions_task_idx
  on public.task_submissions(task_id);

create index task_submissions_user_idx
  on public.task_submissions(user_id);

create index task_submissions_status_idx
  on public.task_submissions(status);

-- A student cannot have two pending submissions for one task.
create unique index one_pending_submission_per_user_task
  on public.task_submissions(task_id, user_id)
  where status = 'pending';

-- Prevent duplicate reward reservations for a submission.
create unique index one_task_reward_reservation
  on public.campaign_budget_entries(reference_type, reference_id)
  where entry_type = 'reserve'
    and reference_type = 'task_submission';

-- 4. Updated-at trigger
create trigger campaign_tasks_touch_updated_at
before update on public.campaign_tasks
for each row execute function private.touch_updated_at();

-- 5. RLS
alter table public.campaign_tasks enable row level security;
alter table public.task_submissions enable row level security;

create policy "Students view active campaign tasks"
on public.campaign_tasks
for select
to authenticated
using (
  public.is_admin()
  or (
    status = 'active'
    and exists (
      select 1
      from public.campaigns c
      where c.id = campaign_tasks.campaign_id
        and c.status = 'active'
        and (c.starts_at is null or c.starts_at <= now())
        and (c.ends_at is null or c.ends_at > now())
    )
  )
);

create policy "Students view own submissions and admins view all"
on public.task_submissions
for select
to authenticated
using (
  user_id = auth.uid()
  or public.is_admin()
);

revoke all on public.campaign_tasks from anon, authenticated;
revoke all on public.task_submissions from anon, authenticated;

grant select on public.campaign_tasks to authenticated;
grant select on public.task_submissions to authenticated;

-- No direct client writes. All changes go through functions.

-- 6. Admin: create a task
create or replace function public.admin_create_campaign_task(
  p_campaign_id uuid,
  p_title text,
  p_description text,
  p_instructions text,
  p_reward_kobo bigint,
  p_max_completions integer,
  p_proof_types text[],
  p_proof_instructions text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_reward_kobo is null or p_reward_kobo <= 0 then
    raise exception 'Reward must be greater than zero';
  end if;

  if p_max_completions is null or p_max_completions <= 0 then
    raise exception 'Completion limit must be greater than zero';
  end if;

  if p_proof_types is null or cardinality(p_proof_types) = 0 then
    raise exception 'At least one proof type is required';
  end if;

  if not exists (
    select 1 from public.campaigns
    where id = p_campaign_id
      and status not in ('completed', 'cancelled')
  ) then
    raise exception 'Campaign not found or unavailable';
  end if;

  insert into public.campaign_tasks (
    campaign_id,
    title,
    description,
    instructions,
    reward_kobo,
    max_completions,
    proof_types,
    proof_instructions,
    created_by
  )
  values (
    p_campaign_id,
    trim(p_title),
    trim(p_description),
    trim(p_instructions),
    p_reward_kobo,
    p_max_completions,
    p_proof_types,
    coalesce(p_proof_instructions, ''),
    auth.uid()
  )
  returning id into v_task_id;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    'campaign.task_created',
    'campaign_task',
    v_task_id::text,
    jsonb_build_object(
      'campaign_id', p_campaign_id,
      'reward_kobo', p_reward_kobo,
      'max_completions', p_max_completions
    )
  );

  return v_task_id;
end;
$$;

-- 7. Admin: update a task
create or replace function public.admin_update_campaign_task(
  p_task_id uuid,
  p_title text,
  p_description text,
  p_instructions text,
  p_reward_kobo bigint,
  p_max_completions integer,
  p_proof_types text[],
  p_proof_instructions text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.campaign_tasks%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_task
  from public.campaign_tasks
  where id = p_task_id
  for update;

  if not found then
    raise exception 'Task not found';
  end if;

  if v_task.status not in ('draft', 'paused') then
    raise exception 'Only draft or paused tasks can be edited';
  end if;

  if p_reward_kobo is null or p_reward_kobo <= 0
    or p_max_completions is null or p_max_completions <= 0 then
    raise exception 'Invalid reward or completion limit';
  end if;

  if p_proof_types is null or cardinality(p_proof_types) = 0 then
    raise exception 'At least one proof type is required';
  end if;

  update public.campaign_tasks
  set
    title = trim(p_title),
    description = trim(p_description),
    instructions = trim(p_instructions),
    reward_kobo = p_reward_kobo,
    max_completions = p_max_completions,
    proof_types = p_proof_types,
    proof_instructions = coalesce(p_proof_instructions, '')
  where id = p_task_id;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    'campaign.task_updated',
    'campaign_task',
    p_task_id::text,
    jsonb_build_object(
      'reward_kobo', p_reward_kobo,
      'max_completions', p_max_completions
    )
  );
end;
$$;

-- 8. Admin: activate, pause or close a task.
-- Activation checks the remaining campaign pool against
-- all active task commitments, including this task.
create or replace function public.admin_set_campaign_task_status(
  p_task_id uuid,
  p_new_status public.task_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.campaign_tasks%rowtype;
  v_remaining bigint;
  v_commitment numeric;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select * into v_task
  from public.campaign_tasks
  where id = p_task_id;

  if not found then
    raise exception 'Task not found';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(v_task.campaign_id::text, 0)
  );

  select * into v_task
  from public.campaign_tasks
  where id = p_task_id
  for update;

  if p_new_status = 'active' then
    if v_task.status not in ('draft', 'paused') then
      raise exception 'Only draft or paused tasks can be activated';
    end if;

    select coalesce(remaining_kobo, 0)
    into v_remaining
    from public.campaign_pool_summary
    where campaign_id = v_task.campaign_id;

    if coalesce(v_remaining, 0) <= 0 then
      raise exception 'Campaign has no available funded pool';
    end if;

    select coalesce(sum(
      t.reward_kobo::numeric *
      greatest(
        t.max_completions - (
          select count(*)::integer
          from public.task_submissions s
          where s.task_id = t.id
            and s.status = 'approved'
        ),
        0
      )
    ), 0)
    into v_commitment
    from public.campaign_tasks t
    where t.campaign_id = v_task.campaign_id
      and (
        t.status = 'active'
        or t.id = p_task_id
      );

    if v_commitment > v_remaining then
      raise exception
        'Task commitments exceed the remaining campaign pool. Reduce task rewards or completion limits, or add verified funding.';
    end if;

  elsif p_new_status = 'paused' then
    if v_task.status <> 'active' then
      raise exception 'Only active tasks can be paused';
    end if;

  elsif p_new_status = 'closed' then
    if v_task.status not in ('active', 'paused', 'draft') then
      raise exception 'Task cannot be closed from its current status';
    end if;

  else
    raise exception 'Unsupported task status change';
  end if;

  update public.campaign_tasks
  set status = p_new_status
  where id = p_task_id;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    'campaign.task_status_changed',
    'campaign_task',
    p_task_id::text,
    jsonb_build_object('new_status', p_new_status)
  );
end;
$$;

-- 9. Student: submit proof for a task
create or replace function public.submit_campaign_task(
  p_task_id uuid,
  p_proof jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.campaign_tasks%rowtype;
  v_campaign public.campaigns%rowtype;
  v_submission_id uuid;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  if public.is_admin() then
    raise exception 'Admin accounts cannot submit student tasks';
  end if;

  if p_proof is null or jsonb_typeof(p_proof) <> 'object'
    or p_proof = '{}'::jsonb then
    raise exception 'Please provide task proof';
  end if;

  select * into v_task
  from public.campaign_tasks
  where id = p_task_id
  for update;

  if not found or v_task.status <> 'active' then
    raise exception 'Task is not available';
  end if;

  select * into v_campaign
  from public.campaigns
  where id = v_task.campaign_id;

  if not found
    or v_campaign.status <> 'active'
    or (v_campaign.starts_at is not null and v_campaign.starts_at > now())
    or (v_campaign.ends_at is not null and v_campaign.ends_at <= now()) then
    raise exception 'Campaign is not currently active';
  end if;

  select count(*)::integer into v_count
  from public.task_submissions
  where task_id = p_task_id
    and status in ('pending', 'approved');

  if v_count >= v_task.max_completions then
    raise exception 'This task has reached its completion limit';
  end if;

  insert into public.task_submissions (
    task_id, user_id, proof
  )
  values (
    p_task_id, auth.uid(), p_proof
  )
  returning id into v_submission_id;

  return v_submission_id;
end;
$$;

-- 10. Admin: approve or reject a submission.
-- Approval reserves the reward exactly once.
create or replace function public.admin_review_task_submission(
  p_submission_id uuid,
  p_approve boolean,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.task_submissions%rowtype;
  v_task public.campaign_tasks%rowtype;
  v_remaining bigint;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  select s.* into v_submission
  from public.task_submissions s
  where s.id = p_submission_id;

  if not found then
    raise exception 'Submission not found';
  end if;

  select * into v_task
  from public.campaign_tasks
  where id = v_submission.task_id;

  perform pg_advisory_xact_lock(
    hashtextextended(v_task.campaign_id::text, 0)
  );

  select * into v_submission
  from public.task_submissions
  where id = p_submission_id
  for update;

  if v_submission.status <> 'pending' then
    raise exception 'This submission has already been reviewed';
  end if;

  if p_approve then
    select coalesce(remaining_kobo, 0)
    into v_remaining
    from public.campaign_pool_summary
    where campaign_id = v_task.campaign_id;

    if coalesce(v_remaining, 0) < v_task.reward_kobo then
      raise exception 'Insufficient remaining campaign funds';
    end if;

    insert into public.campaign_budget_entries (
      campaign_id,
      entry_type,
      amount_kobo,
      reference_type,
      reference_id,
      actor_id,
      metadata
    )
    values (
      v_task.campaign_id,
      'reserve',
      v_task.reward_kobo,
      'task_submission',
      p_submission_id,
      auth.uid(),
      jsonb_build_object(
        'task_id', v_task.id,
        'student_id', v_submission.user_id
      )
    );

    update public.task_submissions
    set
      status = 'approved',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      rejection_reason = null
    where id = p_submission_id;

  else
    if p_rejection_reason is null
      or char_length(trim(p_rejection_reason)) < 3 then
      raise exception 'A rejection reason of at least 3 characters is required';
    end if;

    update public.task_submissions
    set
      status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      rejection_reason = trim(p_rejection_reason)
    where id = p_submission_id;
  end if;

  insert into public.audit_logs (
    actor_id, action, target_type, target_id, metadata
  )
  values (
    auth.uid(),
    case when p_approve
      then 'campaign.task_submission_approved'
      else 'campaign.task_submission_rejected'
    end,
    'task_submission',
    p_submission_id::text,
    jsonb_build_object(
      'task_id', v_task.id,
      'student_id', v_submission.user_id,
      'reward_kobo', v_task.reward_kobo,
      'rejection_reason', case
        when p_approve then null
        else trim(p_rejection_reason)
      end
    )
  );
end;
$$;

-- 11. Function privileges
revoke all on function public.admin_create_campaign_task(
  uuid, text, text, text, bigint, integer, text[], text
) from public, anon;

revoke all on function public.admin_update_campaign_task(
  uuid, text, text, text, bigint, integer, text[], text
) from public, anon;

revoke all on function public.admin_set_campaign_task_status(
  uuid, public.task_status
) from public, anon;

revoke all on function public.submit_campaign_task(
  uuid, jsonb
) from public, anon;

revoke all on function public.admin_review_task_submission(
  uuid, boolean, text
) from public, anon;

grant execute on function public.admin_create_campaign_task(
  uuid, text, text, text, bigint, integer, text[], text
) to authenticated;

grant execute on function public.admin_update_campaign_task(
  uuid, text, text, text, bigint, integer, text[], text
) to authenticated;

grant execute on function public.admin_set_campaign_task_status(
  uuid, public.task_status
) to authenticated;

grant execute on function public.submit_campaign_task(
  uuid, jsonb
) to authenticated;

grant execute on function public.admin_review_task_submission(
  uuid, boolean, text
) to authenticated;

-- ============================================================
-- END MIGRATION 03
-- ============================================================

