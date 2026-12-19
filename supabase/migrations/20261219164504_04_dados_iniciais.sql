do $seed$
declare
  hid uuid; c_std uuid; c_sup uuid; c_dlx uuid; c_sui uuid; c_pre uuid; i int;
  base text := 'https://commons.wikimedia.org/wiki/Special:FilePath/';
  img_a text := base || 'Bed_at_Elite_Hotel_Ideon_Lund_in_October_2023.jpg?width=1600';
  img_b text := base || 'Bed_at_Hotel_Esplanade_in_Stockholm_in_the_evening.jpg?width=1600';
  img_c text := base || 'Bed_at_hotel_room_at_Hotel_Palace_Tallinn.jpg?width=1600';
  img_d text := base || 'Coffee_and_infused_water_on_a_table_near_a_bed_in_a_hotel_room.jpg?width=1200';
  img_pool text := base || 'Swimming_pool_and_main_building_of_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg?width=1600';
  img_pool2 text := base || 'Swimming_pool_and_terrasse_of_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg?width=1600';
  img_spa text := base || 'Indoor_pool_and_showers_of_the_spa_at_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg?width=1600';
  img_spa2 text := base || 'Indoor_pool_of_spa_with_open_door_at_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg?width=1600';
  img_foz text := base || 'Porto_-_Foz_do_Douro_(30567858695).jpg?width=2000';
  img_foz2 text := base || 'Foz_do_Douro_(26387458906).jpg?width=1600';
  img_din text := base || 'Dining_room_at_Llanthony_Priory_hotel_-_geograph.org.uk_-_1767747.jpg?width=1200';
