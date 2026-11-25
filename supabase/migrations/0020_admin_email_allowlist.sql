-- TRETMAX GAMES - single admin email allowlist (0020)
-- The only server-assigned admin account is tretmax24@gmail.com.
-- Roles are never writable from the publishable-key client; this runs in a
-- SECURITY DEFINER trigger when a profile is created for a signed-in user.

create or replace function private.assign_admin_by_email()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- Keep exactly one admin/owner: the allowlisted email.
  delete from public.user_roles ur
  where ur.role in ('admin', 'owner')
    and not exists (
      select 1 from public.profiles p
      where p.user_id = ur.user_id
        and lower(p.email) = 'tretmax24@gmail.com'
    );

  if lower(new.email) = 'tretmax24@gmail.com' then
    insert into public.user_roles (user_id, role, created_at)
    values (new.user_id, 'admin', now())
    on conflict (user_id) do update set role = excluded.role;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_assign_admin_by_email on public.profiles;
create trigger trg_assign_admin_by_email
after insert on public.profiles
for each row execute function private.assign_admin_by_email();
