-- Milestone 1 security tests: unauthorised access, role escalation, signup validation.
-- Runs inside one transaction that is rolled back. Exit status is non-zero on any failure.
\set ON_ERROR_STOP on
begin;

create schema tests;
create table tests.results (n serial, name text not null, ok boolean not null, detail text);

create function tests.check(label text, ok boolean, detail text default null) returns void
language plpgsql as $$ begin insert into tests.results(name, ok, detail) values (label, coalesce(ok,false), detail); end $$;

-- Run a statement as a given role/user; return 'OK' or the SQLSTATE it failed with.
create function tests.try(uid uuid, stmt text, as_role text default 'authenticated') returns text
language plpgsql as $$
declare st text := 'OK';
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('role', as_role, true);
  begin execute stmt; exception when others then st := sqlstate; end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  return st;
end $$;

-- Run a single-value query as a role/user; return the value as text or 'ERR:<sqlstate>'.
create function tests.val(uid uuid, q text, as_role text default 'authenticated') returns text
language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('role', as_role, true);
  begin execute q into v; exception when others then v := 'ERR:' || sqlstate; end;
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  return v;
end $$;

create function tests.expect(label text, actual text, expected text) returns void
language plpgsql as $$ begin
  perform tests.check(label, actual is not distinct from expected, 'expected=' || coalesce(expected,'NULL') || ' actual=' || coalesce(actual,'NULL'));
end $$;

