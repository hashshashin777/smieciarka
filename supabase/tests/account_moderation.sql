begin;
create temporary table probe(x integer);
create trigger check_write before insert on probe for each statement execute function account_moderation.guard_write();
grant insert on probe to authenticated;
do $$
declare op uuid:=gen_random_uuid(); person uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); d jsonb;
begin
  insert into auth.users(id,email,email_confirmed_at) values(op,op||'@example.invalid',now()),(person,person||'@example.invalid',now());
  insert into auth.sessions(id,user_id) values(sid,op);
  insert into account_moderation.operators values(op);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',op,'session_id',sid)::text,true);
  set local role authenticated;
  if (public.account_console(search_term=>person::text)->>'total')::int<>1 then raise exception 'search'; end if;
  begin perform public.account_console(subject=>op,decision=>'warn',explanation=>'self test',revision=>0); raise exception 'self';
  exception when insufficient_privilege then null; end;
  d:=public.account_console(subject=>person,decision=>'note',explanation=>'private test',revision=>0);
  d:=public.account_console(subject=>person,decision=>'restrict',explanation=>'test moderation',days=>7,revision=>(d#>>'{history,0,id}')::bigint);
  begin
    perform public.account_console(subject=>person,decision=>'restore',explanation=>'old decision',revision=>0);
    raise exception 'missing conflict';
  exception when raise_exception then if sqlerrm<>'Stale decision' then raise; end if; end;
  if d->>'until' is null then raise exception 'no restriction'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',person)::text,true);
  begin perform public.account_console(); raise exception 'access'; exception when insufficient_privilege then null; end;
  if public.my_account_notice()->>'action' is distinct from 'restrict' then raise exception 'notice'; end if;
  if public.my_account_notice((d#>>'{history,0,id}')::bigint) is not null then raise exception 'ack'; end if;
  begin insert into probe values(1); raise exception 'write allowed'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',op,'session_id',sid)::text,true);
  d:=public.account_console(subject=>person,decision=>'restore',explanation=>'test restore',revision=>(d#>>'{history,0,id}')::bigint);
  if d->>'until' is not null then raise exception 'restore'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',person)::text,true);
  insert into probe values(1);
end $$;
reset role;
select count(*) as writes_after_restore from probe;
rollback;
