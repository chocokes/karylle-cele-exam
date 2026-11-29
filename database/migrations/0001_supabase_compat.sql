-- Karylle CELE Exam — migration 0001
-- Compatibility layer so the same migrations run on Supabase and on plain PostgreSQL (local dev / CI).
-- On Supabase the roles, the `auth` schema and auth.uid() already exist and nothing here changes them.

-- Managed PostgreSQL hosts (e.g. Render) may not let the database user create roles. Then the roles are
-- skipped, and migration 0003 skips the policies for them: the backend connects as the table owner and
-- scopes every query by user itself, so the API stays protected either way.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    begin
      create role anon nologin;
    exception when insufficient_privilege then
      raise notice 'Cannot create role anon here; Supabase API roles skipped.';
    end;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    begin
      create role authenticated nologin;
    exception when insufficient_privilege then
      raise notice 'Cannot create role authenticated here; Supabase API roles skipped.';
    end;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    begin
      create role service_role nologin bypassrls;
    exception when insufficient_privilege then
      raise notice 'Cannot create role service_role here; Supabase API roles skipped.';
    end;
  end if;
end
$$;

create schema if not exists auth;

do $$
begin
  if not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'auth' and p.proname = 'uid'
  ) then
    -- Mirrors Supabase: the user id is read from the JWT claims set by PostgREST.
    execute $f$
      create function auth.uid() returns uuid
      language sql stable
      as $body$
        select nullif(
          coalesce(
            current_setting('request.jwt.claim.sub', true),
            (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
          ),
          ''
        )::uuid
      $body$
    $f$;
  end if;
end
$$;

-- Monotonic sequence used as the cross-device synchronization cursor.
create sequence if not exists sync_seq;

create or replace function bump_sync_seq() returns trigger
language plpgsql as $$
begin
  new.seq := nextval('sync_seq');
  return new;
end;
$$;

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
