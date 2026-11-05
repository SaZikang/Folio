-- A dedicated, non-public encryption key. Only the service role can read it.
create table public.app_secrets(name text primary key,value text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon,authenticated;
insert into public.app_secrets(name,value) values('api_key_encryption',encode(extensions.gen_random_bytes(32),'hex'));
-- Service-only request throttle; protects paid provider limits and key validation.
create table public.api_limits(user_id uuid primary key references auth.users on delete cascade,window_start timestamptz not null default now(),count integer not null default 0);
alter table public.api_limits enable row level security;
revoke all on public.api_limits from anon,authenticated;
create function public.consume_api_limit(target uuid) returns boolean language plpgsql security definer set search_path='' as $$declare n integer;begin insert into public.api_limits(user_id,count) values(target,1) on conflict(user_id) do update set count=case when public.api_limits.window_start<now()-interval '1 minute' then 1 else public.api_limits.count+1 end,window_start=case when public.api_limits.window_start<now()-interval '1 minute' then now() else public.api_limits.window_start end returning count into n;return n<=30;end$$;
revoke all on function public.consume_api_limit(uuid) from public,anon,authenticated;
grant execute on function public.consume_api_limit(uuid) to service_role;
-- Preferences cannot introduce invalid currencies, range names or layouts.
alter table public.preferences add check(base_currency ~ '^[A-Z]{3}$'),add check(graph_range in ('1D','1W','1M','3M','1Y','All')),add check(avatar in ('orbit','hexagon','flower','diamond'));
