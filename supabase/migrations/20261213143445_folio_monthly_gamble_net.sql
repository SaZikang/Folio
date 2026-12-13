-- One durable Gamble entry per owner/calendar month. Raw input snapshots stay private for recovery.
create schema if not exists private;
create table private.gamble_net_history(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 month_start date not null,
 entries jsonb not null,
 conversion_rates jsonb not null default '{}',
 recorded_at timestamptz not null default now()
);
alter table private.gamble_net_history enable row level security;
revoke all on private.gamble_net_history from public,anon,authenticated;

-- A zero monthly net is a valid displayable Gamble summary, never a normal zero payment.
alter table public.entries drop constraint entries_price_check;
alter table public.entries add constraint entries_price_check check(price>0 or (price=0 and asset='cash' and lower(trim(category)) in ('gamble','gambling')));

create or replace function private.merge_gamble_month(owner_id uuid, month_start date, preferred_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare kept public.entries; item public.entries; total numeric:=0; converted numeric; base_currency text; rates jsonb; ids uuid[]; snapshots jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
 select * into kept from public.entries where user_id=owner_id and asset='cash'
  and lower(trim(category)) in ('gamble','gambling') and date>=month_start and date<(month_start+interval '1 month')::date
  order by (id=preferred_id) desc,created_at desc,sequence desc,id desc limit 1;
 if not found then return null; end if;
 select p.base_currency,f.rates into base_currency,rates from public.preferences p left join public.fx f on f.user_id=p.user_id where p.user_id=owner_id;
 if base_currency is null then raise exception 'Account currency unavailable'; end if;
 select array_agg(id),jsonb_agg(to_jsonb(e) order by e.created_at,e.sequence) into ids,snapshots
  from public.entries e where user_id=owner_id and asset='cash' and lower(trim(category)) in ('gamble','gambling')
  and date>=month_start and date<(month_start+interval '1 month')::date;
 for item in select * from public.entries where id=any(ids) and user_id=owner_id for update loop
  converted:=item.price;
  if item.currency<>base_currency and item.price<>0 then
   if coalesce((rates->>item.currency)::numeric,0)<=0 or coalesce((rates->>base_currency)::numeric,0)<=0 then
    raise exception 'Refresh exchange rates before combining Gamble transactions.';
   end if;
   converted:=item.price/(rates->>item.currency)::numeric*(rates->>base_currency)::numeric;
  end if;
  total:=total+case when item.kind='income' then converted else -converted end;
 end loop;
 insert into private.gamble_net_history(user_id,month_start,entries,conversion_rates) values(owner_id,month_start,snapshots,coalesce(rates,'{}'));
 -- Preserve links from already-decided imports when their old entry is replaced.
 update public.auto_import_events set entry_id=kept.id where user_id=owner_id and entry_id=any(ids) and entry_id<>kept.id;
 delete from public.entries where user_id=owner_id and id=any(ids) and id<>kept.id;
 update public.entries set kind=case when total>=0 then 'income' else 'expense' end,price=abs(total),currency=base_currency,
  category='Gamble',name='Gamble',description='Gamble · monthly net',quantity=1,
  created_at=case when preferred_id is not null then now() else kept.created_at end,
  import_id=case when cardinality(ids)>1 then null else kept.import_id end
  where id=kept.id and user_id=owner_id;
 return kept.id;
end $$;
revoke all on function private.merge_gamble_month(uuid,date,uuid) from public,anon,authenticated;

create or replace function public.rollup_gamble_month() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if pg_trigger_depth()>1 then return new; end if;
 if new.asset='cash' and lower(trim(new.category)) in ('gamble','gambling') then
  perform private.merge_gamble_month(new.user_id,date_trunc('month',new.date)::date,new.id);
 end if;
 return new;
end $$;
revoke all on function public.rollup_gamble_month() from public,anon,authenticated;
create trigger gamble_month_net after insert or update of category,kind,price,currency,date on public.entries
 for each row execute function public.rollup_gamble_month();
