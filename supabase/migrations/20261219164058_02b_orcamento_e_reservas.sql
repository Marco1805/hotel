create or replace function private.build_quote(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  ci date; co date; n int; cid uuid; plan uuid; rp public.rate_plans; rc public.room_categories; hs public.hotel_settings;
  promo public.promo_codes; rooms_out jsonb := '[]'::jsonb; svc_out jsonb := '[]'::jsonb; sv jsonb; asv public.additional_services;
  subtotal numeric := 0; room_tot numeric; minn int; disc numeric := 0; svc_total numeric := 0; qty int; line numeric;
  adults int; children int; cap_a int := 0; cap_t int := 0; nrooms int := 0; gross numeric; vat numeric; tax numeric; total numeric; dep numeric;
  codetxt text;
begin
  select * into hs from public.hotel_settings limit 1;
  ci := (p ->> 'check_in')::date; co := (p ->> 'check_out')::date;
  adults := coalesce((p ->> 'adults')::int, 0); children := coalesce((p ->> 'children')::int, 0);
  if ci is null or co is null then raise exception 'Indique as datas de entrada e de saída.' using errcode = 'P0001'; end if;
  if ci < private.today() and coalesce(p ->> 'skip_past', '') <> 'true' then raise exception 'A data de entrada não pode estar no passado.' using errcode = 'P0001'; end if;
  if co <= ci then raise exception 'A data de saída tem de ser posterior à data de entrada.' using errcode = 'P0001'; end if;
  if ci > private.today() + hs.max_advance_days then raise exception 'Data demasiado distante.' using errcode = 'P0001'; end if;
  if adults < 1 or children < 0 or adults > 20 or children > 20 then raise exception 'Número de hóspedes inválido.' using errcode = 'P0001'; end if;
  n := co - ci;
  if exists (select 1 from public.closure_periods c where daterange(c.starts_on, c.ends_on, '[)') && daterange(ci, co, '[)')) then
    raise exception 'O hotel está encerrado em parte do período escolhido.' using errcode = 'P0001';
  end if;

  plan := nullif(p ->> 'rate_plan_id', '')::uuid;
  if plan is null then select id into plan from public.rate_plans where code = 'standard' and active; end if;
  select * into rp from public.rate_plans where id = plan and active;
  if not found then raise exception 'Tarifa indisponível.' using errcode = 'P0001'; end if;

  for cid in select value::uuid from jsonb_array_elements_text(coalesce(p -> 'rooms', '[]'::jsonb)) loop
    select * into rc from public.room_categories where id = cid and active;
    if not found then raise exception 'Categoria de quarto indisponível.' using errcode = 'P0001'; end if;
    nrooms := nrooms + 1;
    select greatest(rc.min_nights, coalesce(max(min_nights), 1)) into minn from public.seasonal_rates
      where active and (category_id is null or category_id = cid) and daterange(starts_on, ends_on, '[]') && daterange(ci, co, '[)');
    if n < minn then raise exception 'A estadia mínima para % é de % noites.', rc.name, minn using errcode = 'P0001'; end if;
    if n > rc.max_nights then raise exception 'A estadia máxima para % é de % noites.', rc.name, rc.max_nights using errcode = 'P0001'; end if;
    room_tot := private.stay_price(cid, ci, co, plan);
    subtotal := subtotal + room_tot; cap_a := cap_a + rc.capacity_adults; cap_t := cap_t + rc.capacity_adults + rc.capacity_children;
    rooms_out := rooms_out || jsonb_build_object('category_id', cid, 'name', rc.name, 'total', room_tot, 'nightly_average', round(room_tot / n, 2));
  end loop;
  if nrooms < 1 then raise exception 'Escolha pelo menos um quarto.' using errcode = 'P0001'; end if;
  if nrooms > hs.max_rooms_per_booking then raise exception 'Máximo de % quartos por reserva.', hs.max_rooms_per_booking using errcode = 'P0001'; end if;
  if adults > cap_a or adults + children > cap_t then raise exception 'Os quartos escolhidos não têm capacidade para todos os hóspedes.' using errcode = 'P0001'; end if;
  if adults < nrooms then raise exception 'Cada quarto tem de ter pelo menos um adulto.' using errcode = 'P0001'; end if;

  for sv in select * from jsonb_array_elements(coalesce(p -> 'services', '[]'::jsonb)) loop
    select * into asv from public.additional_services where id = (sv ->> 'id')::uuid and active;
    if not found then raise exception 'Serviço adicional indisponível.' using errcode = 'P0001'; end if;
    qty := greatest(least(coalesce((sv ->> 'qty')::int, 1), 50), 1);
    line := asv.price * case asv.pricing_type when 'per_night' then qty * n else qty end;
    svc_total := svc_total + line;
    svc_out := svc_out || jsonb_build_object('id', asv.id, 'name', asv.name, 'qty', qty, 'unit_price', asv.price, 'pricing_type', asv.pricing_type, 'total', line);
  end loop;

  codetxt := upper(btrim(coalesce(p ->> 'promo_code', '')));
  if codetxt <> '' then
    select * into promo from public.promo_codes where code = codetxt and active
      and (valid_from is null or valid_from <= private.today()) and (valid_until is null or valid_until >= private.today())
      and (max_uses is null or uses < max_uses) and min_nights <= n;
    if not found then raise exception 'Código promocional inválido ou expirado.' using errcode = 'P0001'; end if;
    disc := case promo.discount_type when 'percent' then round(subtotal * least(promo.discount_value, 100) / 100, 2) else least(promo.discount_value, subtotal) end;
  end if;

  gross := subtotal - disc + svc_total;
  vat := case when hs.prices_include_vat then round(gross - gross / (1 + hs.vat_rate / 100), 2) else round(gross * hs.vat_rate / 100, 2) end;
  tax := round(adults * least(n, hs.tourist_tax_max_nights) * hs.tourist_tax_per_adult_night, 2);
  total := gross + tax + case when hs.prices_include_vat then 0 else vat end;
  dep := case rp.payment_mode when 'full' then total
              when 'deposit' then case when hs.allow_partial_payment then round(total * hs.deposit_percent / 100, 2) else total end
              else 0 end;

  return jsonb_build_object('check_in', ci, 'check_out', co, 'nights', n, 'adults', adults, 'children', children,
    'rate_plan_id', rp.id, 'rate_plan', rp.name, 'breakfast_included', rp.breakfast_included, 'refundable', rp.refundable,
    'rooms', rooms_out, 'services', svc_out, 'subtotal', subtotal, 'discount', disc, 'promo_code_id', promo.id,
    'services_total', svc_total, 'vat', vat, 'tourist_tax', tax, 'total', total, 'deposit', dep,
    'payment_mode', rp.payment_mode, 'currency', hs.currency);
end $$;

create or replace function public.quote_stay(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin return private.build_quote(p - 'skip_past'); end $$;

create or replace function public.search_availability(p_check_in date, p_check_out date, p_adults int default 2, p_children int default 0, p_rooms int default 1)
returns table (category_id uuid, available integer, nightly_average numeric, total numeric, min_nights integer, fits boolean)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare plan uuid; n int; rc record; free int; closed boolean; minn int;
begin
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in or p_check_in < private.today() then
    raise exception 'Datas inválidas.' using errcode = 'P0001';
  end if;
  n := p_check_out - p_check_in;
  select id into plan from public.rate_plans where code = 'standard' and active;
  closed := exists (select 1 from public.closure_periods c where daterange(c.starts_on, c.ends_on, '[)') && daterange(p_check_in, p_check_out, '[)'));
  for rc in select * from public.room_categories where active order by sort, base_price loop
    select count(*) into free from private.free_rooms(rc.id, p_check_in, p_check_out);
    if closed then free := 0; end if;
    select greatest(rc.min_nights, coalesce(max(sr.min_nights), 1)) into minn from public.seasonal_rates sr
      where sr.active and (sr.category_id is null or sr.category_id = rc.id) and daterange(sr.starts_on, sr.ends_on, '[]') && daterange(p_check_in, p_check_out, '[)');
    category_id := rc.id; available := free; total := private.stay_price(rc.id, p_check_in, p_check_out, plan);
    nightly_average := round(total / n, 2); min_nights := minn;
    fits := free >= greatest(p_rooms, 1) and n >= minn and n <= rc.max_nights
      and p_adults <= rc.capacity_adults * greatest(p_rooms, 1) and p_adults + p_children <= (rc.capacity_adults + rc.capacity_children) * greatest(p_rooms, 1);
    return next;
  end loop;
end $$;

create or replace function public.lookup_reservation(p_code text, p_email text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.reservations; out jsonb;
begin
  select r2.* into r from public.reservations r2 join public.guests g2 on g2.id = r2.guest_id
   where r2.code = upper(btrim(p_code)) and lower(g2.email) = lower(btrim(p_email));
  if not found then return null; end if;
  select jsonb_build_object('code', r.code, 'status', r.status, 'check_in', r.check_in, 'check_out', r.check_out, 'nights', r.nights,
    'adults', r.adults, 'children', r.children, 'total', r.total, 'paid_total', r.paid_total, 'balance_due', r.balance_due,
    'currency', r.currency, 'rooms', coalesce((select jsonb_agg(jsonb_build_object('category', rc.name, 'total', rr.total))
       from public.reservation_rooms rr join public.room_categories rc on rc.id = rr.category_id where rr.reservation_id = r.id), '[]'::jsonb))
  into out;
  return out;
end $$;

create or replace function public.create_reservation(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q jsonb; uid uuid := (select auth.uid()); g jsonb := p -> 'guest'; gid uuid; gemail text; rid uuid; rcode text; hs public.hotel_settings;
  is_staff boolean := coalesce((p ->> 'staff')::boolean, false) and private.has_role(private.r_front());
  method text := nullif(p ->> 'payment_method', ''); st public.reservation_status; hold timestamptz; deadline timestamptz;
  cid uuid; rid_room uuid; got boolean; used uuid[] := '{}'; idx int := 0; nrooms int; adults int; children int; ra int; rch int;
  rm jsonb; sv jsonb; rp public.rate_plans; recent int; auth_email text;
begin
  select * into hs from public.hotel_settings limit 1;
  perform private.expire_holds();
  if not is_staff and not coalesce((p ->> 'consent')::boolean, false) then
    raise exception 'É necessário aceitar os termos e a política de privacidade.' using errcode = 'P0001';
  end if;
  gemail := lower(btrim(coalesce(g ->> 'email', '')));
  if gemail !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(btrim(coalesce(g ->> 'full_name', ''))) < 2 then
    raise exception 'Indique o nome e um email válido.' using errcode = 'P0001';
  end if;
  if not is_staff then
    select count(*) into recent from public.reservations r join public.guests gg on gg.id = r.guest_id
     where lower(gg.email) = gemail and r.created_at > now() - interval '1 hour' and r.status in ('pending', 'awaiting_payment');
    if recent >= 5 then raise exception 'Demasiadas reservas pendentes com este email.' using errcode = 'P0001'; end if;
    if method is not null and not (method = any(hs.payment_methods)) then raise exception 'Método de pagamento indisponível.' using errcode = 'P0001'; end if;
  end if;

  q := private.build_quote(p - 'skip_past');
  select * into rp from public.rate_plans where id = (q ->> 'rate_plan_id')::uuid;
  nrooms := jsonb_array_length(q -> 'rooms'); adults := (q ->> 'adults')::int; children := (q ->> 'children')::int;

  if uid is not null and not is_staff then
    select email into auth_email from auth.users where id = uid;
    gemail := lower(coalesce(auth_email, gemail));
    select id into gid from public.guests where user_id = uid;
  end if;
  if gid is null then select id into gid from public.guests where lower(email) = gemail; end if;
  if gid is null then
    insert into public.guests (user_id, full_name, email, phone, nif, country, marketing_consent)
    values (case when is_staff then null else uid end, btrim(g ->> 'full_name'), gemail, nullif(btrim(g ->> 'phone'), ''), nullif(btrim(g ->> 'nif'), ''),
            nullif(btrim(g ->> 'country'), ''), coalesce((g ->> 'marketing_consent')::boolean, false))
    returning id into gid;
  else
    update public.guests set full_name = btrim(g ->> 'full_name'), phone = coalesce(nullif(btrim(g ->> 'phone'), ''), phone),
      nif = coalesce(nullif(btrim(g ->> 'nif'), ''), nif), country = coalesce(nullif(btrim(g ->> 'country'), ''), country),
      user_id = case when not is_staff and uid is not null and user_id is null then uid else user_id end
    where id = gid;
  end if;

  if is_staff then
    st := coalesce(nullif(p ->> 'status', '')::public.reservation_status, 'confirmed');
  elsif method = 'pay_at_hotel' and rp.payment_mode = 'at_hotel' then
    st := case when hs.auto_confirm_pay_at_hotel then 'confirmed' else 'pending' end;
  elsif (q ->> 'deposit')::numeric = 0 and method is not null then
    st := case when hs.auto_confirm_pay_at_hotel then 'confirmed' else 'pending' end;
  elsif method is null then
    raise exception 'Escolha um método de pagamento.' using errcode = 'P0001';
  else
    st := 'awaiting_payment';
  end if;
  if st = 'awaiting_payment' then
    if method = 'card' then hold := now() + make_interval(mins => hs.hold_minutes); deadline := hold;
    else deadline := now() + make_interval(hours => hs.payment_deadline_hours); hold := deadline; end if;
  end if;

  insert into public.reservations (guest_id, user_id, status, check_in, check_out, adults, children, rooms_count, rate_plan_id, promo_code_id,
      currency, subtotal, discount_total, services_total, vat_total, tourist_tax_total, total, payment_method, payment_deadline, hold_expires_at,
      special_requests, source, created_by)
  values (gid, case when is_staff then null else uid end, st, (q ->> 'check_in')::date, (q ->> 'check_out')::date, adults, children, nrooms,
      rp.id, nullif(q ->> 'promo_code_id', '')::uuid, q ->> 'currency', (q ->> 'subtotal')::numeric, (q ->> 'discount')::numeric,
      (q ->> 'services_total')::numeric, (q ->> 'vat')::numeric, (q ->> 'tourist_tax')::numeric, (q ->> 'total')::numeric,
      method, deadline, hold, nullif(btrim(p ->> 'special_requests'), ''), case when is_staff then 'staff' else 'web' end, uid)
  returning id, code into rid, rcode;

  for rm in select * from jsonb_array_elements(q -> 'rooms') loop
    idx := idx + 1; cid := (rm ->> 'category_id')::uuid; got := false;
    ra := adults / nrooms + case when idx <= adults % nrooms then 1 else 0 end;
    rch := children / nrooms + case when idx <= children % nrooms then 1 else 0 end;
    for rid_room in select f from private.free_rooms(cid, (q ->> 'check_in')::date, (q ->> 'check_out')::date) f
                    where f <> all(used) order by (select number from public.rooms where id = f) loop
      begin
        insert into public.reservation_rooms (reservation_id, room_id, category_id, check_in, check_out, adults, children, nightly_average, total, blocks)
        values (rid, rid_room, cid, (q ->> 'check_in')::date, (q ->> 'check_out')::date, ra, rch,
                (rm ->> 'nightly_average')::numeric, (rm ->> 'total')::numeric, true);
        got := true; used := used || rid_room; exit;
      exception when exclusion_violation then
        continue;
      end;
    end loop;
    if not got then
      raise exception 'Já não existe disponibilidade para o quarto escolhido nestas datas. Escolha outras datas ou outra categoria.' using errcode = 'P0001';
    end if;
  end loop;

  for sv in select * from jsonb_array_elements(q -> 'services') loop
    insert into public.reservation_services (reservation_id, service_id, quantity, unit_price, total)
    values (rid, (sv ->> 'id')::uuid, (sv ->> 'qty')::int, (sv ->> 'unit_price')::numeric, (sv ->> 'total')::numeric);
  end loop;

  if nullif(q ->> 'promo_code_id', '') is not null then
    update public.promo_codes set uses = uses + 1 where id = (q ->> 'promo_code_id')::uuid and (max_uses is null or uses < max_uses);
    if not found then raise exception 'Código promocional esgotado.' using errcode = 'P0001'; end if;
  end if;

  return jsonb_build_object('id', rid, 'code', rcode, 'status', st, 'total', (q ->> 'total')::numeric, 'deposit', (q ->> 'deposit')::numeric,
    'payment_method', method, 'hold_expires_at', hold, 'payment_deadline', deadline);
end $$;
