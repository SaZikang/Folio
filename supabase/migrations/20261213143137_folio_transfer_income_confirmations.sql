-- Explicit decisions for outgoing payments and received money; no phone settings changed.
alter table public.auto_import_rules drop constraint auto_import_rules_category_check;
alter table public.auto_import_rules add constraint auto_import_rules_category_check check(category in ('Food','Transportation','Entertainment','Shopping'));

create or replace function public.auto_import_receipt(event_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'status',case when e.status='review' and e.requires_confirmation then 'confirmation_required' else e.status end,
 'event_id',e.id,'entry_id',e.entry_id,'requires_confirmation',e.status='review' and e.requires_confirmation,
 'kind',e.kind,'merchant',e.merchant,'amount',e.amount,'currency',e.currency,'reason',e.reason,
 'suggested_category',case when (e.kind='expense' and e.category in ('Food','Transportation','Entertainment','Shopping')) or (e.kind='income' and e.category in ('Allowance','Tuition','Trading','Gamble')) then e.category else null end,
 'categories',(select jsonb_agg(c.value order by (c.value=e.category) desc,c.ordinality) from jsonb_array_elements_text(case when e.kind='income' then '["Allowance","Tuition","Trading","Gamble"]'::jsonb else '["Food","Transportation","Entertainment","Shopping"]'::jsonb end) with ordinality c(value,ordinality)),
 'presentation',case when e.kind='income' then 'notification' else 'prompt' end,
 'notification_title',case when e.kind='income' then 'Money received — save to Folio?' else 'Payment — save to Folio?' end,
 'prompt',format('Save %s %s %s %s to Folio?',e.currency,e.amount,case when e.kind='income' then 'received from' else 'paid to' end,e.merchant)
 ) from public.auto_import_events e where e.id=event_id;
