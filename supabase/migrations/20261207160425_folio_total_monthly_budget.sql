-- One total monthly budget, saved atomically under the caller's existing RLS policies.
-- Existing category budgets are retained until their owner saves a total budget.
create or replace function public.set_monthly_budget(budget_amount numeric, budget_currency text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign in to set a monthly budget.' using errcode = '42501';
  end if;
  if budget_amount is null or budget_amount <= 0 or budget_amount >= 1e18
     or budget_currency is null or budget_currency !~ '^[A-Z]{3}$' then
    raise exception 'Enter a positive monthly budget and a valid currency.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  insert into public.budgets(user_id, category, amount, currency)
  values(owner_id, 'Monthly total', budget_amount, budget_currency)
  on conflict (user_id, category) do update
    set amount = excluded.amount, currency = excluded.currency;
  delete from public.budgets where user_id = owner_id and category <> 'Monthly total';
end;
$$;
revoke all on function public.set_monthly_budget(numeric, text) from public, anon;
grant execute on function public.set_monthly_budget(numeric, text) to authenticated;

-- Preserve recurring entries, account authorization, dates and market notices.
-- The total budget counts every expense category, with the existing FX safeguards.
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
   from public.entries where user_id=target and kind='expense' and (b.category='Monthly total' or category=b.category) and date>=date_trunc('month',local_today)::date and date<=local_today;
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
