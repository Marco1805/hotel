do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function public.quote_stay(jsonb), public.search_availability(date, date, int, int, int), public.lookup_reservation(text, text),
  public.create_reservation(jsonb) to anon, authenticated;
grant execute on function public.claim_reservations(), public.request_cancellation(uuid, text), public.submit_review(uuid, int, text),
  public.export_my_data(), public.delete_my_account(), public.set_reservation_status(uuid, public.reservation_status, text),
  public.resolve_cancellation(uuid, boolean, text), public.record_payment(uuid, numeric, text, text), public.record_refund(uuid, numeric, text),
  public.modify_reservation(uuid, date, date, uuid, uuid) to authenticated;
grant execute on function public.confirm_card_payment(uuid, numeric, text) to service_role;

grant usage on schema private to anon, authenticated, service_role;
grant execute on all functions in schema private to anon, authenticated, service_role;
