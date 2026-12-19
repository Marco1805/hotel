-- Privilégios base: nada para anon/authenticated por omissão
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

do $$
declare t text;
begin
  -- RLS em todas as tabelas
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  -- Leitura pública (conteúdo do site)
  foreach t in array array['hotels','hotel_settings','room_images','amenities','room_amenities','website_content'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "leitura publica" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
  -- Conteúdo ativo visível ao público; equipa vê tudo
  foreach t in array array['room_categories','hotel_services','gallery_images','faqs','offers','additional_services','rate_plans','seasonal_rates'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "leitura ativos" on public.%I for select to anon, authenticated using (active or (select private.has_role(private.r_all())))', t);
  end loop;
  -- Escrita por gestão
  foreach t in array array['hotels','hotel_settings','room_images','amenities','room_amenities','website_content','room_categories',
                           'hotel_services','gallery_images','faqs','offers','additional_services','rooms','closure_periods'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "gestao insere" on public.%I for insert to authenticated with check ((select private.has_role(private.r_mgmt())))', t);
    execute format('create policy "gestao atualiza" on public.%I for update to authenticated using ((select private.has_role(private.r_mgmt()))) with check ((select private.has_role(private.r_mgmt())))', t);
    execute format('create policy "gestao apaga" on public.%I for delete to authenticated using ((select private.has_role(private.r_mgmt())))', t);
  end loop;
  -- Tarifas, preços e promoções: gestão + financeiro
  foreach t in array array['rate_plans','seasonal_rates','promo_codes'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "preco insere" on public.%I for insert to authenticated with check ((select private.has_role(private.r_fin())))', t);
    execute format('create policy "preco atualiza" on public.%I for update to authenticated using ((select private.has_role(private.r_fin()))) with check ((select private.has_role(private.r_fin())))', t);
    execute format('create policy "preco apaga" on public.%I for delete to authenticated using ((select private.has_role(private.r_fin())))', t);
  end loop;
end $$;

-- Quartos, encerramentos, promoções: leitura pela equipa
grant select on public.rooms, public.closure_periods, public.promo_codes to authenticated;
create policy "equipa le quartos" on public.rooms for select to authenticated using ((select private.has_role(private.r_all())));
create policy "equipa le encerramentos" on public.closure_periods for select to authenticated using ((select private.has_role(private.r_all())));
create policy "equipa le promocoes" on public.promo_codes for select to authenticated using ((select private.has_role(private.r_all())));

-- Manutenção
grant select, insert, update, delete on public.maintenance_blocks to authenticated;
create policy "equipa le manutencao" on public.maintenance_blocks for select to authenticated using ((select private.has_role(private.r_all())));
create policy "rececao insere manutencao" on public.maintenance_blocks for insert to authenticated with check ((select private.has_role(private.r_front())));
create policy "rececao atualiza manutencao" on public.maintenance_blocks for update to authenticated using ((select private.has_role(private.r_front()))) with check ((select private.has_role(private.r_front())));
create policy "rececao apaga manutencao" on public.maintenance_blocks for delete to authenticated using ((select private.has_role(private.r_front())));

-- Perfis
grant select, update on public.profiles to authenticated;
create policy "perfil proprio ou equipa" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.has_role(private.r_all())));
create policy "perfil proprio atualiza" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Papéis
grant select, insert, update, delete on public.user_roles to authenticated;
create policy "papeis proprios ou gestao" on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or (select private.has_role(private.r_mgmt())));
create policy "superadmin insere papeis" on public.user_roles for insert to authenticated with check ((select private.has_role(array['super_admin']::public.app_role[])));
create policy "superadmin atualiza papeis" on public.user_roles for update to authenticated using ((select private.has_role(array['super_admin']::public.app_role[]))) with check ((select private.has_role(array['super_admin']::public.app_role[])));
create policy "superadmin apaga papeis" on public.user_roles for delete to authenticated using ((select private.has_role(array['super_admin']::public.app_role[])));

-- Hóspedes e notas
grant select, update on public.guests to authenticated;
create policy "hospede proprio ou equipa" on public.guests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(private.r_all())));
create policy "hospede proprio atualiza" on public.guests for update to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(private.r_front())))
  with check (user_id = (select auth.uid()) or (select private.has_role(private.r_front())));
grant select, insert, delete on public.guest_notes to authenticated;
create policy "rececao le notas hospede" on public.guest_notes for select to authenticated using ((select private.has_role(private.r_front())));
create policy "rececao cria notas hospede" on public.guest_notes for insert to authenticated with check ((select private.has_role(private.r_front())) and created_by = (select auth.uid()));
create policy "gestao apaga notas hospede" on public.guest_notes for delete to authenticated using ((select private.has_role(private.r_mgmt())));

-- Reservas
grant select, update on public.reservations to authenticated;
create policy "reserva propria ou equipa" on public.reservations for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(private.r_all())));
create policy "rececao atualiza reservas" on public.reservations for update to authenticated
  using ((select private.has_role(private.r_front()))) with check ((select private.has_role(private.r_front())));
grant select, update on public.reservation_rooms to authenticated;
create policy "quartos da reserva" on public.reservation_rooms for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id and (r.user_id = (select auth.uid()) or (select private.has_role(private.r_all())))));
create policy "rececao atualiza quartos da reserva" on public.reservation_rooms for update to authenticated
  using ((select private.has_role(private.r_front()))) with check ((select private.has_role(private.r_front())));
