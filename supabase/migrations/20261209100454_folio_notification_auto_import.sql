-- Scoped device credentials: raw keys are returned once and never stored.
create table public.auto_import_connections (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 source text not null check (source in ('tng','ryt')),
 name text not null check (length(name) between 1 and 80),
 token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
 key_hint text not null,
 auto_save boolean not null default true,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now() + interval '1 year',
 revoked_at timestamptz,
 last_used_at timestamptz,
 window_started_at timestamptz not null default now(),
 window_count integer not null default 0,
 unique(id,user_id)
);
create index auto_import_connections_owner on public.auto_import_connections(user_id,created_at desc);
alter table public.auto_import_connections enable row level security;
revoke all on public.auto_import_connections from anon,authenticated;
grant select(id,user_id,source,name,key_hint,auto_save,created_at,expires_at,revoked_at,last_used_at) on public.auto_import_connections to authenticated;
create policy owner_read on public.auto_import_connections for select to authenticated using ((select auth.uid())=user_id);

create table public.auto_import_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 connection_id uuid not null,
 source text not null check(source in ('tng','ryt')),
 event_key text not null check(event_key ~ '^[a-f0-9]{64}$'),
 reference text check(length(reference)<=80),
 notification_text text not null check(length(notification_text)<=3300),
 received_at timestamptz not null,
 occurred_on date not null,
 amount numeric(24,2) check(amount>0 and amount<1e12),
 currency text check(currency ~ '^[A-Z]{3}$'),
 merchant text not null default '' check(length(merchant)<=120),
 kind text not null check(kind in ('income','expense')),
 category text not null default 'Other' check(length(category) between 1 and 80),
 status text not null check(status in ('saved','review','rejected')),
 reason text not null check(length(reason)<=300),
 entry_id uuid references public.entries(id) on delete set null,
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 unique(user_id,source,event_key),
 foreign key(connection_id,user_id) references public.auto_import_connections(id,user_id)
);
create index auto_import_events_owner_status on public.auto_import_events(user_id,status,created_at desc);
alter table public.auto_import_events enable row level security;
revoke all on public.auto_import_events from anon,authenticated;
grant select on public.auto_import_events to authenticated;
create policy owner_read on public.auto_import_events for select to authenticated using ((select auth.uid())=user_id);

create function public.create_auto_import_connection(import_source text, connection_name text, automatic boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); secret text; created public.auto_import_connections;
begin
 if owner_id is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if import_source is null or import_source not in ('tng','ryt') or connection_name is null or length(trim(connection_name)) not between 1 and 80 then raise exception 'Invalid source or name' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
 if (select count(*) from public.auto_import_connections where user_id=owner_id and revoked_at is null and expires_at>now())>=20 then raise exception 'Revoke an unused connection first' using errcode='22023'; end if;
 secret:='folio_import_'||encode(extensions.gen_random_bytes(32),'hex');
 insert into public.auto_import_connections(user_id,source,name,token_hash,key_hint,auto_save)
 values(owner_id,import_source,trim(connection_name),encode(extensions.digest(secret,'sha256'),'hex'),right(secret,8),coalesce(automatic,true)) returning * into created;
 return jsonb_build_object('id',created.id,'token',secret,'source',created.source,'expires_at',created.expires_at);
end $$;
revoke all on function public.create_auto_import_connection(text,text,boolean) from public,anon;
grant execute on function public.create_auto_import_connection(text,text,boolean) to authenticated;

