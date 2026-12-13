-- User-authorised replacement of historical Gamble rows with monthly net entries.
-- merge_gamble_month stores private recovery snapshots before deleting originals.
do $$
declare group_row record; kept_id uuid; result_net numeric; result_date date; result_count integer;
begin
 for group_row in
  select e.user_id,date_trunc('month',e.date)::date month_start,
    (array_agg(e.date order by e.created_at desc,e.sequence desc,e.id desc))[1] latest_date
  from public.entries e where e.asset='cash' and lower(trim(e.category)) in ('gamble','gambling')
  group by e.user_id,date_trunc('month',e.date)::date
 loop
  kept_id:=private.merge_gamble_month(group_row.user_id,group_row.month_start,null);
  select count(*),min(date) into result_count,result_date from public.entries
   where user_id=group_row.user_id and asset='cash' and lower(trim(category)) in ('gamble','gambling')
   and date>=group_row.month_start and date<(group_row.month_start+interval '1 month')::date;
  if kept_id is null or result_count<>1 or result_date<>group_row.latest_date then
   raise exception 'Monthly Gamble consolidation validation failed';
  end if;
 end loop;
end $$;
