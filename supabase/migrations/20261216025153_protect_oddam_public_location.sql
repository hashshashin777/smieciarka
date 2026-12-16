create function public.protect_oddam_public_location()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.type = 'oddam' then
    new.latitude := pg_catalog.floor(new.latitude * 100 + 0.5) / 100;
    new.longitude := pg_catalog.floor(new.longitude * 100 + 0.5) / 100;
    new.address := null;
    new.is_exact := false;
  end if;
  return new;
end;
$$;

create trigger items_protect_oddam_public_location
before insert or update of type, latitude, longitude, address, is_exact on public.items
for each row execute function public.protect_oddam_public_location();

update public.items
set latitude = pg_catalog.floor(latitude * 100 + 0.5) / 100,
    longitude = pg_catalog.floor(longitude * 100 + 0.5) / 100,
    address = null,
    is_exact = false
where type = 'oddam'
  and (
    latitude is distinct from pg_catalog.floor(latitude * 100 + 0.5) / 100
    or longitude is distinct from pg_catalog.floor(longitude * 100 + 0.5) / 100
    or address is not null
    or is_exact is distinct from false
  );