create function public.configure_auto_import_connection(connection_id uuid, automatic boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 update public.auto_import_connections c set auto_save=coalesce(automatic,false) where c.id=connection_id and c.user_id=auth.uid() and c.revoked_at is null;
 if not found then raise exception 'Connection unavailable' using errcode='42501'; end if;
end $$;
revoke all on function public.configure_auto_import_connection(uuid,boolean) from public,anon;
grant execute on function public.configure_auto_import_connection(uuid,boolean) to authenticated;

create function public.revoke_auto_import_connection(connection_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 update public.auto_import_connections c set revoked_at=coalesce(c.revoked_at,now()) where c.id=connection_id and c.user_id=auth.uid();
 if not found then raise exception 'Connection unavailable' using errcode='42501'; end if;
end $$;
revoke all on function public.revoke_auto_import_connection(uuid) from public,anon;
grant execute on function public.revoke_auto_import_connection(uuid) to authenticated;

-- Public entry point is authenticated ONLY by a 256-bit, source-bound device key.
-- No caller-supplied owner or ledger entry identifier is accepted.
create function public.receive_auto_import(secret_token text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.auto_import_connections; previous public.auto_import_events; ev public.auto_import_events;
 amount_value numeric; day_value date; received_value timestamptz; local_today date;
 disposition text; event_status text; reason_value text; merchant_value text; currency_value text;
 kind_value text; category_value text; new_entry uuid; possible_duplicate boolean;
begin
 if secret_token is null or secret_token !~ '^folio_import_[a-f0-9]{64}$' then raise exception 'Invalid import key' using errcode='42501'; end if;
 select * into c from public.auto_import_connections where token_hash=encode(extensions.digest(secret_token,'sha256'),'hex') for update;
 if not found or c.revoked_at is not null or c.expires_at<=now() then raise exception 'Invalid import key' using errcode='42501'; end if;
 if jsonb_typeof(payload) is distinct from 'object' or payload->>'source' is distinct from c.source then raise exception 'Source does not match import key' using errcode='42501'; end if;
 if c.window_started_at<now()-interval '1 minute' then c.window_count:=0; c.window_started_at:=now(); end if;
 if c.window_count>=30 then raise exception 'Import rate limit' using errcode='P0429'; end if;
 update public.auto_import_connections set window_count=c.window_count+1,window_started_at=c.window_started_at,last_used_at=now() where id=c.id;
 disposition:=payload->>'disposition';
 if disposition is null or disposition not in ('save','review','ignore') then raise exception 'Invalid disposition' using errcode='22023'; end if;
 if disposition='ignore' then return jsonb_build_object('status','ignored','reason',left(coalesce(payload->>'reason','Notification ignored.'),300),'dry_run',coalesce((payload->>'dry_run')::boolean,false)); end if;
 if payload->>'event_key' is null or payload->>'event_key' !~ '^[a-f0-9]{64}$' or length(coalesce(payload->>'notification_text',''))>3300 or length(coalesce(payload->>'reference',''))>80 then raise exception 'Invalid notification' using errcode='22023'; end if;
 begin
  amount_value:=(payload->>'amount')::numeric;
  day_value:=(payload->>'occurred_on')::date;
  received_value:=(payload->>'received_at')::timestamptz;
 exception when others then raise exception 'Invalid date or amount' using errcode='22023'; end;
 if day_value is null or received_value is null or received_value>now()+interval '5 minutes' or (amount_value is not null and (amount_value<=0 or amount_value>=1e12 or round(amount_value,2)<>amount_value)) then raise exception 'Invalid date or amount' using errcode='22023'; end if;
 select (now() at time zone timezone)::date into local_today from public.preferences where user_id=c.user_id;
 if local_today is null or day_value>local_today then raise exception 'Invalid transaction date' using errcode='22023'; end if;
 merchant_value:=trim(coalesce(payload->>'merchant',''));
 currency_value:=payload->>'currency'; kind_value:=payload->>'kind'; category_value:=coalesce(payload->>'category','Other');
 if length(merchant_value)>120 or (currency_value is not null and currency_value !~ '^[A-Z]{3}$') or kind_value is null or kind_value not in ('income','expense') or length(category_value) not between 1 and 80 then raise exception 'Invalid transaction fields' using errcode='22023'; end if;
 event_status:=case when disposition='save' and c.auto_save and kind_value='expense' and amount_value is not null and currency_value is not null and length(merchant_value)>1 then 'saved' else 'review' end;
 reason_value:=left(coalesce(payload->>'reason','Review this notification.'),300);
 if not c.auto_save then reason_value:='Automatic saving is off for this connection.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c.user_id::text,0));
 select * into previous from public.auto_import_events where user_id=c.user_id and source=c.source and event_key=payload->>'event_key';
 if found then return jsonb_build_object('status',previous.status,'event_id',previous.id,'entry_id',previous.entry_id,'duplicate',true,'reason','Already received.'); end if;
 select exists(select 1 from public.auto_import_events where user_id=c.user_id and status in ('saved','review') and amount=amount_value and currency=currency_value and kind=kind_value and lower(merchant)=lower(merchant_value) and occurred_on=day_value and created_at>now()-interval '10 minutes')
 or exists(select 1 from public.entries where user_id=c.user_id and asset='cash' and kind=kind_value and price=amount_value and currency=currency_value and date=day_value and length(merchant_value)>1 and strpos(lower(description||' '||name),lower(merchant_value))>0 and created_at>now()-interval '10 minutes') into possible_duplicate;
 if possible_duplicate then event_status:='review'; reason_value:='A similar recent transaction exists. Check for a duplicate before saving.'; end if;
 if coalesce((payload->>'dry_run')::boolean,false) then
  return jsonb_build_object('status','dry_run','would_save',event_status='saved','reason',reason_value,'preview',jsonb_build_object('source',c.source,'kind',kind_value,'amount',amount_value,'currency',currency_value,'merchant',merchant_value,'category',category_value,'date',day_value));
 end if;
 if (select count(*) from public.auto_import_events where user_id=c.user_id and created_at>=date_trunc('day',now()))>=500 then raise exception 'Daily import limit' using errcode='P0429'; end if;
 insert into public.auto_import_events(user_id,connection_id,source,event_key,reference,notification_text,received_at,occurred_on,amount,currency,merchant,kind,category,status,reason)
 values(c.user_id,c.id,c.source,payload->>'event_key',payload->>'reference',coalesce(payload->>'notification_text',''),received_value,day_value,amount_value,currency_value,merchant_value,kind_value,category_value,event_status,reason_value) returning * into ev;
 if event_status='saved' then
  insert into public.entries(user_id,asset,kind,quantity,price,currency,date,category,description,name)
  values(c.user_id,'cash',kind_value,1,amount_value,currency_value,day_value,category_value,upper(c.source)||' · '||merchant_value,merchant_value) returning id into new_entry;
  update public.auto_import_events set entry_id=new_entry,resolved_at=now() where id=ev.id;
 end if;
 return jsonb_build_object('status',event_status,'event_id',ev.id,'entry_id',new_entry,'duplicate',false,'reason',reason_value);
end $$;
revoke all on function public.receive_auto_import(text,jsonb) from public;
grant execute on function public.receive_auto_import(text,jsonb) to anon,authenticated;

create function public.resolve_auto_import(import_event_id uuid, decision text, changes jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare ev public.auto_import_events; owner_id uuid:=auth.uid(); new_entry uuid;
 amount_value numeric; currency_value text; merchant_value text; kind_value text; category_value text; day_value date; local_today date;
begin
 if owner_id is null then raise exception 'Sign in first' using errcode='42501'; end if;
 select * into ev from public.auto_import_events where id=import_event_id and user_id=owner_id for update;
 if not found then raise exception 'Import unavailable' using errcode='42501'; end if;
 if decision is null or decision not in ('save','reject') or jsonb_typeof(changes) is distinct from 'object' or changes-array['amount','currency','merchant','kind','category','date']<>'{}'::jsonb then raise exception 'Invalid decision or fields' using errcode='22023'; end if;
 if ev.status<>'review' then return jsonb_build_object('status',ev.status,'entry_id',ev.entry_id); end if;
 if decision='reject' then
  update public.auto_import_events set status='rejected',resolved_at=now(),reason='Dismissed by you.' where id=ev.id;
  return jsonb_build_object('status','rejected');
 end if;
 begin
  amount_value:=coalesce((changes->>'amount')::numeric,ev.amount);
  day_value:=coalesce((changes->>'date')::date,ev.occurred_on);
 exception when others then raise exception 'Invalid date or amount' using errcode='22023'; end;
 currency_value:=coalesce(changes->>'currency',ev.currency);
 merchant_value:=trim(coalesce(changes->>'merchant',ev.merchant));
 kind_value:=coalesce(changes->>'kind',ev.kind); category_value:=coalesce(changes->>'category',ev.category);
 select (now() at time zone timezone)::date into local_today from public.preferences where user_id=owner_id;
 if amount_value is null or amount_value<=0 or amount_value>=1e12 or round(amount_value,2)<>amount_value or day_value is null or local_today is null or day_value>local_today or currency_value is null or currency_value !~ '^[A-Z]{3}$' or length(merchant_value) not between 1 and 120 or kind_value not in ('income','expense') or length(category_value) not between 1 and 80 then raise exception 'Complete the transaction fields' using errcode='22023'; end if;
 insert into public.entries(user_id,asset,kind,quantity,price,currency,date,category,description,name)
 values(owner_id,'cash',kind_value,1,amount_value,currency_value,day_value,category_value,upper(ev.source)||' · '||merchant_value,merchant_value) returning id into new_entry;
 update public.auto_import_events set status='saved',entry_id=new_entry,amount=amount_value,currency=currency_value,merchant=merchant_value,kind=kind_value,category=category_value,occurred_on=day_value,resolved_at=now(),reason='Reviewed and saved by you.' where id=ev.id;
 return jsonb_build_object('status','saved','entry_id',new_entry);
end $$;
revoke all on function public.resolve_auto_import(uuid,text,jsonb) from public,anon;
grant execute on function public.resolve_auto_import(uuid,text,jsonb) to authenticated;

alter publication supabase_realtime add table public.auto_import_connections,public.auto_import_events;
