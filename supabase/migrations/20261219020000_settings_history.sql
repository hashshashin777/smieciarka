create table listing_settings.history (
  revision integer primary key,
  changed_at timestamptz not null default clock_timestamp(),
  editor uuid not null,
  previous jsonb not null,
  current_values jsonb not null
);
alter table listing_settings.history enable row level security;
revoke all on listing_settings.history from public, anon, authenticated;

create function listing_settings.record_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into listing_settings.history(revision, editor, previous, current_values)
  values (new.revision, auth.uid(), old.settings, new.settings);
  return new;
end $$;
revoke all on function listing_settings.record_change() from public, anon, authenticated;
create trigger record_change after update on listing_settings.config
for each row execute function listing_settings.record_change();

create function listing_settings.read_history(before_revision integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select from listing_settings.editors where user_id=auth.uid()) then
    raise insufficient_privilege using message='Settings editor required';
  end if;
  return (select coalesce(jsonb_agg(h order by h.revision desc), '[]'::jsonb)
    from (select revision, changed_at, editor, previous, current_values
          from listing_settings.history
          where before_revision is null or revision < before_revision
          order by revision desc limit 10) h);
end $$;
revoke all on function listing_settings.read_history(integer) from public, anon;
grant execute on function listing_settings.read_history(integer) to authenticated;
-- The SQL-standard body binds the private function at creation time.
create function public.listing_settings_history(before_revision integer default null)
returns jsonb language sql stable security invoker set search_path = ''
return listing_settings.read_history(before_revision);
revoke all on function public.listing_settings_history(integer) from public, anon;
grant execute on function public.listing_settings_history(integer) to authenticated;
