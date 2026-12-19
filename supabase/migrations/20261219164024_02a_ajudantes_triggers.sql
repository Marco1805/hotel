create or replace function private.has_role(roles public.app_role[])
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = any(roles)
  )
  and (
    coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
  );
$$;

create or replace function private.r_all() returns public.app_role[] language sql immutable as $$ select array['super_admin','admin','receptionist','finance']::public.app_role[] $$;
create or replace function private.r_mgmt() returns public.app_role[] language sql immutable as $$ select array['super_admin','admin']::public.app_role[] $$;
create or replace function private.r_front() returns public.app_role[] language sql immutable as $$ select array['super_admin','admin','receptionist']::public.app_role[] $$;
create or replace function private.r_fin() returns public.app_role[] language sql immutable as $$ select array['super_admin','admin','finance']::public.app_role[] $$;

create or replace function private.today() returns date language sql stable as $$
  select (now() at time zone 'Europe/Lisbon')::date
$$;

create or replace function private.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger trg_touch_reservations before update on public.reservations for each row execute function private.touch_updated_at();
create trigger trg_touch_profiles before update on public.profiles for each row execute function private.touch_updated_at();
create trigger trg_touch_settings before update on public.hotel_settings for each row execute function private.touch_updated_at();
create trigger trg_touch_content before update on public.website_content for each row execute function private.touch_updated_at();

create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare rid text;
begin
  if tg_op = 'DELETE' then rid := coalesce(to_jsonb(old) ->> 'id', to_jsonb(old) ->> 'key', to_jsonb(old) ->> 'user_id');
  else rid := coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'key', to_jsonb(new) ->> 'user_id'); end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values ((select auth.uid()), tg_op, tg_table_name, rid,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['reservations','payments','refunds','rooms','room_categories','rate_plans','seasonal_rates',
    'promo_codes','offers','additional_services','hotel_services','user_roles','hotel_settings','hotels','maintenance_blocks',
    'reviews','website_content','closure_periods','cancellation_requests','gallery_images','faqs']
  loop
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end $$;

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, full_name, email, marketing_consent)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email,
          coalesce((new.raw_user_meta_data ->> 'marketing_consent')::boolean, false))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

create or replace function private.price_for_night(p_cat uuid, p_day date, p_plan uuid)
returns numeric language plpgsql stable security definer set search_path = public, pg_temp as $$
declare base numeric; wk numeric; season numeric := 0; planmod numeric := 0;
begin
  select base_price into base from public.room_categories where id = p_cat;
  select weekend_modifier_pct into wk from public.hotel_settings limit 1;
  if extract(isodow from p_day) in (5, 6) then wk := 1 + coalesce(wk, 0) / 100; else wk := 1; end if;
  select coalesce(price_modifier_pct, 0) into season from public.seasonal_rates
   where active and p_day between starts_on and ends_on and (category_id is null or category_id = p_cat)
   order by priority desc, (category_id is null) asc, price_modifier_pct desc limit 1;
  season := coalesce(season, 0);
  select coalesce(price_modifier_pct, 0) into planmod from public.rate_plans where id = p_plan;
  return round(base * wk * (1 + season / 100) * (1 + coalesce(planmod, 0) / 100), 2);
end $$;

create or replace function private.stay_price(p_cat uuid, p_ci date, p_co date, p_plan uuid)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(private.price_for_night(p_cat, d::date, p_plan)), 0)
  from generate_series(p_ci, p_co - 1, interval '1 day') d
$$;

create or replace function private.free_rooms(p_cat uuid, p_ci date, p_co date)
returns setof uuid language sql stable security definer set search_path = public, pg_temp as $$
  select r.id from public.rooms r
  where r.category_id = p_cat and r.status = 'active'
    and not exists (select 1 from public.closure_periods c where daterange(c.starts_on, c.ends_on, '[)') && daterange(p_ci, p_co, '[)'))
    and not exists (select 1 from public.maintenance_blocks m where m.room_id = r.id and daterange(m.starts_on, m.ends_on, '[)') && daterange(p_ci, p_co, '[)'))
    and not exists (select 1 from public.reservation_rooms rr where rr.room_id = r.id and rr.blocks and rr.period && daterange(p_ci, p_co, '[)'))