-- ---------- fixtures: users created the way Supabase Auth creates them ----------
\set alice '''aaaaaaaa-0000-0000-0000-000000000001'''
\set bob   '''bbbbbbbb-0000-0000-0000-000000000002'''
\set carol '''cccccccc-0000-0000-0000-000000000003'''
\set dave  '''dddddddd-0000-0000-0000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
 (:alice, 'alice@example.test', '{"full_name":"Alice Adeyemi","date_of_birth":"1999-05-01","terms_accepted":true}'),
 (:bob,   'bob@example.test',   '{"full_name":"Bob Okafor","date_of_birth":"2000-01-15","terms_accepted":true}'),
 (:carol, 'carol@example.test', '{"full_name":"Carol Admin","date_of_birth":"1990-03-03","terms_accepted":true}');

-- ===== 1. Signup trigger creates exactly the right rows =====
select tests.expect('signup: profile created', (select count(*)::text from public.profiles where id = :alice), '1');
select tests.expect('signup: role is student only', (select string_agg(role::text, ',') from public.user_roles where user_id = :alice), 'student');
select tests.expect('signup: two consent records', (select count(*)::text from public.consents where user_id = :alice), '2');
select tests.expect('signup: audit row written', (select count(*)::text from public.audit_logs where action = 'account.created' and target_id = :alice), '1');

-- ===== 2. Signup validation (18+, terms, name, DOB) =====
select tests.expect('signup rejects under-18 (17y 11m)',
  tests.try(null, format($f$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'u18@example.test','{"full_name":"Young Person","date_of_birth":"%s","terms_accepted":true}')$f$, (current_date - interval '17 years 11 months')::date), 'postgres'), '22023');
select tests.expect('signup rejects future date of birth',
  tests.try(null, format($f$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'fut@example.test','{"full_name":"Future Person","date_of_birth":"%s","terms_accepted":true}')$f$, (current_date + 1)::date), 'postgres'), '22023');
select tests.expect('signup rejects missing terms',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'t1@example.test','{"full_name":"No Terms","date_of_birth":"1999-01-01"}')$q$, 'postgres'), '22023');
select tests.expect('signup rejects terms=false',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'t2@example.test','{"full_name":"No Terms","date_of_birth":"1999-01-01","terms_accepted":false}')$q$, 'postgres'), '22023');
select tests.expect('signup rejects non-boolean terms',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'t3@example.test','{"full_name":"No Terms","date_of_birth":"1999-01-01","terms_accepted":"maybe"}')$q$, 'postgres'), '22023');
select tests.expect('signup rejects 1-character name',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'n1@example.test','{"full_name":"A","date_of_birth":"1999-01-01","terms_accepted":true}')$q$, 'postgres'), '22023');
select tests.expect('signup rejects missing date of birth',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'d1@example.test','{"full_name":"No Birthday","terms_accepted":true}')$q$, 'postgres'), '22023');
select tests.expect('signup rejects garbage date of birth',
  tests.try(null, $q$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'d2@example.test','{"full_name":"Bad Date","date_of_birth":"not-a-date","terms_accepted":true}')$q$, 'postgres'), '22023');
select tests.expect('signup allows exactly 18 today (boundary)',
  tests.try(null, format($f$insert into auth.users(id,email,raw_user_meta_data) values (gen_random_uuid(),'edge@example.test','{"full_name":"Just Eighteen","date_of_birth":"%s","terms_accepted":true}')$f$, (current_date - interval '18 years')::date), 'postgres'), 'OK');
select tests.expect('failed signups leave no orphan profiles',
  (select count(*)::text from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id)), '0');

-- ===== 3. Role escalation through signup metadata =====
insert into auth.users (id, email, raw_user_meta_data) values
 (:dave, 'dave@example.test', '{"full_name":"Dave Sneaky","date_of_birth":"1998-02-02","terms_accepted":true,"role":"admin","is_admin":true,"roles":["admin"]}');
select tests.expect('metadata cannot grant admin at signup', (select string_agg(role::text, ',') from public.user_roles where user_id = :dave), 'student');

-- ===== 4. Anonymous access is fully denied =====
select tests.expect('anon cannot read profiles',   tests.try(null, 'select id from public.profiles',   'anon'), '42501');
select tests.expect('anon cannot read user_roles', tests.try(null, 'select * from public.user_roles',  'anon'), '42501');
select tests.expect('anon cannot read consents',   tests.try(null, 'select * from public.consents',    'anon'), '42501');
select tests.expect('anon cannot read audit_logs', tests.try(null, 'select * from public.audit_logs',  'anon'), '42501');
select tests.expect('anon cannot insert profile',  tests.try(null, format('insert into public.profiles(id,full_name,date_of_birth) values (gen_random_uuid(),''Anon Person'',''1990-01-01'')'), 'anon'), '42501');
select tests.expect('anon cannot call is_admin()', tests.try(null, 'select public.is_admin()', 'anon'), '42501');

-- ===== 5. Students: own data only =====
select tests.expect('alice sees exactly one profile row', tests.val(:alice, 'select count(*) from public.profiles'), '1');
select tests.expect('alice sees her own name', tests.val(:alice, format('select full_name from public.profiles where id = %L', :alice)), 'Alice Adeyemi');
select tests.expect('alice cannot see bob (by id)', tests.val(:alice, format('select count(*) from public.profiles where id = %L', :bob)), '0');
select tests.expect('alice sees only her own roles', tests.val(:alice, 'select count(*) from public.user_roles'), '1');
select tests.expect('alice sees only her own consents', tests.val(:alice, 'select count(*) from public.consents'), '2');
select tests.expect('alice is not admin', tests.val(:alice, 'select public.is_admin()'), 'false');

-- ===== 6. Date of birth is never readable through the API =====
select tests.expect('alice cannot select date_of_birth', tests.try(:alice, 'select date_of_birth from public.profiles'), '42501');
select tests.expect('alice cannot select *',            tests.try(:alice, 'select * from public.profiles'), '42501');
select tests.expect('alice cannot probe dob in WHERE',  tests.try(:alice, $q$select id from public.profiles where date_of_birth < '2001-01-01'$q$), '42501');

-- ===== 7. Students can edit only name and phone, only their own =====
select tests.expect('alice can update her name', tests.try(:alice, format('update public.profiles set full_name = %L where id = %L', 'Alice A. Adeyemi', :alice)), 'OK');
select tests.expect('name change persisted', (select full_name from public.profiles where id = :alice), 'Alice A. Adeyemi');
select tests.expect('alice can set a valid phone', tests.try(:alice, format('update public.profiles set phone = %L where id = %L', '+2348012345678', :alice)), 'OK');
select tests.expect('invalid phone rejected',  tests.try(:alice, format('update public.profiles set phone = %L where id = %L', 'call-me', :alice)), '23514');
select tests.expect('1-char name rejected',    tests.try(:alice, format('update public.profiles set full_name = %L where id = %L', 'A', :alice)), '23514');
select tests.expect('cannot change status',              tests.try(:alice, format('update public.profiles set status = %L where id = %L', 'active', :alice)), '42501');
select tests.expect('cannot change email_verified_at',   tests.try(:alice, format('update public.profiles set email_verified_at = now() where id = %L', :alice)), '42501');
select tests.expect('cannot change date_of_birth',       tests.try(:alice, format('update public.profiles set date_of_birth = %L where id = %L', '1990-01-01', :alice)), '42501');
select tests.expect('cannot change profile id',          tests.try(:alice, format('update public.profiles set id = gen_random_uuid() where id = %L', :alice)), '42501');
select tests.expect('cannot change created_at',          tests.try(:alice, format('update public.profiles set created_at = now() where id = %L', :alice)), '42501');
select tests.expect('cannot change updated_at',          tests.try(:alice, format('update public.profiles set updated_at = now() where id = %L', :alice)), '42501');
select tests.try(:alice, format('update public.profiles set full_name = %L where id = %L', 'Hacked By Alice', :bob));
select tests.expect('alice cannot rename bob (silently 0 rows)', (select full_name from public.profiles where id = :bob), 'Bob Okafor');
select tests.expect('cannot insert profile',  tests.try(:alice, format('insert into public.profiles(id,full_name,date_of_birth) values (gen_random_uuid(),%L,%L)', 'Fake Person', '1990-01-01')), '42501');
select tests.expect('cannot delete own profile', tests.try(:alice, format('delete from public.profiles where id = %L', :alice)), '42501');

-- ===== 8. Role escalation attempts by a student =====
select tests.expect('student cannot insert admin role for self',  tests.try(:alice, format('insert into public.user_roles(user_id, role) values (%L, %L)', :alice, 'admin')), '42501');
select tests.expect('student cannot update own role to admin',    tests.try(:alice, format('update public.user_roles set role = %L where user_id = %L', 'admin', :alice)), '42501');
select tests.expect('student cannot delete roles',                tests.try(:alice, 'delete from public.user_roles'), '42501');
select tests.expect('student cannot insert consents',             tests.try(:alice, format('insert into public.consents(user_id, kind, version) values (%L, %L, %L)', :alice, 'terms', 'x')), '42501');
select tests.expect('student cannot update consents',             tests.try(:alice, 'update public.consents set version = ''x'''), '42501');
select tests.expect('student cannot delete consents',             tests.try(:alice, 'delete from public.consents'), '42501');
select tests.expect('student cannot write audit_logs',            tests.try(:alice, 'insert into public.audit_logs(action) values (''fake'')'), '42501');
select tests.expect('student cannot delete audit_logs',           tests.try(:alice, 'delete from public.audit_logs'), '42501');
select tests.expect('student sees zero audit_logs',               tests.val(:alice, 'select count(*) from public.audit_logs'), '0');
select tests.expect('student cannot call private functions',      tests.try(:alice, 'select private.current_terms_version()'), '42501');
select tests.expect('student cannot call signup trigger fn',      tests.try(:alice, 'select private.handle_new_user()'), '42501');
select tests.expect('student cannot edit auth.users metadata',    tests.try(:alice, format('update auth.users set raw_user_meta_data = %L where id = %L', '{"role":"admin"}', :alice)), '42501');
select tests.expect('alice still has only the student role', (select string_agg(role::text, ',') from public.user_roles where user_id = :alice), 'student');

