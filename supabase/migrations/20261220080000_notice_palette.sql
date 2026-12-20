-- Extend only the palette. Preserve editor checks, revision checks and all other validation.
do $migration$
declare
  definition text := pg_get_functiondef('listing_settings.save_platform(integer,text,jsonb)'::regprocedure);
  previous text := $old$proposed->>'bannerColor' not in ('auto','red','green','blue','orange')$old$;
  expanded text := $new$proposed->>'bannerColor' not in ('auto','blue','navy','teal','green','olive','gold','orange','red','berry','purple','graphite','black')$new$;
begin
  if strpos(definition, previous) = 0 then
    raise exception 'Unexpected save_platform color validation';
  end if;
  execute replace(definition, previous, expanded);
end $migration$;