begin
  insert into public.hotels (name, tagline, description, address, postal_code, city, country, phone, email, latitude, longitude, stars, social)
  values ('Casa Foz Hotel & Spa', 'Um hotel de cinco estrelas na Foz do Douro, entre o rio e o Atlântico.',
    'A Casa Foz é um hotel de 30 quartos no Passeio Alegre, no Porto. Combina arquitetura de granito e madeira com um spa, um restaurante de cozinha portuguesa contemporânea e um serviço de receção atento a cada pormenor da estadia.',
    'Rua do Passeio Alegre 120', '4150-570', 'Porto', 'Portugal', '+351 220 000 000', 'reservas@casafoz.example', 41.151900, -8.676300, 5,
    '{"instagram":"https://www.instagram.com/","facebook":"https://www.facebook.com/","linkedin":"https://www.linkedin.com/"}')
  returning id into hid;

  insert into public.hotel_settings (hotel_id, cancellation_policy) values (hid,
    'Cancelamento gratuito até 48 horas antes da data de entrada na tarifa Standard e até 7 dias na tarifa Flexível. A tarifa Não reembolsável não permite cancelamento nem alteração. Em caso de cancelamento tardio ou não comparência, é cobrada a primeira noite.');

  insert into public.amenities (name, icon, sort) values
    ('Ar condicionado', 'snowflake', 1), ('Wi-Fi gratuito', 'wifi', 2), ('Televisão de ecrã plano', 'tv', 3), ('Minibar', 'wine', 4),
    ('Cofre', 'lock', 5), ('Secretária de trabalho', 'desk', 6), ('Máquina de café Nespresso', 'coffee', 7), ('Roupão e chinelos', 'robe', 8),
    ('Varanda', 'balcony', 9), ('Banheira', 'bath', 10), ('Duche de chuva', 'shower', 11), ('Sala de estar', 'sofa', 12), ('Vista rio ou mar', 'view', 13);

  insert into public.room_categories (slug, name, tier, summary, description, capacity_adults, capacity_children, beds_count, bed_type, area_m2, view, bathroom,
    base_price, min_nights, max_nights, included_services, conditions, cancellation_policy, cover_url, sort) values
   ('standard', 'Standard', 1, 'Quarto confortável, virado para o jardim interior.',
    'Um quarto sereno e funcional, com cama de casal, secretária e casa de banho em mármore. Pensado para estadias curtas, de trabalho ou de lazer.',
     2, 1, 1, 'Cama de casal king size', 24, 'Jardim interior', 'Duche de chuva, produtos de banho de autor', 120, 1, 30,
     array['Wi-Fi gratuito','Acesso ao ginásio','Água e café de cortesia'], 'Check-in a partir das 15:00 e check-out até às 12:00. Não é permitido fumar.',
     'Cancelamento gratuito até 48 horas antes da entrada.', img_a, 1),
   ('superior', 'Superior', 2, 'Mais espaço e luz, com vista para a rua do Passeio Alegre.',
    'Quarto amplo com zona de estar e secretária. A luz da tarde entra pelas janelas altas e a cama king size tem roupa de cama em algodão egípcio.',
     2, 1, 1, 'Cama de casal king size', 30, 'Rua e jardins do Passeio Alegre', 'Duche de chuva e banheira', 165, 1, 30,
     array['Wi-Fi gratuito','Acesso ao ginásio','Acesso à piscina exterior','Água e café de cortesia'], 'Check-in a partir das 15:00 e check-out até às 12:00. Não é permitido fumar.',
     'Cancelamento gratuito até 48 horas antes da entrada.', img_b, 2),
   ('deluxe', 'Deluxe', 3, 'Quarto com varanda e vista para o rio Douro.',
    'Quarto com varanda privada virada ao estuário do Douro. Inclui sofá-cama para uma terceira pessoa e casa de banho com banheira independente.',
     3, 1, 2, 'Cama king size e sofá-cama', 38, 'Rio Douro', 'Banheira independente e duche de chuva', 220, 1, 30,
     array['Wi-Fi gratuito','Acesso ao spa (circuito de águas)','Acesso à piscina exterior','Pequeno-almoço de cortesia na primeira noite'], 'Check-in a partir das 15:00 e check-out até às 12:00. Não é permitido fumar.',
     'Cancelamento gratuito até 48 horas antes da entrada.', img_c, 3),
   ('suite', 'Suite', 4, 'Sala e quarto separados, com varanda sobre o Atlântico.',
    'Suite com quarto e sala independentes, varanda ampla e vista para o mar. Indicada para estadias longas e para famílias.',
     3, 2, 2, 'Cama king size e sofá-cama', 52, 'Oceano Atlântico', 'Banheira independente, duche de chuva e bidé', 340, 2, 30,
     array['Wi-Fi gratuito','Acesso ao spa (circuito de águas)','Acesso à piscina exterior','Pequeno-almoço incluído','Serviço de quarto 24 horas'], 'Check-in a partir das 15:00 e check-out até às 12:00. Estadia mínima de 2 noites.',
     'Cancelamento gratuito até 7 dias antes da entrada.', img_d, 4),
   ('suite-premium', 'Suite Premium', 5, 'A suite de topo, com terraço privado e vista panorâmica.',
    'A maior suite do hotel, no último piso. Dois quartos, sala, terraço privado com vista panorâmica sobre o rio e o mar e atendimento personalizado.',
     4, 2, 2, 'Duas camas king size', 78, 'Panorâmica, rio e mar', 'Duas casas de banho completas', 520, 2, 30,
     array['Wi-Fi gratuito','Acesso ao spa (circuito de águas)','Acesso à piscina exterior','Pequeno-almoço incluído','Serviço de quarto 24 horas','Transfer do aeroporto'], 'Check-in a partir das 15:00 e check-out até às 12:00. Estadia mínima de 2 noites.',
     'Cancelamento gratuito até 7 dias antes da entrada.', img_foz2, 5);

  select id into c_std from public.room_categories where slug = 'standard';
  select id into c_sup from public.room_categories where slug = 'superior';
  select id into c_dlx from public.room_categories where slug = 'deluxe';
  select id into c_sui from public.room_categories where slug = 'suite';
  select id into c_pre from public.room_categories where slug = 'suite-premium';

  for i in 1..10 loop insert into public.rooms (category_id, number, floor) values (c_std, (100 + i)::text, case when i <= 5 then 1 else 2 end); end loop;
  for i in 1..8 loop insert into public.rooms (category_id, number, floor) values (c_sup, (200 + i)::text, 2); end loop;
  for i in 1..6 loop insert into public.rooms (category_id, number, floor) values (c_dlx, (300 + i)::text, 3); end loop;
  for i in 1..4 loop insert into public.rooms (category_id, number, floor) values (c_sui, (400 + i)::text, 4); end loop;
  for i in 1..2 loop insert into public.rooms (category_id, number, floor) values (c_pre, (500 + i)::text, 5); end loop;

  insert into public.room_images (category_id, url, alt, credit, sort) values
    (c_std, img_a, 'Quarto Standard com cama de casal', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 1),
    (c_std, img_d, 'Pormenor da mesa de cabeceira do quarto', 'Foto: Shixart1985, Wikimedia Commons, CC BY 2.0', 2),
    (c_sup, img_b, 'Quarto Superior ao final da tarde', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 1),
    (c_sup, img_a, 'Cama king size com roupa de cama em algodão', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 2),
    (c_dlx, img_c, 'Quarto Deluxe com cama king size', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 1),
    (c_dlx, img_b, 'Zona de descanso do quarto Deluxe', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 2),
    (c_sui, img_d, 'Suite com zona de estar', 'Foto: Shixart1985, Wikimedia Commons, CC BY 2.0', 1),
    (c_sui, img_c, 'Quarto principal da Suite', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 2),
    (c_sui, img_foz2, 'Vista da Suite sobre a Foz do Douro', 'Foto: Wikimedia Commons, CC BY-SA 2.0', 3),
    (c_pre, img_foz2, 'Vista panorâmica da Suite Premium', 'Foto: Wikimedia Commons, CC BY-SA 2.0', 1),
    (c_pre, img_b, 'Quarto da Suite Premium', 'Foto: JIP, Wikimedia Commons, CC BY-SA 4.0', 2);

  insert into public.room_amenities (category_id, amenity_id)
  select c.id, am.id from public.room_categories c cross join public.amenities am
   where am.name in ('Ar condicionado','Wi-Fi gratuito','Televisão de ecrã plano','Cofre','Secretária de trabalho','Máquina de café Nespresso','Roupão e chinelos','Duche de chuva');
  insert into public.room_amenities (category_id, amenity_id) select c.id, am.id from public.room_categories c cross join public.amenities am
   where c.slug <> 'standard' and am.name in ('Minibar','Banheira');
  insert into public.room_amenities (category_id, amenity_id) select c.id, am.id from public.room_categories c cross join public.amenities am
   where c.slug in ('deluxe','suite','suite-premium') and am.name in ('Varanda','Vista rio ou mar');
  insert into public.room_amenities (category_id, amenity_id) select c.id, am.id from public.room_categories c cross join public.amenities am
   where c.slug in ('suite','suite-premium') and am.name = 'Sala de estar';

  insert into public.rate_plans (code, name, description, price_modifier_pct, breakfast_included, refundable, free_cancellation_days, payment_mode, sort) values
    ('standard', 'Standard', 'Tarifa base. Pagamento de 30% na reserva e restante no hotel. Cancelamento gratuito até 48 horas antes.', 0, false, true, 2, 'deposit', 1),
    ('flexible', 'Flexível, pagamento no hotel', 'Sem pagamento antecipado. Cancelamento gratuito até 7 dias antes da entrada.', 8, false, true, 7, 'at_hotel', 2),
    ('breakfast', 'Com pequeno-almoço', 'Inclui pequeno-almoço buffet para todos os hóspedes. Pagamento de 30% na reserva.', 10, true, true, 2, 'deposit', 3),
    ('nonrefundable', 'Não reembolsável', 'Melhor preço. Pagamento total na reserva, sem direito a cancelamento ou alteração.', -12, false, false, 0, 'full', 4);

  insert into public.seasonal_rates (name, kind, starts_on, ends_on, price_modifier_pct, min_nights, priority) values
    ('Natal e Ano Novo', 'holiday', '2026-12-20', '2027-01-03', 30, 2, 5),
    ('Época baixa', 'season', '2027-01-10', '2027-03-15', -10, null, 1),
    ('Páscoa', 'holiday', '2027-03-25', '2027-03-29', 20, 2, 5),
    ('Festa de São João', 'holiday', '2027-06-22', '2027-06-24', 35, 2, 6),
    ('Época alta', 'season', '2027-07-01', '2027-09-15', 25, null, 2),
    ('Natal e Ano Novo', 'holiday', '2027-12-20', '2028-01-03', 30, 2, 5);

  insert into public.promo_codes (code, description, discount_type, discount_value, valid_until, min_nights, max_uses) values
    ('BEMVINDO10', 'Desconto de 10% na primeira reserva', 'percent', 10, '2027-12-31', 1, 500),
    ('FOZ3NOITES', 'Desconto de 15% em estadias de 3 ou mais noites', 'percent', 15, '2027-12-31', 3, 300),
    ('SPA25', 'Desconto fixo de 25 EUR em estadias com spa', 'fixed', 25, '2027-12-31', 2, 200);

  insert into public.offers (slug, title, summary, description, image_url, badge, discount_type, discount_value, price_from, promo_code_id, starts_on, ends_on, conditions, min_nights, sort)
  select 'estadia-3-noites', 'Estadia de três noites', 'Três noites ou mais com 15% de desconto.',
    'Reserve três ou mais noites em qualquer categoria e receba 15% de desconto sobre o preço dos quartos. Inclui acesso ao ginásio e à piscina exterior.',
    img_pool, '-15%', 'percent', 15, 102, p.id, '2026-12-01', '2027-12-31', 'Usar o código FOZ3NOITES na reserva. Não acumulável com outras promoções. Sujeito a disponibilidade.', 3, 1
  from public.promo_codes p where p.code = 'FOZ3NOITES';
  insert into public.offers (slug, title, summary, description, image_url, badge, discount_type, discount_value, price_from, promo_code_id, starts_on, ends_on, conditions, min_nights, sort)
  select 'pacote-spa', 'Pacote Spa', 'Duas noites com circuito de águas e massagem.',
    'Duas noites em quarto Deluxe, circuito de águas no spa para duas pessoas e uma massagem de 60 minutos por pessoa. Desconto de 25 EUR na reserva.',
    img_spa, 'Spa', 'fixed', 25, 515, p.id, '2026-12-01', '2027-12-31', 'Usar o código SPA25. A massagem deve ser marcada com 48 horas de antecedência.', 2, 2
  from public.promo_codes p where p.code = 'SPA25';
  insert into public.offers (slug, title, summary, description, image_url, badge, discount_type, discount_value, price_from, promo_code_id, starts_on, ends_on, conditions, min_nights, sort)
  select 'primeira-estadia', 'Primeira estadia', 'Desconto de 10% para quem reserva connosco pela primeira vez.',
    'Desconto de 10% na primeira reserva feita no site, em qualquer categoria de quarto.',
    img_foz, '-10%', 'percent', 10, 108, p.id, '2026-12-01', '2027-12-31', 'Usar o código BEMVINDO10. Válido uma vez por cliente.', 1, 3
  from public.promo_codes p where p.code = 'BEMVINDO10';

  insert into public.additional_services (name, description, price, pricing_type, sort) values
    ('Pequeno-almoço buffet', 'Servido das 07:30 às 11:00 no restaurante.', 18, 'per_person', 1),
    ('Transfer do aeroporto', 'Viatura privada entre o Aeroporto Francisco Sá Carneiro e o hotel.', 35, 'per_stay', 2),
    ('Estacionamento coberto', 'Lugar reservado na garagem do hotel.', 12, 'per_night', 3),
    ('Saída tardia até às 16:00', 'Sujeita a disponibilidade no dia da saída.', 40, 'per_stay', 4),
    ('Massagem de 60 minutos', 'Massagem de relaxamento no spa, por pessoa.', 75, 'per_person', 5),
    ('Jantar no restaurante', 'Menu de três momentos com harmonização de vinhos do Douro, por pessoa.', 55, 'per_person', 6),
    ('Cama extra', 'Cama suplementar no quarto.', 30, 'per_night', 7);

  insert into public.hotel_services (slug, title, summary, description, details, image_url, icon, sort) values
    ('restaurante', 'Restaurante', 'Cozinha portuguesa contemporânea, com produto do Norte.', 'O restaurante serve almoço e jantar, com peixe da costa, carnes do Barroso e uma carta de vinhos do Douro e do Dão.', 'Almoço das 12:30 às 15:00. Jantar das 19:30 às 22:30. Reserva recomendada.', img_din, 'utensils', 1),
    ('bar', 'Bar e terraço', 'Cocktails, vinhos do Porto e vista para o rio.', 'O bar abre ao final da manhã e tem esplanada virada ao Douro. Carta de vinhos do Porto com mais de 40 referências.', 'Aberto todos os dias das 11:00 à 00:00.', img_foz, 'glass', 2),
    ('piscina', 'Piscina exterior', 'Piscina aquecida com solário e apoio de bar.', 'Piscina exterior aquecida, com espreguiçadeiras e toalhas incluídas. Acesso gratuito para hóspedes.', 'Das 09:00 às 20:00, de abril a outubro.', img_pool2, 'waves', 3),
    ('spa', 'Spa e circuito de águas', 'Piscina interior, sauna, banho turco e tratamentos.', 'O spa tem piscina interior aquecida, sauna, banho turco e quatro salas de tratamento. Os tratamentos são marcados na receção.', 'Das 10:00 às 20:00. Circuito de águas incluído nas categorias Deluxe e superiores.', img_spa2, 'sparkles', 4),
    ('ginasio', 'Ginásio', 'Equipamento cardiovascular e de musculação.', 'Ginásio equipado com passadeiras, bicicletas e pesos livres, aberto aos hóspedes durante todo o dia.', 'Das 06:30 às 22:00.', img_c, 'dumbbell', 5),
    ('estacionamento', 'Estacionamento', 'Garagem coberta com lugares reservados.', 'Garagem coberta no edifício, com carregamento para veículos elétricos mediante pedido.', 'Tarifa de 12 EUR por noite.', img_foz2, 'car', 6),
    ('wifi', 'Wi-Fi', 'Internet de alta velocidade em todo o hotel.', 'Rede Wi-Fi gratuita em quartos e áreas comuns.', 'Sem custo para hóspedes.', null, 'wifi', 7),
    ('servico-de-quarto', 'Serviço de quarto', 'Refeições e bebidas servidas no quarto.', 'Serviço de quarto disponível das 07:00 às 23:00, com a carta do restaurante.', 'Das 07:00 às 23:00.', null, 'bell', 8),
    ('pequeno-almoco', 'Pequeno-almoço', 'Buffet com produtos locais e pratos quentes.', 'Buffet com pão e pastelaria da casa, fruta, queijos e enchidos do Norte e pratos quentes confecionados na hora.', 'Das 07:30 às 11:00.', img_din, 'sun', 9),
    ('transfer', 'Transfer do aeroporto', 'Viatura privada entre o aeroporto e o hotel.', 'Transfer privado a partir do Aeroporto Francisco Sá Carneiro, a cerca de 25 minutos do hotel. Reserva com 24 horas de antecedência.', 'Tarifa de 35 EUR por viagem.', null, 'plane', 10),
    ('salas-de-reunioes', 'Salas de reuniões', 'Duas salas com luz natural e equipamento audiovisual.', 'Duas salas para 12 e 30 pessoas, com projetor, som e serviço de café.', 'Pedido de orçamento através da página de contactos.', null, 'users', 11),
    ('eventos', 'Eventos', 'Casamentos, jantares privados e eventos de empresa.', 'Organizamos eventos até 80 pessoas no salão e no jardim, com menu e coordenação feitos à medida.', 'Pedido de orçamento através da página de contactos.', img_pool, 'calendar', 12);

  insert into public.gallery_images (category, url, caption, credit, sort) values
    ('fachada', img_foz, 'A Foz do Douro, junto ao hotel', 'Wikimedia Commons, CC BY-SA 2.0', 1),
    ('exterior', img_foz2, 'O estuário do Douro ao final do dia', 'Wikimedia Commons, CC BY-SA 2.0', 2),
    ('piscina', img_pool, 'Piscina exterior', 'Wikimedia Commons, CC BY-SA 4.0', 3),
    ('piscina', img_pool2, 'Terraço da piscina', 'Wikimedia Commons, CC BY-SA 4.0', 4),
    ('spa', img_spa, 'Circuito de águas', 'Wikimedia Commons, CC BY-SA 4.0', 5),
    ('spa', img_spa2, 'Piscina interior do spa', 'Wikimedia Commons, CC BY-SA 4.0', 6),
    ('quartos', img_a, 'Quarto Standard', 'JIP, Wikimedia Commons, CC BY-SA 4.0', 7),
    ('quartos', img_b, 'Quarto Superior', 'JIP, Wikimedia Commons, CC BY-SA 4.0', 8),
    ('suites', img_c, 'Quarto Deluxe', 'JIP, Wikimedia Commons, CC BY-SA 4.0', 9),
    ('suites', img_d, 'Suite', 'Shixart1985, Wikimedia Commons, CC BY 2.0', 10),
    ('restaurante', img_din, 'Sala do restaurante', 'Ceridwen, Wikimedia Commons, CC BY-SA 2.0', 11);

  insert into public.faqs (question, answer, sort) values
    ('A que horas são o check-in e o check-out?', 'O check-in faz-se a partir das 15:00 e o check-out até às 12:00. Pode pedir saída tardia até às 16:00, sujeita a disponibilidade.', 1),
    ('Posso cancelar a minha reserva?', 'Sim. Na tarifa Standard o cancelamento é gratuito até 48 horas antes da entrada e na tarifa Flexível até 7 dias antes. A tarifa Não reembolsável não permite cancelamento.', 2),
    ('Como é feito o pagamento?', 'Na tarifa Standard paga 30% na reserva e o restante no hotel. Na tarifa Flexível paga tudo no hotel e na tarifa Não reembolsável paga o total na reserva.', 3),
    ('O hotel aceita crianças?', 'Sim. As crianças até aos 6 anos não pagam alojamento quando utilizam as camas existentes no quarto. Pode pedir berço sem custo.', 4),
    ('Existe estacionamento?', 'Sim. A garagem coberta custa 12 EUR por noite e tem carregamento para veículos elétricos mediante pedido.', 5),
    ('O hotel aceita animais de companhia?', 'Aceitamos cães de pequeno porte, mediante pedido prévio e uma taxa de 25 EUR por estadia.', 6),
    ('Como chego ao hotel a partir do aeroporto?', 'O Aeroporto Francisco Sá Carneiro fica a cerca de 25 minutos de carro. Oferecemos transfer privado por 35 EUR, a reservar com 24 horas de antecedência.', 7),
    ('Há taxa turística?', 'Sim. A taxa turística é de 2 EUR por adulto e por noite, até um máximo de 7 noites, e está incluída no total apresentado na reserva.', 8);

  insert into public.website_content (key, value) values
    ('home', '{"eyebrow":"Foz do Douro, Porto","title":"Casa Foz","subtitle":"Trinta quartos entre o rio e o Atlântico, com spa, restaurante e serviço personalizado.","about_title":"Uma casa à beira do estuário","about_text":"A Casa Foz ocupa um edifício de granito de 1912 no Passeio Alegre. Mantivemos as janelas altas, as escadas de pedra e a madeira original, e acrescentámos o conforto que se espera de um hotel de cinco estrelas.","stats":[{"value":"30","label":"quartos e suites"},{"value":"1912","label":"ano do edifício"},{"value":"25 min","label":"do aeroporto"}]}'),
    ('about', '{"title":"Sobre a Casa Foz","intro":"A Casa Foz abriu depois de uma reabilitação de dois anos, conduzida com arquitetos e artesãos do Porto.","sections":[{"title":"O edifício","text":"O edifício foi construído em 1912 como residência de uma família de armadores e conserva a fachada de granito, o hall com escadaria e os azulejos originais. Os quartos foram redesenhados para dar mais luz e silêncio."},{"title":"A cozinha","text":"O restaurante trabalha com produtores do Norte de Portugal e pescadores de Matosinhos. A carta muda com as estações e acompanha vinhos do Douro, do Dão e do Alentejo."},{"title":"O serviço","text":"A equipa de receção e de concierge ajuda a organizar visitas a caves, reservas de restaurantes e transportes. Falamos português, inglês, espanhol e francês."}]}'),
    ('contacts', '{"title":"Contactos","intro":"A receção atende todos os dias, entre as 08:00 e as 23:00. Para pedidos de eventos e reuniões, use o formulário.","hours":"Receção aberta 24 horas. Atendimento telefónico das 08:00 às 23:00.","map_embed":"https://www.openstreetmap.org/export/embed.html?bbox=-8.6890%2C41.1450%2C-8.6640%2C41.1590&layer=mapnik&marker=41.1519%2C-8.6763","map_link":"https://www.openstreetmap.org/?mlat=41.1519&mlon=-8.6763#map=16/41.1519/-8.6763"}'),
    ('footer', '{"text":"Casa Foz Hotel & Spa. Hotel de demonstração criado para um projeto escolar. Dados, preços e fotografias são fictícios ou ilustrativos."}'),
    ('policy_privacy', '{"title":"Política de privacidade","updated":"2026-12-19","sections":[{"title":"Responsável pelo tratamento","text":"O responsável pelo tratamento dos dados é a Casa Foz Hotel & Spa. Este site é um projeto de demonstração e não representa um estabelecimento real."},{"title":"Dados que recolhemos","text":"Recolhemos o nome, o email, o telefone e o NIF indicados nas reservas, os dados de conta e as mensagens enviadas através dos formulários. Não guardamos números de cartão: os pagamentos com cartão são tratados pelo prestador de pagamentos."},{"title":"Finalidades e fundamento","text":"Tratamos os dados para gerir reservas e pagamentos (execução de contrato), cumprir obrigações legais e fiscais e, com o seu consentimento, enviar comunicações de marketing. Pode retirar o consentimento em qualquer momento."},{"title":"Conservação","text":"Os dados de reservas são conservados durante o prazo exigido por lei. Os dados de conta são conservados enquanto a conta existir."},{"title":"Os seus direitos","text":"Tem direito de acesso, retificação, apagamento, limitação, portabilidade e oposição. Na área de cliente pode exportar os seus dados e eliminar a conta. Pode ainda apresentar reclamação à Comissão Nacional de Proteção de Dados (cnpd.pt)."}]}'),
    ('policy_cookies', '{"title":"Política de cookies","updated":"2026-12-19","sections":[{"title":"O que utilizamos","text":"Este site utiliza apenas armazenamento estritamente necessário: a sessão de autenticação, as preferências da pesquisa e o consentimento de cookies. Não utilizamos cookies de publicidade nem de análise de terceiros."},{"title":"Como gerir","text":"Pode apagar os dados do site nas definições do navegador. Ao fazê-lo, terá de iniciar sessão novamente."}]}'),
    ('policy_terms', '{"title":"Termos e condições","updated":"2026-12-19","sections":[{"title":"Objeto","text":"Estes termos regulam a utilização do site e as reservas feitas através dele. Este é um projeto de demonstração: as reservas não correspondem a estadias reais."},{"title":"Reservas","text":"A reserva fica concluída quando recebe a confirmação por email. O hotel pode recusar reservas em caso de erro evidente de preço ou de indisponibilidade."},{"title":"Preços","text":"Os preços são indicados em euros, por quarto e por noite, com IVA incluído. A taxa turística é cobrada à parte, por adulto e por noite."},{"title":"Responsabilidade","text":"O hotel não se responsabiliza por indisponibilidades causadas por circunstâncias fora do seu controlo."}]}'),
    ('policy_booking', '{"title":"Política de reservas e cancelamento","updated":"2026-12-19","sections":[{"title":"Tarifas","text":"Standard: pagamento de 30% na reserva, cancelamento gratuito até 48 horas antes. Flexível: pagamento no hotel, cancelamento gratuito até 7 dias antes. Com pequeno-almoço: igual à Standard, com pequeno-almoço incluído. Não reembolsável: pagamento total na reserva, sem cancelamento."},{"title":"Prazos de pagamento","text":"Os pagamentos por cartão têm de ser concluídos em 30 minutos. As transferências bancárias têm de ser recebidas em 48 horas. Findos estes prazos, a reserva é cancelada e o quarto fica novamente disponível."},{"title":"Cancelamento e não comparência","text":"Cancelamentos fora do prazo gratuito ou a não comparência implicam a cobrança da primeira noite. Pode pedir o cancelamento na área de cliente."}]}');
end $seed$;
