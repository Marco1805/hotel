create extension if not exists pg_net with schema extensions;

create or replace function private.queue_arrival_reminders() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer := 0; r record;
begin
  for r in
    select rs.id, rs.code, rs.check_in, rs.user_id, g.email, g.full_name
      from public.reservations rs join public.guests g on g.id = rs.guest_id
     where rs.status = 'confirmed' and rs.check_in = private.today() + 1
       and not exists (select 1 from public.notifications x where x.reservation_id = rs.id and x.type = 'reminder')
  loop
    insert into public.notifications (user_id, audience, type, title, body, reservation_id, email_to)
    values (r.user_id, 'user', 'reminder', 'Lembrete: a sua estadia começa amanhã',
      'Olá ' || r.full_name || E',\n\nesperamos por si amanhã, ' || to_char(r.check_in, 'DD/MM/YYYY') || E', na Casa Foz Hotel & Spa. O check-in é feito a partir das 15:00.\nCódigo da reserva: ' || r.code || E'\n\nSe precisar de alterar algo, responda a este email ou contacte a receção.',
      r.id, r.email);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.queue_arrival_reminders() from public, anon, authenticated;

do $$ begin
  begin perform cron.unschedule('lembretes-chegada'); exception when others then null; end;
  begin perform cron.unschedule('enviar-emails'); exception when others then null; end;
  perform cron.schedule('lembretes-chegada', '0 9 * * *', 'select private.queue_arrival_reminders()');
  perform cron.schedule('enviar-emails', '*/2 * * * *', $c$select net.http_post(url := 'https://ocnudxuvtpscytbkpgrb.supabase.co/functions/v1/processar-notificacoes', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb)$c$);
end $$;
