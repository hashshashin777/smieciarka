set local lock_timeout='3s';
create function listing_settings.guard_limits() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 cfg jsonb;
 person uuid := auth.uid();
 boundary timestamptz := date_trunc('day',now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw';
 amount integer;
 active_count integer;
begin
 select settings into strict cfg from listing_settings.config where singleton;
 if tg_table_name='items' then
   if new.user_id is null or new.status <> 'active' then return new; end if;
   if tg_op='UPDATE' and old.status='active' and (old.expires_at is null or old.expires_at>now()) then return new; end if;
   perform pg_advisory_xact_lock(hashtextextended('offers:'||new.user_id::text,0));
   select count(*) filter(where created_at>=boundary),count(*) filter(where status='active' and (expires_at is null or expires_at>now()))
    into amount,active_count from public.items where user_id=new.user_id and id<>new.id;
   if tg_op='INSERT' and amount >= (cfg->>'accountDaily')::int then raise exception 'listing_daily_limit'; end if;
   if active_count >= (cfg->>'accountActive')::int then raise exception 'listing_active_limit'; end if;
 elsif tg_table_name='item_messages' then
   if char_length(trim(new.text)) > (cfg->>'messageLength')::int then raise exception 'message_length_limit'; end if;
   if person is null then return new; end if;
   perform pg_advisory_xact_lock(hashtextextended('messages:'||person::text,0));
   select count(*) into amount from public.item_messages where sender_id::text=person::text and created_at>now()-interval '60 seconds' and id<>new.id;
   if amount >= (cfg->>'messagesMinute')::int then raise exception 'message_minute_limit'; end if;
 else
   perform pg_advisory_xact_lock(hashtextextended('reports:'||new.reporter_key,0));
   select (select count(*) from public.item_reports where reporter_key=new.reporter_key and created_at>=boundary)
     +(select count(*) from public.board_reports where reporter_key=new.reporter_key and created_at>=boundary) into amount;
   if amount >= (cfg->>'reportDaily')::int then raise exception 'report_daily_limit'; end if;
 end if;
 return new;
end $$;
revoke all on function listing_settings.guard_limits() from public,anon,authenticated;
create trigger listing_settings_offers before insert or update of status,expires_at on public.items for each row execute function listing_settings.guard_limits();
create trigger listing_settings_messages before insert on public.item_messages for each row execute function listing_settings.guard_limits();
create trigger listing_settings_item_reports before insert on public.item_reports for each row execute function listing_settings.guard_limits();
create trigger listing_settings_board_reports before insert on public.board_reports for each row execute function listing_settings.guard_limits();

do $migration$
declare original text := pg_get_functiondef('public.vote_item_status(text,text,text)'::regprocedure);
begin
 if position('v_taken >= 2' in original)=0 then raise exception 'Unexpected voting contract'; end if;
 execute replace(original,'v_taken >= 2',$expr$v_taken >= (select (settings->>'voteThreshold')::integer from listing_settings.config where singleton)$expr$);
end $migration$;