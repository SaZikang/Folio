create function public.sync_entry_category() returns trigger language plpgsql set search_path='' as $$begin if new.asset='cash' then insert into public.categories(user_id,name) values(new.user_id,new.category) on conflict(user_id,name) do nothing;end if;return new;end$$;
create trigger sync_entry_category after insert or update of category on public.entries for each row execute function public.sync_entry_category();
revoke all on function public.sync_entry_category() from public,anon,authenticated;
-- Reusing the same request ID returns the completed batch; response retries
-- cannot create a second copy of the user's money or investments.
create function public.import_entries(batch_name text,rows jsonb,request_id uuid) returns uuid language plpgsql security invoker set search_path='' as $$declare batch uuid;r jsonb;begin
 if auth.uid() is null or request_id is null then raise exception 'Sign in to import.';end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into batch from public.imports where id=request_id and user_id=auth.uid();if batch is not null then return batch;end if;
 if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows) not between 1 and 2000 then raise exception 'Import between 1 and 2000 rows.';end if;
 insert into public.imports(id,user_id,name) values(request_id,auth.uid(),left(batch_name,200)) returning id into batch;
 for r in select * from jsonb_array_elements(rows) loop
  insert into public.entries(user_id,import_id,kind,asset,symbol,name,quantity,price,currency,date,category,description,image) values(auth.uid(),batch,r->>'kind',r->>'asset',coalesce(r->>'symbol',''),coalesce(r->>'name',''),coalesce((r->>'quantity')::numeric,1),(r->>'price')::numeric,r->>'currency',(r->>'date')::date,coalesce(r->>'category','Other'),coalesce(r->>'description',''),r->>'image');
 end loop;return batch;
end$$;
revoke all on function public.import_entries(text,jsonb,uuid) from public,anon;
grant execute on function public.import_entries(text,jsonb,uuid) to authenticated;
