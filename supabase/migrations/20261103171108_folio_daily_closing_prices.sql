-- Immutable price/FX observations, kept separate from editable dated entries.
create table public.daily_closes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  quotes jsonb not null default '[]' check (jsonb_typeof(quotes) = 'array'),
  rates jsonb not null default '{}' check (jsonb_typeof(rates) = 'object'),
  cutoff_at timestamptz not null,
  closed_at timestamptz not null default now(),
  errors jsonb not null default '[]' check (jsonb_typeof(errors) = 'array'),
  unique(user_id,day)
);
alter table public.daily_closes enable row level security;
revoke all on public.daily_closes from anon, authenticated;
grant select on public.daily_closes to authenticated;
grant all on public.daily_closes to service_role;
create policy daily_closes_owner_read on public.daily_closes for select to authenticated
using ((select auth.uid())=user_id);
alter publication supabase_realtime add table public.daily_closes;

-- Preserve real observations already captured by the application. These are
-- last-known observations, not invented historical exchange rates or quotes.
with last_observation as (
  select distinct on (user_id,(recorded_at at time zone 'Asia/Kuala_Lumpur')::date,asset,symbol)
    user_id,(recorded_at at time zone 'Asia/Kuala_Lumpur')::date as day,
    asset,symbol,price,currency,recorded_at
  from public.quote_history
  where (recorded_at at time zone 'Asia/Kuala_Lumpur')::date < (now() at time zone 'Asia/Kuala_Lumpur')::date
  order by user_id,(recorded_at at time zone 'Asia/Kuala_Lumpur')::date,asset,symbol,recorded_at desc
)
insert into public.daily_closes(user_id,day,quotes,rates,cutoff_at,closed_at,errors)
select user_id,day,jsonb_agg(jsonb_build_object('asset',asset,'symbol',symbol,'price',price,'currency',currency,
  'updated_at',recorded_at,'fetched_at',recorded_at,'change',null)),'{}',
  (day+time '23:59') at time zone 'Asia/Kuala_Lumpur',max(recorded_at),
  '["Last saved observation recovered from existing history; historical exchange rates were not captured."]'::jsonb
from last_observation group by user_id,day;

create extension if not exists pg_net with schema extensions;
-- The queue briefly contains the private scheduler token; never expose it.
revoke all on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
insert into public.app_secrets(name,value) values
  ('daily_close_token',encode(extensions.gen_random_bytes(32),'hex')),
  ('daily_close_url','https://oufirgbxpohqjecepwql.supabase.co')
on conflict(name) do nothing;

create function public.queue_daily_close(check_only boolean default false)
returns setof bigint language sql security invoker set search_path='' as $$
  select net.http_post(
    url := (select value from public.app_secrets where name='daily_close_url') || '/functions/v1/daily-close',
    headers := jsonb_build_object('Content-Type','application/json','x-folio-cron',
      (select value from public.app_secrets where name='daily_close_token')),
    body := jsonb_build_object('user_id',p.user_id,'day',(now() at time zone 'Asia/Kuala_Lumpur')::date,'check_only',check_only),
    timeout_milliseconds := 130000
  ) from public.preferences p;
$$;
revoke all on function public.queue_daily_close(boolean) from public,anon,authenticated;
grant execute on function public.queue_daily_close(boolean) to service_role;
select cron.schedule('folio-daily-close','59 15 * * *','select public.queue_daily_close();');
