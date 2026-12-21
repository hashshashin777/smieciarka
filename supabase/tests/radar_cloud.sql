begin;
do $q$
declare u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); n uuid:=gen_random_uuid(); x text:=gen_random_uuid()::text; p jsonb:='{"profiles":[{"name":"Test","enabled":true,"liveOnly":false,"alertRadiusKm":5,"radarCities":["krakow"],"radarTerms":["rower"],"alertCategories":[]}],"alertsEnabled":true}';
begin
 insert into auth.users(id) values(u),(b);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.radar_account(u,'save',p,0);
 if public.radar_account(u)->>'rev' is distinct from '1' then raise exception 'rev';end if;
 begin perform public.radar_account(u,'save',p,0); raise exception 'conflict failed';exception when serialization_failure then null;end;
 begin perform public.radar_account(b);raise exception 'privacy';exception when insufficient_privilege then null;end;
 begin perform public.radar_account(u,'stats');raise exception 'stats';exception when insufficient_privilege then null;end;
 perform public.radar_account(u,'subscribe','{"token":"ExpoPushToken[qa]"}');
 insert into public.items(id,photos,type,title,category,latitude,longitude,user_id,status,expires_at) values(x,array['qa'],'wystawka','Test rower','Inne',50,19,b,'active',now()+interval '2 hours');
 update radar_private.worker set nonce=n;
 if jsonb_array_length(public.radar_worker(n,'claim')->'jobs') is distinct from 1 then raise exception 'claim';end if;
 perform public.radar_account(u,'matches',jsonb_build_array(x));
 perform public.radar_account(u,'open',jsonb_build_object('id',x));
 if not exists(select from radar_private.events where person=u and opened) then raise exception 'open';end if;
end $q$;
rollback;
