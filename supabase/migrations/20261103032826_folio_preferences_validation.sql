create function public.validate_preferences() returns trigger language plpgsql set search_path='' as $$declare kv record;begin
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then raise exception 'Choose a valid time zone.';end if;
 if jsonb_typeof(new.graph_ranges)<>'object' then raise exception 'Invalid graph preferences.';end if;
 for kv in select * from jsonb_each_text(new.graph_ranges) loop if kv.value not in ('1D','1W','1M','3M','1Y','All') then raise exception 'Invalid graph range.';end if;end loop;return new;
end$$;
create trigger validate_preferences before insert or update on public.preferences for each row execute function public.validate_preferences();
revoke all on function public.validate_preferences() from public,anon,authenticated;
revoke insert,delete on public.preferences from authenticated;
