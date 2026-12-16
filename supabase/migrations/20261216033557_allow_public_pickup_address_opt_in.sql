alter table public.items
  add column publish_exact_pickup_address boolean not null default false;

create or replace function public.protect_oddam_public_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type = 'oddam' then
    new.latitude := pg_catalog.floor(new.latitude * 100 + 0.5) / 100;
    new.longitude := pg_catalog.floor(new.longitude * 100 + 0.5) / 100;
    new.is_exact := false;
    new.publish_exact_pickup_address := new.publish_exact_pickup_address is true
      and new.address is not null and new.address ~ '[^[:space:]]';
    if not new.publish_exact_pickup_address then
      new.address := null;
    end if;
  else
    new.publish_exact_pickup_address := false;
  end if;
  return new;
end;
$$;

create or replace trigger items_protect_oddam_public_location
before insert or update of type, latitude, longitude, address, is_exact, publish_exact_pickup_address
on public.items
for each row execute function public.protect_oddam_public_location();
