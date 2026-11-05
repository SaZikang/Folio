-- Sequence makes same-day imports and trade cost calculations deterministic.
alter table public.entries add column sequence bigint generated always as identity;
create unique index entries_sequence on public.entries(sequence);
create or replace function public.check_positions() returns trigger language plpgsql set search_path='' as $$declare bad boolean;begin select exists(select 1 from(select sum(case when kind='buy' then quantity else -quantity end) over(partition by asset,symbol order by date,sequence) q from public.entries where user_id=coalesce(new.user_id,old.user_id) and asset<>'cash') s where q<0) into bad;if bad then raise exception 'This change would sell more units than owned. Correct later sales first.';end if;return null;end$$;
alter table public.entries add check(price<1e18 and quantity<1e16),add check(length(symbol)<=100 and length(name)<=300 and length(category) between 1 and 80 and length(description)<=1000);
alter table public.budgets add check(amount<1e18 and length(category) between 1 and 80);
alter table public.recurring add check(amount<1e18);
alter table public.preferences add column graph_ranges jsonb not null default '{}';
alter table public.preferences add check(jsonb_typeof(layout)='array' and jsonb_typeof(hidden)='array' and jsonb_array_length(layout)=4 and layout @> '["cash","stocks","gold","pokemon"]'::jsonb and hidden <@ '["cash","stocks","gold","pokemon"]'::jsonb);

create or replace function public.maintain_account(target uuid default auth.uid()) returns void language plpgsql security definer set search_path='' as $$
declare r record; month_start date; due date; b record; spent numeric; threshold integer; local_today date; rate_data jsonb; missing boolean;
begin
 if target is null or (auth.uid() is distinct from target and current_setting('request.jwt.claim.role',true) is distinct from 'service_role') then raise exception 'Unauthorized';end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text,0));
 select (now() at time zone timezone)::date into local_today from public.preferences where user_id=target;
 if local_today is null then return;end if;
 select rates into rate_data from public.fx where user_id=target;
 delete from public.notifications where user_id=target and created_at<now()-interval '30 days';
 for r in select * from public.recurring where user_id=target and next_date<=local_today for update loop
  due:=r.next_date;
  while due<=local_today loop
   insert into public.entries(user_id,kind,asset,price,currency,date,category,description) values(target,r.kind,'cash',r.amount,r.currency,due,r.category,r.description);
   month_start:=(date_trunc('month',due)+interval '1 month')::date;
   due:=least(month_start+r.day-1,(month_start+interval '1 month - 1 day')::date);
  end loop;
  update public.recurring set next_date=due where id=r.id;
 end loop;
 for b in select * from public.budgets where user_id=target loop
  select coalesce(sum(case when currency=b.currency then price else price/(rate_data->>currency)::numeric*(rate_data->>b.currency)::numeric end),0),coalesce(bool_or(currency<>b.currency and (rate_data->>currency is null or rate_data->>b.currency is null)),false) into spent,missing
   from public.entries where user_id=target and kind='expense' and category=b.category and date>=date_trunc('month',local_today)::date and date<=local_today;
  if not missing then
   threshold:=case when spent>=b.amount then 100 when spent>=b.amount*.8 then 80 else 0 end;
   if threshold>0 then insert into public.notifications(user_id,title,body,dedupe) values(target,b.category||' budget reached '||threshold||'%', 'Review your monthly spending.',b.id||':'||to_char(local_today,'YYYY-MM')||':'||threshold) on conflict do nothing;end if;
  end if;
 end loop;
 if exists(select 1 from public.entries where user_id=target and date<date_trunc('month',local_today)::date) then
  insert into public.notifications(user_id,title,body,dedupe) values(target,'Monthly report is ready','Open Reports to review the previous month.','report:'||to_char(local_today,'YYYY-MM')) on conflict do nothing;
 end if;
 insert into public.notifications(user_id,title,body,dedupe) select target,'Market prices are stale','Refresh your holdings to update prices.','stale:'||local_today where exists(select 1 from public.quotes where user_id=target and updated_at<now()-interval '24 hours') on conflict do nothing;
end$$;