$$;

create or replace function private.expire_holds() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.reservations set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Reserva expirada por falta de pagamento'
  where status in ('pending', 'awaiting_payment') and hold_expires_at is not null and hold_expires_at < now() and paid_total = 0;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function private.sync_blocks() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status is distinct from old.status then
    update public.reservation_rooms
       set blocks = new.status in ('pending', 'awaiting_payment', 'confirmed', 'checked_in', 'checked_out')
     where reservation_id = new.id;
  end if;
  return new;
end $$;
create trigger trg_sync_blocks after update of status on public.reservations for each row execute function private.sync_blocks();

create or replace function private.guard_room_booking() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not new.blocks then return new; end if;
  if not exists (select 1 from public.rooms where id = new.room_id and status = 'active') then
    raise exception 'O quarto não está disponível para reservas.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.maintenance_blocks m where m.room_id = new.room_id
             and daterange(m.starts_on, m.ends_on, '[)') && daterange(new.check_in, new.check_out, '[)')) then
    raise exception 'O quarto está em manutenção nesse período.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_guard_room before insert or update of room_id, check_in, check_out, blocks on public.reservation_rooms
  for each row execute function private.guard_room_booking();

create or replace function private.guard_maintenance() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.reservation_rooms rr where rr.room_id = new.room_id and rr.blocks
             and rr.period && daterange(new.starts_on, new.ends_on, '[)')) then
    raise exception 'Existem reservas ativas neste quarto durante o período de manutenção.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_guard_maintenance before insert or update on public.maintenance_blocks for each row execute function private.guard_maintenance();

create or replace function private.guard_financials() returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() = 1 and (new.paid_total is distinct from old.paid_total or new.refunded_total is distinct from old.refunded_total
     or new.total is distinct from old.total) then
    raise exception 'Os valores financeiros só podem ser alterados através de pagamentos e reembolsos.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function private.required_now(r public.reservations) returns numeric
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare mode text; pct int;
begin
  select payment_mode into mode from public.rate_plans where id = r.rate_plan_id;
  select deposit_percent into pct from public.hotel_settings limit 1;
  return case coalesce(mode, 'deposit')
    when 'full' then r.total
    when 'deposit' then round(r.total * coalesce(pct, 30) / 100, 2)
    else 0 end;
end $$;

create or replace function private.after_payment() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare rid uuid; paid numeric; refd numeric; r public.reservations;
begin
  rid := coalesce(new.reservation_id, old.reservation_id);
  select coalesce(sum(amount), 0) into paid from public.payments where reservation_id = rid and status = 'succeeded';
  select coalesce(sum(amount), 0) into refd from public.refunds where reservation_id = rid and status = 'succeeded';
  update public.reservations set paid_total = paid, refunded_total = refd where id = rid returning * into r;
  if r.status in ('pending', 'awaiting_payment') and paid > 0 and paid >= private.required_now(r) then
    update public.reservations set status = 'confirmed', hold_expires_at = null where id = rid;
  end if;
  if r.status = 'cancelled' and paid > 0 and refd >= paid then
    update public.reservations set status = 'refunded' where id = rid;
  end if;
  return null;
end $$;
create trigger trg_after_payment after insert or update or delete on public.payments for each row execute function private.after_payment();
create trigger trg_after_refund after insert or update or delete on public.refunds for each row execute function private.after_payment();
create trigger trg_guard_financials before update on public.reservations for each row execute function private.guard_financials();

