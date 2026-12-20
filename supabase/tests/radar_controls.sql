begin;
do $$ declare cfg jsonb; rev int; oldcfg jsonb;
begin
 select revision,listing_settings.with_rules(settings) into rev,cfg from listing_settings.config where singleton;
 perform set_config('request.jwt.claim.sub',(select user_id::text from listing_settings.editors limit 1),true);
 oldcfg:=cfg-array['adEvery','adFull','adDaily','adGap','adMap','adChat','adBoard','radarDaily','radarNew','radarChanges','radarKm','radarPhrases','radarPlaces','radarGroup'];
 perform public.listing_settings_save(rev,cfg||'{"radarDaily":8,"radarKm":6,"radarGroup":0,"radarNew":0,"radarChanges":0,"radarPhrases":2,"radarPlaces":1}');
 perform public.listing_settings_save(rev+1,oldcfg);
 if public.listing_settings_read()->'settings'->>'radarDaily'<>'8' then raise exception 'old save';end if;
 begin perform public.listing_settings_save(rev+2,cfg||'{"radarPlaces":0}');raise exception 'range';exception when invalid_parameter_value then null;end;
end $$;select 'pass F' as result;rollback;