-- Create a player profile, stats row and default role for every new Auth user.
-- Runs as a SECURITY DEFINER trigger in the non-exposed `private` schema so
-- clients cannot grant themselves roles or arbitrary player IDs.

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  new_player_id text := 'p_' || replace(new.id::text, '-', '');
  desired_handle text := coalesce(
    nullif(new.raw_user_meta_data ->> 'handle', ''),
    nullif(split_part(new.email, '@', 1), ''),
    'player'
  );
  final_handle text;
begin
  final_handle := desired_handle;
  if exists (select 1 from public.players where handle = final_handle) then
    final_handle := desired_handle || '_' || substr(replace(new.id::text, '-', ''), 1, 6);
  end if;

  insert into public.players (
    id, handle, display_name, avatar_gradient, country, city,
    joined_at, bio, verified, main_game
  ) values (
    new_player_id,
    final_handle,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), final_handle),
    'linear-gradient(135deg, #C6FF4A, #35E0FF)',
    '', '', current_date, '', false, 'codm'
  ) on conflict (id) do nothing;

  insert into public.player_stats (player_id) values (new_player_id)
  on conflict (player_id) do nothing;

  insert into public.profiles (user_id, player_id, display_name, email)
  values (
    new.id,
    new_player_id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), final_handle),
    coalesce(new.email, '')
  ) on conflict (user_id) do nothing;

  insert into public.user_roles (user_id, role) values (new.id, 'player')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_handle_new_user on auth.users;
create trigger trg_handle_new_user
after insert on auth.users
for each row execute function private.handle_new_user();
