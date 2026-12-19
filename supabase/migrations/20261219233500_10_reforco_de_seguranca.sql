-- 1) Avaliações públicas: não expor user_id nem reservation_id a visitantes anónimos.
revoke select on public.reviews from anon;
grant select (id, guest_name, rating, comment, status, created_at) on public.reviews to anon;

-- 2) Newsletter: mesmo limite de pedidos que o formulário de contacto.
drop trigger if exists trg_limit_newsletter on public.newsletter_subscribers;
create trigger trg_limit_newsletter before insert on public.newsletter_subscribers
  for each row execute function private.limit_public_inserts();

-- 3) Reservas feitas no site: limite global para impedir bloqueio dos quartos com pedidos em massa.
create or replace function private.limit_web_reservations() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n int;
begin
  if new.source = 'web' then
    select count(*) into n from public.reservations where source = 'web' and created_at > now() - interval '10 minutes';
    if n >= 25 then raise exception 'Demasiados pedidos de reserva neste momento. Tente novamente dentro de alguns minutos.' using errcode = 'P0001'; end if;
    select count(*) into n from public.reservations where source = 'web' and status in ('pending','awaiting_payment') and created_at > now() - interval '24 hours';
    if n >= 120 then raise exception 'Demasiadas reservas por confirmar. Contacte o hotel.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke all on function private.limit_web_reservations() from public, anon, authenticated;
drop trigger if exists trg_limit_web_reservations on public.reservations;
create trigger trg_limit_web_reservations before insert on public.reservations
  for each row execute function private.limit_web_reservations();
