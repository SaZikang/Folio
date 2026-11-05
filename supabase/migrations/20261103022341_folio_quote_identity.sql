alter table public.instruments add column price_scale numeric not null default 1 check(price_scale>0);
alter table public.quotes add column fetched_at timestamptz not null default now();
alter table public.quotes drop constraint quotes_pkey;
alter table public.quotes add primary key(user_id,asset,symbol);
