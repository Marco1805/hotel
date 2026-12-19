create or replace function public.claim_reservations() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid()); em text; confirmed timestamptz; n int; gid uuid;
begin
  if uid is null then return 0; end if;
  select lower(email), email_confirmed_at into em, confirmed from auth.users where id = uid;
  if confirmed is null then return 0; end if;
  select id into gid from public.guests where user_id = uid;
  if gid is null then
    update public.guests set user_id = uid where lower(email) = em and user_id is null returning id into gid;
  end if;
  if gid is null then
    insert into public.guests (user_id, full_name, email) select uid, coalesce(p.full_name, em), em from public.profiles p where p.id = uid
    on conflict do nothing returning id into gid;
  end if;
  if gid is null then return 0; end if;
  update public.reservations set user_id = uid where guest_id = gid and user_id is null;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.request_cancellation(p_reservation uuid, p_reason text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid()); r public.reservations;
begin
  select * into r from public.reservations where id = p_reservation and user_id = uid;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if r.status in ('cancelled', 'refunded', 'rejected', 'checked_in', 'checked_out') then
    raise exception 'Esta reserva já não pode ser cancelada.' using errcode = 'P0001';
  end if;
  if r.status in ('pending', 'awaiting_payment') and r.paid_total = 0 then
    update public.reservations set status = 'cancelled', cancelled_at = now(), cancel_reason = coalesce(nullif(btrim(p_reason), ''), 'Cancelada pelo cliente') where id = r.id;
    return 'cancelled';
  end if;
  insert into public.cancellation_requests (reservation_id, user_id, reason) values (r.id, uid, nullif(btrim(p_reason), ''));
  insert into public.notifications (audience, type, title, body, reservation_id)
    values ('staff', 'cancellation_requested', 'Pedido de cancelamento — ' || r.code, nullif(btrim(p_reason), ''), r.id);
  return 'requested';
exception when unique_violation then
  raise exception 'Já existe um pedido de cancelamento pendente para esta reserva.' using errcode = 'P0001';
end $$;

create or replace function public.submit_review(p_reservation uuid, p_rating int, p_comment text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid()); r public.reservations; nm text; rid uuid;
begin
  select * into r from public.reservations where id = p_reservation and user_id = uid;
  if not found or r.status <> 'checked_out' then raise exception 'Só pode avaliar estadias já concluídas.' using errcode = 'P0001'; end if;
  select split_part(full_name, ' ', 1) || ' ' || coalesce(left(nullif(split_part(full_name, ' ', array_length(string_to_array(full_name, ' '), 1)), ''), 1) || '.', '')
    into nm from public.guests where id = r.guest_id;
  insert into public.reviews (reservation_id, user_id, guest_name, rating, comment) values (r.id, uid, coalesce(nm, 'Hóspede'), p_rating, btrim(p_comment))
  returning id into rid;
  return rid;
exception when unique_violation then raise exception 'Esta estadia já foi avaliada.' using errcode = 'P0001';
end $$;

create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then return null; end if;
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'guest', (select to_jsonb(g) from public.guests g where g.user_id = uid),
    'reservations', coalesce((select jsonb_agg(to_jsonb(r)) from public.reservations r where r.user_id = uid), '[]'::jsonb),
    'payments', coalesce((select jsonb_agg(to_jsonb(pm)) from public.payments pm join public.reservations r on r.id = pm.reservation_id where r.user_id = uid), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(rv)) from public.reviews rv where rv.user_id = uid), '[]'::jsonb),
    'favorites', coalesce((select jsonb_agg(to_jsonb(f)) from public.favorites f where f.user_id = uid), '[]'::jsonb));
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sessão inválida.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.user_roles where user_id = uid) then raise exception 'Contas da equipa têm de ser removidas por um superadministrador.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.reservations where user_id = uid and status in ('pending','awaiting_payment','confirmed','checked_in')) then
    raise exception 'Tem reservas ativas. Cancele-as ou aguarde o fim da estadia antes de eliminar a conta.' using errcode = 'P0001';
  end if;
  update public.guests set full_name = 'Cliente anonimizado', email = 'removido-' || id || '@removido.invalid', phone = null, nif = null, country = null,
    marketing_consent = false, user_id = null where user_id = uid;
  update public.reviews set guest_name = 'Hóspede', user_id = null where user_id = uid;
  delete from auth.users where id = uid;
end $$;