create or replace function private.notify_reservation() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare g public.guests; t text; ttl text; bdy text;
begin
  select * into g from public.guests where id = new.guest_id;
  if tg_op = 'INSERT' then
    t := 'reservation_created'; ttl := 'Nova reserva ' || new.code;
    bdy := 'Reserva ' || new.code || ' de ' || g.full_name || ' (' || new.check_in || ' a ' || new.check_out || ').';
    insert into public.notifications (audience, type, title, body, reservation_id) values ('staff', t, ttl, bdy, new.id);
    insert into public.notifications (user_id, audience, type, title, body, reservation_id, email_to)
      values (new.user_id, 'user', case new.status when 'confirmed' then 'reservation_confirmed' else 'reservation_pending' end,
              case new.status when 'confirmed' then 'Reserva ' || new.code || ' confirmada' else 'Reserva ' || new.code || ' registada' end,
              'Estadia de ' || new.check_in || ' a ' || new.check_out || '.', new.id, g.email);
  elsif new.status is distinct from old.status then
    t := case new.status
      when 'confirmed' then 'reservation_confirmed' when 'cancelled' then 'reservation_cancelled'
      when 'checked_in' then 'checked_in' when 'checked_out' then 'checked_out'
      when 'refunded' then 'reservation_refunded' when 'rejected' then 'reservation_rejected' else 'reservation_updated' end;
    ttl := case new.status
      when 'confirmed' then 'Reserva ' || new.code || ' confirmada' when 'cancelled' then 'Reserva ' || new.code || ' cancelada'
      when 'checked_in' then 'Check-in efetuado' when 'checked_out' then 'Check-out efetuado'
      when 'refunded' then 'Reembolso da reserva ' || new.code when 'rejected' then 'Reserva ' || new.code || ' recusada'
      else 'Reserva ' || new.code || ' atualizada' end;
    insert into public.notifications (user_id, audience, type, title, body, reservation_id, email_to)
      values (new.user_id, 'user', t, ttl, null, new.id, g.email);
    if new.status = 'cancelled' then
      insert into public.notifications (audience, type, title, body, reservation_id)
        values ('staff', 'reservation_cancelled', 'Reserva ' || new.code || ' cancelada', new.cancel_reason, new.id);
    end if;
  end if;
  return new;
end $$;
create trigger trg_notify_ins after insert on public.reservations for each row execute function private.notify_reservation();
create trigger trg_notify_upd after update of status on public.reservations for each row execute function private.notify_reservation();

create or replace function private.notify_payment() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reservations; g public.guests;
begin
  if new.status = 'succeeded' and (tg_op = 'INSERT' or old.status is distinct from 'succeeded') then
    select * into r from public.reservations where id = new.reservation_id;
    select * into g from public.guests where id = r.guest_id;
    insert into public.notifications (user_id, audience, type, title, body, reservation_id, email_to)
      values (r.user_id, 'user', 'payment_received', 'Pagamento recebido — reserva ' || r.code,
              'Valor: ' || new.amount || ' ' || r.currency, r.id, g.email);
    insert into public.notifications (audience, type, title, body, reservation_id)
      values ('staff', 'payment_received', 'Pagamento recebido — ' || r.code, 'Valor: ' || new.amount || ' ' || r.currency, r.id);
  end if;
  return null;
end $$;
create trigger trg_notify_payment after insert or update on public.payments for each row execute function private.notify_payment();

create or replace function private.limit_public_inserts() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int; e text := lower(coalesce(to_jsonb(new) ->> 'email', ''));
begin
  execute format('select count(*) from public.%I where created_at > now() - interval ''10 minutes''', tg_table_name) into n;
  if n >= 40 then raise exception 'Demasiados pedidos. Tente novamente dentro de alguns minutos.' using errcode = 'P0001'; end if;
  execute format('select count(*) from public.%I where lower(email) = $1 and created_at > now() - interval ''10 minutes''', tg_table_name) into n using e;
  if n >= 3 then raise exception 'Demasiados pedidos com este email. Tente novamente mais tarde.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger trg_limit_contact before insert on public.contact_messages for each row execute function private.limit_public_inserts();
