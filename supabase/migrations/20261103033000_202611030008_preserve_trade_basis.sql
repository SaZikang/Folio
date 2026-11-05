-- Preserve the conversion used when a trade is recorded. Refreshing FX later
-- must not rewrite average cost or a sale's realized gain.
alter table public.entries add column valuation_currency text;
alter table public.entries add column normalized_price numeric(24,8);
update public.entries set valuation_currency=currency,normalized_price=price where asset<>'cash';
create function public.normalize_trade_price() returns trigger language plpgsql set search_path='' as $$declare basis_currency text;r jsonb;begin
 if new.asset='cash' then new.valuation_currency:=null;new.normalized_price:=null;return new;end if;
 if tg_op='UPDATE' and new.asset=old.asset and new.symbol=old.symbol and new.price=old.price and new.currency=old.currency then new.valuation_currency:=old.valuation_currency;new.normalized_price:=old.normalized_price;return new;end if;
 select valuation_currency into basis_currency from public.entries where user_id=new.user_id and asset=new.asset and symbol=new.symbol and valuation_currency is not null order by sequence limit 1;
 if basis_currency is null then select currency into basis_currency from public.quotes where user_id=new.user_id and asset=new.asset and symbol=new.symbol;end if;
 basis_currency:=coalesce(basis_currency,new.currency);new.valuation_currency:=basis_currency;
 if new.currency=basis_currency then new.normalized_price:=new.price;
 else select rates into r from public.fx where user_id=new.user_id;if r->>new.currency is null or r->>basis_currency is null then raise exception 'Refresh exchange rates in Settings before recording a trade in another currency.';end if;new.normalized_price:=new.price/(r->>new.currency)::numeric*(r->>basis_currency)::numeric;end if;
 return new;
end$$;
create trigger normalize_trade_price before insert or update on public.entries for each row execute function public.normalize_trade_price();
revoke all on function public.normalize_trade_price() from public,anon,authenticated;
alter table public.entries add check(asset='cash' or (valuation_currency ~ '^[A-Z]{3}$' and normalized_price>0));
-- Account deletion runs under the auth database role. A trigger-only definer
-- can validate the cascading delete without granting auth access to ledgers.
alter function public.check_positions() security definer;