create or replace function public.set_reservation_status(p_id uuid, p_status public.reservation_status, p_reason text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reservations;
begin
  if not private.has_role(private.r_front()) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into r from public.reservations where id = p_id for update;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if r.status = p_status then return; end if;
  if r.status in ('cancelled', 'refunded', 'rejected', 'checked_out') then raise exception 'Estado final: não pode ser alterado.' using errcode = 'P0001'; end if;
  if p_status = 'checked_in' and r.status <> 'confirmed' then raise exception 'Só reservas confirmadas podem fazer check-in.' using errcode = 'P0001'; end if;
  if p_status = 'checked_out' and r.status <> 'checked_in' then raise exception 'O check-out exige check-in prévio.' using errcode = 'P0001'; end if;
  if p_status = 'confirmed' and r.status not in ('pending', 'awaiting_payment') then raise exception 'Transição inválida.' using errcode = 'P0001'; end if;
  update public.reservations set status = p_status,
    checked_in_at = case when p_status = 'checked_in' then now() else checked_in_at end,
    checked_out_at = case when p_status = 'checked_out' then now() else checked_out_at end,
    cancelled_at = case when p_status in ('cancelled', 'rejected') then now() else cancelled_at end,
    cancel_reason = case when p_status in ('cancelled', 'rejected') then nullif(btrim(p_reason), '') else cancel_reason end,
    hold_expires_at = case when p_status = 'confirmed' then null else hold_expires_at end
  where id = p_id;
end $$;

create or replace function public.resolve_cancellation(p_request uuid, p_approve boolean, p_response text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare cr public.cancellation_requests;
begin
  if not private.has_role(private.r_front()) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into cr from public.cancellation_requests where id = p_request and status = 'pending' for update;
  if not found then raise exception 'Pedido não encontrado ou já tratado.' using errcode = 'P0001'; end if;
  update public.cancellation_requests set status = case when p_approve then 'approved' else 'rejected' end,
    resolved_by = (select auth.uid()), resolved_at = now(), response = nullif(btrim(p_response), '') where id = p_request;
  if p_approve then
    update public.reservations set status = 'cancelled', cancelled_at = now(), cancel_reason = coalesce(cr.reason, 'Cancelamento aprovado') where id = cr.reservation_id;
  end if;
end $$;

create or replace function public.record_payment(p_reservation uuid, p_amount numeric, p_method text, p_notes text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reservations; pid uuid;
begin
  if not (private.has_role(private.r_fin()) or private.has_role(private.r_front())) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into r from public.reservations where id = p_reservation for update;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if r.status in ('cancelled', 'refunded', 'rejected') then raise exception 'Reserva cancelada.' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > r.total - r.paid_total + r.refunded_total + 0.001 then
    raise exception 'Valor inválido: o máximo em dívida é %.', r.total - r.paid_total + r.refunded_total using errcode = 'P0001';
  end if;
  insert into public.payments (reservation_id, amount, method, status, provider, paid_at, notes, recorded_by)
  values (p_reservation, p_amount, p_method, 'succeeded', 'manual', now(), nullif(btrim(p_notes), ''), (select auth.uid())) returning id into pid;
  return pid;
end $$;

create or replace function public.record_refund(p_reservation uuid, p_amount numeric, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reservations; rid uuid;
begin
  if not private.has_role(private.r_fin()) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into r from public.reservations where id = p_reservation for update;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > r.paid_total - r.refunded_total + 0.001 then
    raise exception 'Valor inválido: o máximo reembolsável é %.', r.paid_total - r.refunded_total using errcode = 'P0001';
  end if;
  insert into public.refunds (reservation_id, amount, reason, status, recorded_by) values (p_reservation, p_amount, nullif(btrim(p_reason), ''), 'succeeded', (select auth.uid()))
  returning id into rid;
  return rid;
end $$;

create or replace function public.modify_reservation(p_id uuid, p_check_in date, p_check_out date, p_new_room uuid default null, p_reservation_room uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reservations; q jsonb; payload jsonb; rr record; newcat uuid;
begin
  if not private.has_role(private.r_front()) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into r from public.reservations where id = p_id for update;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if r.status in ('cancelled', 'refunded', 'rejected', 'checked_out') then raise exception 'Esta reserva já não pode ser alterada.' using errcode = 'P0001'; end if;
  if p_check_out <= p_check_in then raise exception 'A data de saída tem de ser posterior à de entrada.' using errcode = 'P0001'; end if;
  if p_new_room is not null and p_reservation_room is not null then
    select category_id into newcat from public.rooms where id = p_new_room;
    update public.reservation_rooms set room_id = p_new_room, category_id = newcat where id = p_reservation_room and reservation_id = p_id;
  end if;
  update public.reservation_rooms set check_in = p_check_in, check_out = p_check_out where reservation_id = p_id;
  payload := jsonb_build_object('check_in', p_check_in, 'check_out', p_check_out, 'adults', r.adults, 'children', r.children,
    'rate_plan_id', r.rate_plan_id,
    'rooms', (select coalesce(jsonb_agg(category_id), '[]'::jsonb) from public.reservation_rooms where reservation_id = p_id),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', service_id, 'qty', quantity)), '[]'::jsonb) from public.reservation_services where reservation_id = p_id));
  q := private.build_quote(payload || jsonb_build_object('skip_past', 'true'));
  update public.reservations set check_in = p_check_in, check_out = p_check_out, subtotal = (q ->> 'subtotal')::numeric,
    discount_total = least(discount_total, (q ->> 'subtotal')::numeric),
    services_total = (q ->> 'services_total')::numeric, vat_total = (q ->> 'vat')::numeric, tourist_tax_total = (q ->> 'tourist_tax')::numeric,
    total = (q ->> 'subtotal')::numeric - least(discount_total, (q ->> 'subtotal')::numeric) + (q ->> 'services_total')::numeric + (q ->> 'tourist_tax')::numeric
  where id = p_id;
  for rr in select rr2.id, rr2.category_id from public.reservation_rooms rr2 where rr2.reservation_id = p_id loop
    update public.reservation_rooms set total = private.stay_price(rr.category_id, p_check_in, p_check_out, r.rate_plan_id),
      nightly_average = round(private.stay_price(rr.category_id, p_check_in, p_check_out, r.rate_plan_id) / (p_check_out - p_check_in), 2) where id = rr.id;
  end loop;
  return q;
exception when exclusion_violation then
  raise exception 'O quarto não está disponível nas novas datas.' using errcode = 'P0001';
end $$;

create or replace function public.confirm_card_payment(p_reservation uuid, p_amount numeric, p_provider_ref text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.payments (reservation_id, amount, method, status, provider, provider_ref, paid_at)
  values (p_reservation, p_amount, 'card', 'succeeded', 'stripe', p_provider_ref, now())
  on conflict (provider_ref) do update set status = 'succeeded', paid_at = coalesce(public.payments.paid_at, now()), amount = excluded.amount;
end $$;