grant select on public.reservation_services to authenticated;
create policy "servicos da reserva" on public.reservation_services for select to authenticated
  using (exists (select 1 from public.reservations r where r.id = reservation_id and (r.user_id = (select auth.uid()) or (select private.has_role(private.r_all())))));
grant select, insert, delete on public.reservation_notes to authenticated;
create policy "equipa le notas reserva" on public.reservation_notes for select to authenticated using ((select private.has_role(private.r_all())));
create policy "rececao cria notas reserva" on public.reservation_notes for insert to authenticated with check ((select private.has_role(private.r_front())) and created_by = (select auth.uid()));
create policy "gestao apaga notas reserva" on public.reservation_notes for delete to authenticated using ((select private.has_role(private.r_mgmt())));

grant select on public.cancellation_requests to authenticated;
create policy "pedido proprio ou equipa" on public.cancellation_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role(private.r_front())));

-- Pagamentos e reembolsos (escrita só por funções)
grant select on public.payments, public.refunds to authenticated;
create policy "pagamento proprio ou equipa" on public.payments for select to authenticated
  using ((select private.has_role(array['super_admin','admin','receptionist','finance']::public.app_role[]))
         or exists (select 1 from public.reservations r where r.id = reservation_id and r.user_id = (select auth.uid())));
create policy "reembolso proprio ou equipa" on public.refunds for select to authenticated
  using ((select private.has_role(array['super_admin','admin','receptionist','finance']::public.app_role[]))
         or exists (select 1 from public.reservations r where r.id = reservation_id and r.user_id = (select auth.uid())));

-- Avaliações
grant select on public.reviews to anon, authenticated;
grant update, delete on public.reviews to authenticated;
create policy "avaliacoes aprovadas" on public.reviews for select to anon, authenticated
  using (status = 'approved' or user_id = (select auth.uid()) or (select private.has_role(private.r_all())));
create policy "gestao modera avaliacoes" on public.reviews for update to authenticated using ((select private.has_role(private.r_mgmt()))) with check ((select private.has_role(private.r_mgmt())));
create policy "gestao apaga avaliacoes" on public.reviews for delete to authenticated using ((select private.has_role(private.r_mgmt())));

-- Contactos e newsletter
grant insert on public.contact_messages, public.newsletter_subscribers to anon, authenticated;
grant select, update on public.contact_messages to authenticated;
grant select, update, delete on public.newsletter_subscribers to authenticated;
create policy "qualquer pessoa contacta" on public.contact_messages for insert to anon, authenticated with check (consent);
create policy "rececao le contactos" on public.contact_messages for select to authenticated using ((select private.has_role(private.r_front())));
create policy "rececao trata contactos" on public.contact_messages for update to authenticated using ((select private.has_role(private.r_front()))) with check ((select private.has_role(private.r_front())));
create policy "qualquer pessoa subscreve" on public.newsletter_subscribers for insert to anon, authenticated with check (active);
create policy "gestao le newsletter" on public.newsletter_subscribers for select to authenticated using ((select private.has_role(private.r_mgmt())));
create policy "gestao atualiza newsletter" on public.newsletter_subscribers for update to authenticated using ((select private.has_role(private.r_mgmt()))) with check ((select private.has_role(private.r_mgmt())));
create policy "gestao apaga newsletter" on public.newsletter_subscribers for delete to authenticated using ((select private.has_role(private.r_mgmt())));

-- Favoritos
grant select, insert, delete on public.favorites to authenticated;
create policy "favoritos proprios le" on public.favorites for select to authenticated using (user_id = (select auth.uid()));
create policy "favoritos proprios insere" on public.favorites for insert to authenticated with check (user_id = (select auth.uid()));
create policy "favoritos proprios apaga" on public.favorites for delete to authenticated using (user_id = (select auth.uid()));

-- Notificações
grant select, update on public.notifications to authenticated;
create policy "notificacoes proprias ou equipa" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) or (audience = 'staff' and (select private.has_role(private.r_all()))));
create policy "notificacoes marcar lida" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) or (audience = 'staff' and (select private.has_role(private.r_all()))))
  with check (user_id = (select auth.uid()) or (audience = 'staff' and (select private.has_role(private.r_all()))));

-- Auditoria
grant select on public.audit_logs to authenticated;
create policy "gestao le auditoria" on public.audit_logs for select to authenticated using ((select private.has_role(private.r_mgmt())));

-- Storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('hotel-images', 'hotel-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('room-images', 'room-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('gallery', 'gallery', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('service-images', 'service-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('offer-images', 'offer-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif']),
  ('reservation-documents', 'reservation-documents', false, 5242880, array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

create policy "gestao envia imagens" on storage.objects for insert to authenticated
  with check (bucket_id in ('hotel-images','room-images','gallery','service-images','offer-images') and (select private.has_role(private.r_mgmt())));
create policy "gestao atualiza imagens" on storage.objects for update to authenticated
  using (bucket_id in ('hotel-images','room-images','gallery','service-images','offer-images') and (select private.has_role(private.r_mgmt())));
create policy "gestao apaga imagens" on storage.objects for delete to authenticated
  using (bucket_id in ('hotel-images','room-images','gallery','service-images','offer-images') and (select private.has_role(private.r_mgmt())));
create policy "documentos equipa envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'reservation-documents' and (select private.has_role(private.r_front())));
create policy "documentos equipa ou dono le" on storage.objects for select to authenticated
  using (bucket_id = 'reservation-documents' and ((select private.has_role(private.r_all())) or (storage.foldername(name))[1] = (select auth.uid())::text));
create policy "documentos equipa apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'reservation-documents' and (select private.has_role(private.r_mgmt())));
