-- TRETMAX GAMES - correct the single admin email (0021)
-- Replaces 0020's allowlisted address with tretmax24@gmail.com.

create or replace function private.assign_admin_by_email()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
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

-- Revoke any admin/owner role granted under the old email rule.
delete from public.user_roles
where role in ('admin', 'owner')
  and not exists (
    select 1 from public.profiles p
    where p.user_id = public.user_roles.user_id
      and lower(p.email) = 'tretmax24@gmail.com'
  );