$$;
revoke all on function public.auto_import_receipt(uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.receive_auto_import(secret_token text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.auto_import_connections; previous public.auto_import_events; ev public.auto_import_events;
 amount_value numeric; day_value date; received_value timestamptz; local_today date;
 disposition text; event_status text; reason_value text; merchant_value text; currency_value text;
 kind_value text; category_value text; new_entry uuid; possible_duplicate boolean;
 own_name text; recipient_name text; outgoing_transfer boolean;
 confirm_each boolean; confirmation_needed boolean:=false; rule_category text;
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
 select (now() at time zone timezone)::date, lower(regexp_replace(trim(auto_import_own_name),'[[:space:]]+',' ','g')), auto_import_confirm_each into local_today,own_name,confirm_each from public.preferences where user_id=c.user_id;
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
   reason_value:='Check whether this transfer is to your own account before saving.';
  elsif recipient_name='' or recipient_name ~ '[*•…]|[0-9]{6,}' then
   reason_value:='Check whether this transfer is to your own account before saving.';
  elsif disposition='save' then
   reason_value:='Completed transfer to another recipient counted as spending.';
  end if;
 end if;
 -- Most specific literal keyword wins, scoped to the credential's owner.
 if kind_value='expense' then
  select r.category into rule_category from public.auto_import_rules r
   where r.user_id=c.user_id and strpos(lower(trim(regexp_replace(merchant_value,'[[:space:]]+',' ','g'))),r.keyword_key)>0
   order by length(r.keyword_key) desc,r.created_at desc,r.id asc limit 1;
  if found then category_value:=rule_category;
  elsif confirm_each and category_value='Transport' then category_value:='Transportation'; end if;
 end if;
 event_status:='review';
 if not c.auto_save then reason_value:='Automatic saving is off for this connection.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c.user_id::text,0));
 select * into previous from public.auto_import_events where user_id=c.user_id and source=c.source and event_key=payload->>'event_key';
 if found then return public.auto_import_receipt(previous.id)||jsonb_build_object('duplicate',true); end if;
 select exists(select 1 from public.auto_import_events where user_id=c.user_id and status in ('saved','review') and amount=amount_value and currency=currency_value and kind=kind_value and lower(merchant)=lower(merchant_value) and occurred_on=day_value and created_at>now()-interval '10 minutes')
 or exists(select 1 from public.entries where user_id=c.user_id and asset='cash' and kind=kind_value and price=amount_value and currency=currency_value and date=day_value and length(merchant_value)>1 and strpos(lower(description||' '||name),lower(merchant_value))>0 and created_at>now()-interval '10 minutes') into possible_duplicate;
 if possible_duplicate then event_status:='review'; reason_value:='A similar recent transaction exists. Check for a duplicate before saving.'; end if;
 confirmation_needed:=disposition='save' and amount_value is not null and currency_value is not null and length(merchant_value)>1;
 if confirmation_needed then
  event_status:='review';
  if not possible_duplicate then reason_value:='Waiting for your Yes/No decision and category. Not included in Cash Flow yet.'; end if;
 end if;
 if coalesce((payload->>'dry_run')::boolean,false) then
  return jsonb_build_object('status','dry_run','would_save',event_status='saved','requires_confirmation',confirmation_needed,'reason',reason_value,'preview',jsonb_build_object('source',c.source,'kind',kind_value,'amount',amount_value,'currency',currency_value,'merchant',merchant_value,'category',category_value,'date',day_value));
 end if;
 if (select count(*) from public.auto_import_events where user_id=c.user_id and created_at>=date_trunc('day',now()))>=500 then raise exception 'Daily import limit' using errcode='P0429'; end if;
 insert into public.auto_import_events(user_id,connection_id,source,event_key,reference,notification_text,received_at,occurred_on,amount,currency,merchant,kind,category,status,reason,requires_confirmation)
 values(c.user_id,c.id,c.source,payload->>'event_key',payload->>'reference',coalesce(payload->>'notification_text',''),received_value,day_value,amount_value,currency_value,merchant_value,kind_value,category_value,event_status,reason_value,confirmation_needed) returning * into ev;
 if event_status='saved' then
  insert into public.entries(user_id,asset,kind,quantity,price,currency,date,category,description,name)
  values(c.user_id,'cash',kind_value,1,amount_value,currency_value,day_value,category_value,upper(c.source)||' · '||merchant_value,merchant_value) returning id into new_entry;
  update public.auto_import_events set entry_id=new_entry,resolved_at=now() where id=ev.id;
 end if;
 return public.auto_import_receipt(ev.id)||jsonb_build_object('duplicate',false);
end $function$;
revoke all on function public.receive_auto_import(text,jsonb) from public;
grant execute on function public.receive_auto_import(text,jsonb) to anon,authenticated;

CREATE OR REPLACE FUNCTION public.resolve_auto_import(import_event_id uuid, decision text, changes jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ev public.auto_import_events; owner_id uuid:=auth.uid(); new_entry uuid;
 amount_value numeric; currency_value text; merchant_value text; kind_value text; category_value text; day_value date; local_today date;
begin
 if owner_id is null then raise exception 'Sign in first' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
 select * into ev from public.auto_import_events where id=import_event_id and user_id=owner_id for update;
 if not found then raise exception 'Import unavailable' using errcode='42501'; end if;
 if decision is null or decision not in ('save','reject') or jsonb_typeof(changes) is distinct from 'object' or changes-array['amount','currency','merchant','kind','category','date']<>'{}'::jsonb then raise exception 'Invalid decision or fields' using errcode='22023'; end if;
 if ev.status<>'review' then return jsonb_build_object('status',ev.status,'entry_id',ev.entry_id); end if;
 if decision='reject' then
  update public.auto_import_events set status='rejected',requires_confirmation=false,resolved_at=now(),reason='Dismissed by you.' where id=ev.id;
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
 if ev.requires_confirmation and (kind_value<>ev.kind or (kind_value='expense' and category_value not in ('Food','Transportation','Entertainment','Shopping')) or (kind_value='income' and category_value not in ('Allowance','Tuition','Trading','Gamble'))) then raise exception 'Choose a category for this transaction type' using errcode='22023'; end if;
 insert into public.entries(user_id,asset,kind,quantity,price,currency,date,category,description,name)
 values(owner_id,'cash',kind_value,1,amount_value,currency_value,day_value,category_value,upper(ev.source)||' · '||merchant_value,merchant_value) returning id into new_entry;
 update public.auto_import_events set status='saved',requires_confirmation=false,entry_id=new_entry,amount=amount_value,currency=currency_value,merchant=merchant_value,kind=kind_value,category=category_value,occurred_on=day_value,resolved_at=now(),reason='Reviewed and saved by you.' where id=ev.id;
 return jsonb_build_object('status','saved','entry_id',new_entry);
end $function$;
revoke all on function public.resolve_auto_import(uuid,text,jsonb) from public,anon;
grant execute on function public.resolve_auto_import(uuid,text,jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.decide_auto_import(secret_token text, import_event_id uuid, decision text, category_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.auto_import_connections; ev public.auto_import_events; new_entry uuid; selected_category text:=trim(category_name);
begin
 if secret_token is null or secret_token !~ '^folio_import_[a-f0-9]{64}$' then raise exception 'Invalid import key' using errcode='42501'; end if;
 select * into c from public.auto_import_connections where token_hash=encode(extensions.digest(secret_token,'sha256'),'hex') for update;
 if not found or c.revoked_at is not null or c.expires_at<=now() then raise exception 'Invalid import key' using errcode='42501'; end if;
 if c.window_started_at<now()-interval '1 minute' then c.window_count:=0; c.window_started_at:=now(); end if;
 if c.window_count>=30 then raise exception 'Import rate limit' using errcode='P0429'; end if;
 update public.auto_import_connections set window_count=c.window_count+1,window_started_at=c.window_started_at,last_used_at=now() where id=c.id;
 if decision is null or decision not in ('save','skip') then raise exception 'Invalid decision' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c.user_id::text,0));
 select * into ev from public.auto_import_events where id=import_event_id and user_id=c.user_id and source=c.source for update;
 if not found then raise exception 'Import unavailable' using errcode='42501'; end if;
 if ev.status<>'review' then return public.auto_import_receipt(ev.id); end if;
 if not ev.requires_confirmation or ev.amount is null or ev.currency is null or length(ev.merchant)<2 then raise exception 'Complete this import inside Folio' using errcode='22023'; end if;
 if decision='save' and (selected_category is null or (ev.kind='expense' and selected_category not in ('Food','Transportation','Entertainment','Shopping')) or (ev.kind='income' and selected_category not in ('Allowance','Tuition','Trading','Gamble'))) then raise exception 'Choose a category for this transaction type' using errcode='22023'; end if;
 if decision='skip' then
  update public.auto_import_events set status='rejected',requires_confirmation=false,resolved_at=now(),reason='You chose not to count this payment. Cash Flow was not changed.' where id=ev.id;
  return public.auto_import_receipt(ev.id);
 end if;
 insert into public.entries(user_id,asset,kind,quantity,price,currency,date,category,description,name)
 values(c.user_id,'cash',ev.kind,1,ev.amount,ev.currency,ev.occurred_on,selected_category,upper(ev.source)||' · '||ev.merchant,ev.merchant) returning id into new_entry;
 update public.auto_import_events set status='saved',requires_confirmation=false,category=selected_category,entry_id=new_entry,resolved_at=now(),reason='You chose to count this payment.' where id=ev.id;
 return public.auto_import_receipt(ev.id);
end $function$;
revoke all on function public.decide_auto_import(text,uuid,text,text) from public;
grant execute on function public.decide_auto_import(text,uuid,text,text) to anon,authenticated;

create or replace function public.notify_import_decision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='review' then
  insert into public.notifications(user_id,title,body,dedupe)
  values(new.user_id,case when new.kind='income' then 'Income waiting for your decision' else 'Payment waiting for your decision' end,
   format('%s %s %s. Choose Yes and a category, or No. This money is not included in Cash Flow yet.',coalesce(new.currency,''),coalesce(new.amount::text,'Check amount'),coalesce(nullif(new.merchant,''),'Transfer')),
   'auto-import-decision:'||new.id::text) on conflict(user_id,dedupe) do nothing;
 else
  update public.notifications set read_at=coalesce(read_at,now()),dedupe='auto-import-resolved:'||new.id::text,
   title=case when new.status='saved' then 'Transaction saved' else 'Transaction not counted' end,
   body=case when new.status='saved' then 'You chose Yes. Saved to Folio.' else 'You chose No. Cash Flow was not changed.' end
   where user_id=new.user_id and dedupe='auto-import-decision:'||new.id::text;
 end if;
 return new;
end $$;
revoke all on function public.notify_import_decision() from public,anon,authenticated;
create trigger import_decision_notification after insert or update of status on public.auto_import_events for each row execute function public.notify_import_decision();
