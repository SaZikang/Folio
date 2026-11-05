-- Keep legacy identifiers, trade amounts and encrypted keys; never relabel an
-- old provider key as a valid PkmnPrices connection.
alter table public.api_keys drop constraint api_keys_provider_check;
alter table public.api_keys add constraint api_keys_provider_check check(provider in ('stocks','gold','pokemon','pkmnprices','pokemontcg_legacy'));
update public.api_keys set provider='pokemontcg_legacy' where provider='pokemon';
alter table public.quotes add column metadata jsonb not null default '{}';
alter table public.quote_history add column provider text;
create table public.pokemon_mappings (
 user_id uuid not null references auth.users(id) on delete cascade,
 symbol text not null,card_id bigint not null check(card_id>0),
 condition text not null,variant text not null,
 name text not null,set_name text not null,number text not null,rarity text,
 image text,updated_at timestamptz not null default now(),primary key(user_id,symbol)
);
alter table public.pokemon_mappings enable row level security;
revoke all on public.pokemon_mappings from anon,authenticated;
grant select on public.pokemon_mappings to authenticated;
grant all on public.pokemon_mappings to service_role;
create policy pokemon_mapping_owner_read on public.pokemon_mappings for select to authenticated using((select auth.uid())=user_id);
create table public.provider_cache (
 user_id uuid not null references auth.users(id) on delete cascade,
 scope text not null,request text not null,payload jsonb not null,
 expires_at timestamptz not null,primary key(user_id,scope,request)
);
alter table public.provider_cache enable row level security;
revoke all on public.provider_cache from anon,authenticated;
grant all on public.provider_cache to service_role;
create table public.provider_cooldowns (
 user_id uuid not null references auth.users(id) on delete cascade,
 scope text not null,until_at timestamptz not null,reason text not null,
 primary key(user_id,scope)
);
alter table public.provider_cooldowns enable row level security;
revoke all on public.provider_cooldowns from anon,authenticated;
grant all on public.provider_cooldowns to service_role;
create table public.pokemon_market_history (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 symbol text not null,date date not null,price numeric not null check(price>0),
 currency text not null default 'USD' check(currency='USD'),
 condition text not null,variant text not null,fetched_at timestamptz not null default now(),
 unique(user_id,symbol,date)
);
alter table public.pokemon_market_history enable row level security;
revoke all on public.pokemon_market_history from anon,authenticated;
grant select on public.pokemon_market_history to authenticated;
grant all on public.pokemon_market_history to service_role;
create policy pokemon_history_owner_read on public.pokemon_market_history for select to authenticated using((select auth.uid())=user_id);
-- Bounded caches contain no credentials; nightly housekeeping keeps them small.
select cron.schedule('folio-provider-cache-cleanup','40 0 * * *',
 $$delete from public.provider_cache where expires_at < now()-interval '1 day'; delete from public.provider_cooldowns where until_at<now()-interval '1 day';$$);
