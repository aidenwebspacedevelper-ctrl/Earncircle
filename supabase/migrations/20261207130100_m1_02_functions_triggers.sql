-- =====================================================================
-- Milestone 1 / migration 02: functions and triggers
-- Everything sensitive is SECURITY DEFINER with a pinned search_path and
-- lives in the `private` schema, which the API never exposes.
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Functions must not be executable by everyone by default.
-- (PUBLIC's implicit EXECUTE is a global default, so it needs the global form.)
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public  revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema private revoke execute on functions from anon, authenticated;
-- Tables must not be readable/writable by API roles by default (explicit grants only).
alter default privileges for role postgres in schema public  revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public  revoke all on sequences from anon, authenticated;

-- ---------------------------------------------------------------------
-- Legal text versions recorded at signup. Update when the documents change.
-- ---------------------------------------------------------------------
create function private.current_terms_version()   returns text language sql immutable set search_path = '' as $$ select '2026-12-draft' $$;
create function private.current_privacy_version() returns text language sql immutable set search_path = '' as $$ select '2026-12-draft' $$;

-- ---------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Signup: create profile, student role and consent records.
-- Validates metadata sent by the client. The role is NEVER taken from client data.
-- Any failure aborts the signup, so no half-created accounts exist.
-- ---------------------------------------------------------------------
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name  text;
  v_dob   date;
  v_terms boolean;
begin
  v_name := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  if char_length(v_name) not between 2 and 60 then
    raise exception 'invalid_full_name' using errcode = '22023';
  end if;

  begin
    v_dob := (new.raw_user_meta_data ->> 'date_of_birth')::date;
  exception when others then
    raise exception 'invalid_date_of_birth' using errcode = '22023';
  end;
  if v_dob is null then
    raise exception 'invalid_date_of_birth' using errcode = '22023';
  end if;
  if v_dob > (current_date - interval '18 years')::date then
    raise exception 'must_be_18_or_older' using errcode = '22023';
  end if;

  begin
    v_terms := coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false);
  exception when others then
    v_terms := false;
  end;
  if not v_terms then
    raise exception 'terms_not_accepted' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name, date_of_birth, email_verified_at)
  values (new.id, v_name, v_dob, new.email_confirmed_at);

  insert into public.user_roles (user_id, role) values (new.id, 'student');

  insert into public.consents (user_id, kind, version) values
    (new.id, 'terms',   private.current_terms_version()),
    (new.id, 'privacy', private.current_privacy_version());

  insert into public.audit_logs (actor_id, action, target_type, target_id)
  values (new.id, 'account.created', 'user', new.id::text);

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Keep profiles.email_verified_at in step with Supabase's confirmation.
-- Users cannot set this column themselves (no column grant).
-- ---------------------------------------------------------------------
create function private.sync_email_verified() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and old.email_confirmed_at is distinct from new.email_confirmed_at then
    update public.profiles set email_verified_at = new.email_confirmed_at where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function private.sync_email_verified();

-- ---------------------------------------------------------------------
-- Audit trail for role changes (who changed what; actor is null when an
-- operator runs SQL directly, which is itself recorded as 'sql').
-- ---------------------------------------------------------------------
create function private.audit_role_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_row   public.user_roles;
begin
  if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (v_actor,
          case when tg_op = 'DELETE' then 'role.revoked' else 'role.granted' end,
          'user', v_row.user_id::text,
          jsonb_build_object('role', v_row.role, 'via', case when v_actor is null then 'sql' else 'api' end));
  return null;
end $$;

create trigger user_roles_audit
  after insert or delete on public.user_roles
  for each row execute function private.audit_role_change();

-- ---------------------------------------------------------------------
-- Append-only guards (apply even to operators).
-- ---------------------------------------------------------------------
create function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% on % is not allowed: table is append-only', tg_op, tg_table_name using errcode = '42501';
end $$;

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function private.forbid_change();

create trigger consents_no_update
  before update on public.consents
  for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------
-- Role helper used by RLS policies. Reports only on the caller.
-- A suspended admin is not an admin.
-- ---------------------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles   p on p.id = r.user_id
    where r.user_id = (select auth.uid())
      and r.role    = 'admin'
      and p.status  = 'active'
  );
$$;
revoke execute on function public.is_admin() from public, anon;
grant  execute on function public.is_admin() to authenticated;
