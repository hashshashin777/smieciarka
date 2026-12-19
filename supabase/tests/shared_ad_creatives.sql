begin;
do $$ declare editor uuid; rev int; asset text:='web/'||gen_random_uuid()::text||'.png'; result jsonb; initial jsonb; begin
 select user_id into strict editor from listing_settings.editors limit 1;
 select revision,slides into rev,initial from public.ad_creatives;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 set local role authenticated;
 begin perform public.publish_banners(rev,'{}');raise exception 'non editor';exception when insufficient_privilege then null;end;
 begin update public.ad_creatives set slides='{}';raise exception 'direct write';exception when insufficient_privilege then null;end;
 begin insert into storage.objects(bucket_id,name) values('ad-banners',asset);raise exception 'non editor upload';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',editor::text,true);
 begin perform public.publish_banners(rev,jsonb_build_object('web',array[asset]));raise exception 'missing file';exception when invalid_parameter_value then null;end;
 -- Synthetic metadata only in this rolled-back transaction. No real file is created.
 insert into storage.objects(bucket_id,name,metadata) values('ad-banners',asset,'{"mimetype":"image/png","size":300}');
 result:=public.publish_banners(rev,jsonb_build_object('web',array[asset]));
 if result#>>'{slides,web,0}' is distinct from asset then raise exception 'upload';end if;
 begin perform public.publish_banners(rev,'{}');raise exception 'conflict';exception when serialization_failure then null;end;
 reset role;
 set local role anon;
 if (select slides#>>'{web,0}' from public.ad_creatives) is distinct from asset then raise exception 'public read';end if;
 begin perform public.publish_banners(rev+1,'{}');raise exception 'anonymous';exception when insufficient_privilege then null;end;
 reset role;
 set local role authenticated;
 perform public.publish_banners(rev+1,'{}');
 result:=public.publish_banners(rev+2,'{}',true);
 if result#>>'{slides,web,0}' is distinct from asset then raise exception 'restore';end if;
 result:=public.publish_banners(rev+3,'{}',true);
 if result->'slides' is distinct from initial then raise exception 'restore initial';end if;
 reset role;
end $$;select 'pass banners' as result;rollback;
