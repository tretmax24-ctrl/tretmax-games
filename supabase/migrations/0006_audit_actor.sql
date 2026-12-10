-- Fix the audit writer's actor lookup: player handles live in public.players,
-- not public.profiles. Every UPDATE trigger that uses this function currently
-- fails with "column p.handle does not exist". 0001 now has the corrected body
-- for fresh installs; this migration repairs existing databases.

create or replace function private.write_audit() returns trigger
language plpgsql security definer set search_path = pg_catalog, private, public as $$
declare
  payload jsonb := to_jsonb(new);
  actor_name text;
begin
  select coalesce(pl.handle, p.display_name, u.email, 'System')
    into actor_name
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join public.players pl on pl.id = p.player_id
   where u.id = (select auth.uid());

  insert into public.audit_entries (id, at, actor, action, target, detail, tone)
  values (
    'au_' || replace(gen_random_uuid()::text, '-', ''),
    now(),
    coalesce(actor_name, 'System'),
    case tg_table_name
      when 'result_submissions' then 'Result reviewed'
      when 'disputes' then 'Dispute updated'
      when 'tournaments' then 'Tournament updated'
      else tg_op
    end,
    coalesce(payload ->> 'tournament_id', payload ->> 'id', '—'),
    coalesce(payload ->> 'review_note', payload ->> 'resolution_note', payload ->> 'status', ''),
    case tg_table_name
      when 'disputes' then 'ember'
      when 'result_submissions' then 'volt'
      else 'neutral'
    end
  );
  return new;
end;
$$;
