alter function private.r_all() set search_path = public;
alter function private.r_mgmt() set search_path = public;
alter function private.r_front() set search_path = public;
alter function private.r_fin() set search_path = public;
alter function private.today() set search_path = public;
alter function private.touch_updated_at() set search_path = public;
alter function private.guard_financials() set search_path = public;

create or replace function public.admin_dashboard(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  today date := private.today(); rooms_n int; occupied int; days int := greatest(p_to - p_from + 1, 1);
  prev_from date := p_from - greatest(p_to - p_from + 1, 1); prev_to date := p_from - 1;
  out jsonb; rev numeric; rev_prev numeric; res_cnt int; res_prev int; occ_avg numeric; occ_prev numeric;
begin
  if not private.has_role(private.r_all()) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select count(*) into rooms_n from public.rooms where status = 'active';
  select count(distinct rr.room_id) into occupied from public.reservation_rooms rr join public.reservations r on r.id = rr.reservation_id
    where r.status in ('confirmed', 'checked_in') and today >= rr.check_in and today < rr.check_out;

  select coalesce((select sum(amount) from public.payments where status = 'succeeded' and paid_at::date between p_from and p_to), 0)
       - coalesce((select sum(amount) from public.refunds where status = 'succeeded' and created_at::date between p_from and p_to), 0) into rev;
  select coalesce((select sum(amount) from public.payments where status = 'succeeded' and paid_at::date between prev_from and prev_to), 0)
       - coalesce((select sum(amount) from public.refunds where status = 'succeeded' and created_at::date between prev_from and prev_to), 0) into rev_prev;
  select count(*) into res_cnt from public.reservations where created_at::date between p_from and p_to;
  select count(*) into res_prev from public.reservations where created_at::date between prev_from and prev_to;

  select coalesce(avg(x.n::numeric / nullif(rooms_n, 0) * 100), 0) into occ_avg from (
    select d::date as d, (select count(*) from public.reservation_rooms rr join public.reservations r on r.id = rr.reservation_id
       where r.status in ('confirmed','checked_in','checked_out') and d::date >= rr.check_in and d::date < rr.check_out) as n
    from generate_series(p_from, p_to, interval '1 day') d) x;
  select coalesce(avg(x.n::numeric / nullif(rooms_n, 0) * 100), 0) into occ_prev from (
    select d::date as d, (select count(*) from public.reservation_rooms rr join public.reservations r on r.id = rr.reservation_id
       where r.status in ('confirmed','checked_in','checked_out') and d::date >= rr.check_in and d::date < rr.check_out) as n
    from generate_series(prev_from, prev_to, interval '1 day') d) x;

  out := jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'counts', jsonb_build_object(
      'total', res_cnt,
      'confirmed', (select count(*) from public.reservations where created_at::date between p_from and p_to and status in ('confirmed','checked_in','checked_out')),
      'pending', (select count(*) from public.reservations where created_at::date between p_from and p_to and status in ('pending','awaiting_payment')),
      'cancelled', (select count(*) from public.reservations where created_at::date between p_from and p_to and status in ('cancelled','refunded','rejected'))),
    'today', jsonb_build_object(
      'check_ins', (select count(*) from public.reservations where check_in = today and status = 'confirmed'),
      'check_outs', (select count(*) from public.reservations where check_out = today and status = 'checked_in'),
      'in_house', (select count(*) from public.reservations where status = 'checked_in'),
      'occupied_rooms', occupied, 'available_rooms', greatest(rooms_n - occupied, 0), 'total_rooms', rooms_n,
      'occupancy_rate', round(occupied::numeric / nullif(rooms_n, 0) * 100, 1)),
    'revenue', jsonb_build_object('period', rev, 'previous', rev_prev,
      'month', coalesce((select sum(amount) from public.payments where status = 'succeeded' and date_trunc('month', paid_at) = date_trunc('month', now())), 0)
             - coalesce((select sum(amount) from public.refunds where status = 'succeeded' and date_trunc('month', created_at) = date_trunc('month', now())), 0),
      'pending_payments', coalesce((select sum(balance_due) from public.reservations where status in ('pending','awaiting_payment','confirmed','checked_in') and balance_due > 0), 0)),
    'comparison', jsonb_build_object('reservations', res_cnt, 'reservations_previous', res_prev, 'occupancy', round(occ_avg, 1), 'occupancy_previous', round(occ_prev, 1)),
    'monthly', coalesce((select jsonb_agg(m order by m.month) from (
        select to_char(mth, 'YYYY-MM') as month,
          (select count(*) from public.reservations r where date_trunc('month', r.created_at) = mth) as reservations,
          coalesce((select sum(amount) from public.payments p where p.status = 'succeeded' and date_trunc('month', p.paid_at) = mth), 0)
            - coalesce((select sum(amount) from public.refunds f where f.status = 'succeeded' and date_trunc('month', f.created_at) = mth), 0) as revenue
        from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') mth) m), '[]'::jsonb),
    'occupancy_daily', coalesce((select jsonb_agg(jsonb_build_object('date', x.d, 'rate', round(x.n::numeric / nullif(rooms_n, 0) * 100, 1)) order by x.d) from (
        select d::date as d, (select count(*) from public.reservation_rooms rr join public.reservations r on r.id = rr.reservation_id
          where r.status in ('confirmed','checked_in','checked_out') and d::date >= rr.check_in and d::date < rr.check_out) as n
        from generate_series(p_from, least(p_to, p_from + 120), interval '1 day') d) x), '[]'::jsonb),
    'by_category', coalesce((select jsonb_agg(jsonb_build_object('category', c.name, 'reservations', s.cnt, 'nights', s.nights, 'revenue', s.rev) order by c.sort) from public.room_categories c
        left join lateral (select count(*) as cnt, coalesce(sum(rr.check_out - rr.check_in), 0) as nights, coalesce(sum(rr.total), 0) as rev
          from public.reservation_rooms rr join public.reservations r on r.id = rr.reservation_id
          where rr.category_id = c.id and r.status in ('confirmed','checked_in','checked_out') and r.created_at::date between p_from and p_to) s on true), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(n2 order by n2.created_at desc) from (
        select title, body, type, reservation_id, created_at from public.notifications where audience = 'staff' order by created_at desc limit 10) n2), '[]'::jsonb));
  return out;
end $$;
revoke execute on function public.admin_dashboard(date, date) from public, anon;
grant execute on function public.admin_dashboard(date, date) to authenticated;

-- Expiração automática de reservas por pagar
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('expirar-reservas', '*/5 * * * *', 'select private.expire_holds()');
exception when others then
  raise notice 'pg_cron indisponível: %', sqlerrm;
end $$;
