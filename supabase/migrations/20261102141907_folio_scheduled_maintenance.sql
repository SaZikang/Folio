create extension if not exists pg_cron;
-- Account-local maintenance already validates the user. Cron executes as the
-- database owner with the explicit service-role context, never a client role.
select cron.schedule('folio-daily-maintenance','15 0 * * *',$job$
select set_config('request.jwt.claim.role','service_role',true);
select public.maintain_account(user_id) from public.preferences;
$job$);
alter table public.recurring add check(next_date >= date '2000-01-01');
create index notifications_owner_created on public.notifications(user_id,created_at desc);
create index snapshots_owner_recorded on public.snapshots(user_id,recorded_at desc);
