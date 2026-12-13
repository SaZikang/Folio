-- A distinct income status prevents the existing outgoing-only Shortcut from opening an income popup.
create or replace function public.auto_import_receipt(event_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'status',case when e.status='review' and e.requires_confirmation and e.kind='income' then 'income_confirmation_required' when e.status='review' and e.requires_confirmation then 'confirmation_required' else e.status end,
 'event_id',e.id,'entry_id',e.entry_id,'requires_confirmation',e.status='review' and e.requires_confirmation,
 'kind',e.kind,'merchant',e.merchant,'amount',e.amount,'currency',e.currency,'reason',e.reason,
 'suggested_category',case when (e.kind='expense' and e.category in ('Food','Transportation','Entertainment','Shopping')) or (e.kind='income' and e.category in ('Allowance','Tuition','Trading','Gamble')) then e.category else null end,
 'categories',(select jsonb_agg(c.value order by (c.value=e.category) desc,c.ordinality) from jsonb_array_elements_text(case when e.kind='income' then '["Allowance","Tuition","Trading","Gamble"]'::jsonb else '["Food","Transportation","Entertainment","Shopping"]'::jsonb end) with ordinality c(value,ordinality)),
 'presentation',case when e.kind='income' then 'notification' else 'prompt' end,
 'notification_title',case when e.kind='income' then 'Money received — save to Folio?' else 'Payment — save to Folio?' end,
 'prompt',format('Save %s %s %s %s to Folio?',e.currency,e.amount,case when e.kind='income' then 'received from' else 'paid to' end,e.merchant)
 ) from public.auto_import_events e where e.id=event_id;
$$;
revoke all on function public.auto_import_receipt(uuid) from public,anon,authenticated;