-- ===== 9. Admin promotion is an operator action, and it is audited =====
insert into public.user_roles (user_id, role) values (:carol, 'admin');   -- run as postgres, like the SQL editor
select tests.expect('operator promotion is audited', (select count(*)::text from public.audit_logs where action = 'role.granted' and target_id = :carol and metadata ->> 'role' = 'admin' and metadata ->> 'via' = 'sql'), '1');
select tests.expect('carol is admin', tests.val(:carol, 'select public.is_admin()'), 'true');
select tests.expect('admin sees every profile', tests.val(:carol, 'select count(*) from public.profiles'), (select count(*)::text from public.profiles));
select tests.expect('admin sees every role',    tests.val(:carol, 'select count(*) from public.user_roles'), (select count(*)::text from public.user_roles));
select tests.expect('admin reads audit_logs',   (tests.val(:carol, 'select count(*) from public.audit_logs')::int > 0)::text, 'true');
select tests.expect('admin still cannot read date_of_birth', tests.try(:carol, 'select date_of_birth from public.profiles'), '42501');
select tests.expect('admin cannot insert roles via API',     tests.try(:carol, format('insert into public.user_roles(user_id, role) values (%L, %L)', :bob, 'admin')), '42501');
select tests.expect('admin cannot update roles via API',     tests.try(:carol, format('update public.user_roles set role = %L where user_id = %L', 'admin', :bob)), '42501');
select tests.expect('admin cannot change status via API',    tests.try(:carol, format('update public.profiles set status = %L where id = %L', 'suspended', :bob)), '42501');
select tests.try(:carol, format('update public.profiles set full_name = %L where id = %L', 'Renamed By Admin', :bob));
select tests.expect('admin cannot rename other users',       (select full_name from public.profiles where id = :bob), 'Bob Okafor');
select tests.expect('bob is still not admin', tests.val(:bob, 'select public.is_admin()'), 'false');
select tests.expect('bob still sees only himself', tests.val(:bob, 'select count(*) from public.profiles'), '1');

