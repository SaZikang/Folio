-- The same asset remains one holding across transaction currencies.
create or replace function public.check_positions() returns trigger language plpgsql set search_path='' as $$declare bad boolean;begin select exists(select 1 from(select sum(case when kind='buy' then quantity else -quantity end) over(partition by asset,symbol order by date,created_at,id) q from public.entries where user_id=coalesce(new.user_id,old.user_id) and asset<>'cash') s where q<0) into bad;if bad then raise exception 'This change would sell more units than owned. Correct later sales first.';end if;return null;end$$;
alter table public.entries add constraint nonempty_asset_symbol check(asset='cash' or length(trim(symbol))>0);
alter table public.budgets add constraint budget_currency check(currency ~ '^[A-Z]{3}$');
alter table public.recurring add constraint recurring_currency check(currency ~ '^[A-Z]{3}$');
