-- pg_net's managed queue is readable by database roles. Queue only expiring,
-- account/day-scoped HMAC signatures, never the reusable scheduler secret.
create or replace function public.queue_daily_close(check_only boolean default false)
returns setof bigint language sql security invoker set search_path='' as $$
  with jobs as (
    select p.user_id, (now() at time zone 'Asia/Kuala_Lumpur')::date::text as day,
      floor(extract(epoch from now()))::bigint as issued_at
    from public.preferences p
  )
  select net.http_post(
    url := (select value from public.app_secrets where name='daily_close_url') || '/functions/v1/daily-close',
    headers := jsonb_build_object('Content-Type','application/json','x-folio-signature',
      encode(extensions.hmac(convert_to(j.user_id::text || '|' || j.day || '|' || j.issued_at::text || '|' || check_only::text,'UTF8'),
        decode((select value from public.app_secrets where name='daily_close_token'),'hex'),'sha256'),'hex')),
    body := jsonb_build_object('user_id',j.user_id,'day',j.day,'issued_at',j.issued_at,'check_only',check_only),
    timeout_milliseconds := 130000
  ) from jobs j;
$$;
revoke all on function public.queue_daily_close(boolean) from public,anon,authenticated;
grant execute on function public.queue_daily_close(boolean) to service_role;