-- ===== 10. A suspended admin loses admin powers =====
update public.profiles set status = 'suspended' where id = :carol;
select tests.expect('suspended admin is not admin',        tests.val(:carol, 'select public.is_admin()'), 'false');
select tests.expect('suspended admin sees only own profile', tests.val(:carol, 'select count(*) from public.profiles'), '1');
select tests.expect('suspended admin sees no audit_logs',  tests.val(:carol, 'select count(*) from public.audit_logs'), '0');
update public.profiles set status = 'active' where id = :carol;

-- ===== 11. Append-only tables hold even against operators =====
select tests.expect('audit_logs UPDATE blocked', tests.try(null, 'update public.audit_logs set action = ''x''', 'postgres'), '42501');
select tests.expect('audit_logs DELETE blocked', tests.try(null, 'delete from public.audit_logs', 'postgres'), '42501');
select tests.expect('consents UPDATE blocked',   tests.try(null, 'update public.consents set version = ''x''', 'postgres'), '42501');

-- ===== 12. Email confirmation sync =====
select tests.expect('bob starts unverified', (select (email_verified_at is null)::text from public.profiles where id = :bob), 'true');
update auth.users set email_confirmed_at = now() where id = :bob;
select tests.expect('confirmation syncs to profile', (select (email_verified_at is not null)::text from public.profiles where id = :bob), 'true');

-- ===== 13. Deleting an account cascades; audit history survives =====
delete from auth.users where id = :dave;
select tests.expect('delete cascades: profile',  (select count(*)::text from public.profiles   where id      = :dave), '0');
select tests.expect('delete cascades: roles',    (select count(*)::text from public.user_roles where user_id = :dave), '0');
select tests.expect('delete cascades: consents', (select count(*)::text from public.consents  where user_id = :dave), '0');
select tests.expect('audit history survives deletion', (select (count(*) > 0)::text from public.audit_logs where target_id = :dave), 'true');

-- ===== 14. Future tables are private by default (guards against mistakes in Milestone 2) =====
create table public.zz_probe (id int);
create function public.zz_probe_fn() returns int language sql as 'select 1';
select tests.expect('new table not granted to authenticated', has_table_privilege('authenticated', 'public.zz_probe', 'select')::text, 'false');
select tests.expect('new table not granted to anon',          has_table_privilege('anon', 'public.zz_probe', 'select')::text, 'false');
select tests.expect('new function not executable by anon',    has_function_privilege('anon', 'public.zz_probe_fn()', 'execute')::text, 'false');
select tests.expect('new function not executable by authenticated', has_function_privilege('authenticated', 'public.zz_probe_fn()', 'execute')::text, 'false');

-- ===== 15. Exposure checks =====
select tests.expect('RLS enabled on all four tables', (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('profiles','user_roles','consents','audit_logs') and c.relrowsecurity), '4');
select tests.expect('anon has no table privileges on identity tables', (select count(*)::text from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'), '0');
select tests.expect('authenticated cannot write identity tables', (select count(*)::text from information_schema.role_table_grants where grantee = 'authenticated' and table_schema = 'public' and privilege_type in ('INSERT','DELETE','TRUNCATE')), '0');

-- ---------- report ----------
select (case when ok then 'PASS ' else 'FAIL ' end) || name || coalesce('   [' || detail || ']', '') as result
from tests.results where not ok or true order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed, count(*) as total from tests.results;
do $$ begin
  if exists (select 1 from tests.results where not ok) then raise exception 'SECURITY TESTS FAILED'; end if;
end $$;
rollback;
