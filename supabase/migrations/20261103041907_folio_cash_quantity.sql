alter table public.entries add constraint cash_amount_is_single check(asset<>'cash' or quantity=1);
