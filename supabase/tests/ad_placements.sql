begin;
do $$ declare cfg jsonb; rev int; prev jsonb; begin
 select revision,listing_settings.with_rules(settings) into rev,cfg from listing_settings.config where singleton;
 begin perform public.ad_calendar_save(rev,'map','{"status":"draft"}');raise exception 'authorization';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',(select user_id::text from listing_settings.editors limit 1),true);
 prev:=cfg-array['adEvery','adFull','adDaily','adGap','adMap','adChat','adBoard'];
 perform public.listing_settings_save(rev,cfg||'{"adEvery":5,"adFull":1,"adDaily":1,"adGap":30,"adMap":1,"adChat":1,"adBoard":0}');
 perform public.listing_settings_save(rev+1,prev);
 if public.listing_settings_read()->'settings'->>'adEvery'<>'5' then raise exception 'legacy';end if;
 begin perform public.listing_settings_save(rev+2,cfg||'{"adEvery":0}');raise exception 'bounds';exception when invalid_parameter_value then null;end;
 begin perform public.ad_calendar_save(rev+2,'map','{"status":"draft","startDate":"2026-03-30","endDate":"2026-03-29"}');raise exception 'dates';exception when invalid_parameter_value then null;end;
 perform public.ad_calendar_save(rev+2,'map','{"status":"draft","startDate":"2026-03-30"}');
 if public.listing_settings_read()#>>'{calendar,map,status}' is distinct from 'draft' then raise exception 'draft';end if;
end $$;select 'pass I' as result;rollback;
