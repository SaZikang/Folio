-- Per-account recipient identity; existing owner RLS and UPDATE privileges apply.
alter table public.preferences add column auto_import_own_name text not null default '' check(length(auto_import_own_name)<=120);
comment on column public.preferences.auto_import_own_name is 'Exact recipient name excluded from outgoing transfer imports, ignoring case and spacing.';

create or replace function public.receive_auto_import(secret_token text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.auto_import_connections; previous public.auto_import_events; ev public.auto_import_events;
 amount_value numeric; day_value date; received_value timestamptz; local_today date;
 disposition text; event_status text; reason_value text; merchant_value text; currency_value text;
 kind_value text; category_value text; new_entry uuid; possible_duplicate boolean;
 own_name text; recipient_name text; outgoing_transfer boolean;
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
 select (now() at time zone timezone)::date, lower(regexp_replace(trim(auto_import_own_name),'[[:space:]]+',' ','g')) into local_today,own_name from public.preferences where user_id=c.user_id;
 if local_today is null or day_value>local_today then raise exception 'Invalid transaction date' using errcode='22023'; end if;
 merchant_value:=trim(coalesce(payload->>'merchant',''));
 currency_value:=payload->>'currency'; kind_value:=payload->>'kind'; category_value:=coalesce(payload->>'category','Other');
 if length(merchant_value)>120 or (currency_value is not null and currency_value !~ '^[A-Z]{3}$') or kind_value is null or kind_value not in ('income','expense') or length(category_value) not between 1 and 80 then raise exception 'Invalid transaction fields' using errcode='22023'; end if;
 if payload ? 'is_transfer' and jsonb_typeof(payload->'is_transfer')<>'boolean' then raise exception 'Invalid transfer flag' using errcode='22023'; end if;
 outgoing_transfer:=coalesce((payload->>'is_transfer')::boolean,false) and kind_value='expense';
 reason_value:=left(coalesce(payload->>'reason','Review this notification.'),300);
 recipient_name:=lower(regexp_replace(trim(merchant_value),'[[:space:]]+',' ','g'));
 if kind_value='expense' and coalesce(own_name,'')<>'' and recipient_name=own_name then
  return jsonb_build_object('status','ignored','reason','Transfer or payment to your own name ignored.','dry_run',coalesce((payload->>'dry_run')::boolean,false));
 end if;
 if outgoing_transfer then
  if coalesce(own_name,'')='' then
   disposition:='review'; reason_value:='Save your own transfer recipient name in Settings before automatically recording transfers.';
  elsif recipient_name='' or recipient_name ~ '[0-9*•…]' then
   disposition:='review'; reason_value:='Transfer recipient could not be identified. Check whether this is your own account.';
  elsif disposition='save' then
   reason_value:='Completed transfer to another recipient counted as spending.';
  end if;
 end if;
 event_status:=case when disposition='save' and c.auto_save and kind_value='expense' and amount_value is not null and currency_value is not null and length(merchant_value)>1 then 'saved' else 'review' end;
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
