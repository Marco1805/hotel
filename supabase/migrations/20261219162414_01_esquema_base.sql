create extension if not exists btree_gist with schema extensions;
create schema if not exists private;

create type public.app_role as enum ('super_admin', 'admin', 'receptionist', 'finance');
create type public.reservation_status as enum
  ('pending', 'awaiting_payment', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'refunded', 'rejected');

create table private.config (key text primary key, value text not null);

create table public.hotels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tagline text,
  description text,
  address text,
  postal_code text,
  city text,
  country text not null default 'Portugal',
  phone text,
  email text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  logo_url text,
  stars smallint check (stars between 1 and 5),
  social jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create unique index hotels_single_row on public.hotels ((true));

create table public.hotel_settings (
  hotel_id uuid primary key references public.hotels(id) on delete cascade,
  currency text not null default 'EUR',
  timezone text not null default 'Europe/Lisbon',
  default_language text not null default 'pt-PT',
  languages text[] not null default array['pt-PT'],
  check_in_time time not null default '15:00',
  check_out_time time not null default '12:00',
  prices_include_vat boolean not null default true,
  vat_rate numeric(5,2) not null default 6.00 check (vat_rate between 0 and 40),
  tourist_tax_per_adult_night numeric(6,2) not null default 2.00,
  tourist_tax_max_nights smallint not null default 7,
  weekend_modifier_pct numeric(5,2) not null default 10.00,
  allow_partial_payment boolean not null default true,
  deposit_percent smallint not null default 30 check (deposit_percent between 1 and 100),
  payment_deadline_hours smallint not null default 48,
  hold_minutes smallint not null default 30,
  auto_confirm_pay_at_hotel boolean not null default true,
  max_rooms_per_booking smallint not null default 4,
  max_advance_days smallint not null default 540,
  cancellation_policy text,
  payment_methods text[] not null default array['card','transfer','pay_at_hotel'],
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  phone text,
  nif text,
  country text,
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text,
  nif text,
  country text,
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index guests_email_lower on public.guests (lower(email));

create table public.guest_notes (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.guests(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index guest_notes_guest on public.guest_notes (guest_id);

create table public.room_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tier smallint not null default 1,
  summary text,
  description text,
  capacity_adults smallint not null check (capacity_adults >= 1),
  capacity_children smallint not null default 0 check (capacity_children >= 0),
  beds_count smallint not null default 1,
  bed_type text,
  area_m2 numeric(6,1),
  view text,
  bathroom text,
  base_price numeric(10,2) not null check (base_price > 0),
  min_nights smallint not null default 1 check (min_nights >= 1),
  max_nights smallint not null default 30,
  included_services text[] not null default '{}',
  conditions text,
  cancellation_policy text,
  cover_url text,
  active boolean not null default true,
  sort smallint not null default 0,
  created_at timestamptz not null default now(),
  check (max_nights >= min_nights)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.room_categories(id) on delete restrict,
  number text not null unique,
  floor smallint not null default 0,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  notes text,
  created_at timestamptz not null default now()
);
create index rooms_category on public.rooms (category_id);

create table public.room_images (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.room_categories(id) on delete cascade,
  url text not null,
  alt text not null default '',
  credit text,
  sort smallint not null default 0
);
create index room_images_category on public.room_images (category_id, sort);

create table public.amenities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  icon text,
  sort smallint not null default 0
);

create table public.room_amenities (
  category_id uuid not null references public.room_categories(id) on delete cascade,
  amenity_id uuid not null references public.amenities(id) on delete cascade,
  primary key (category_id, amenity_id)
);
create index room_amenities_amenity on public.room_amenities (amenity_id);

create table public.maintenance_blocks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);
create index maintenance_room on public.maintenance_blocks (room_id, starts_on);

create table public.closure_periods (
  id uuid primary key default gen_random_uuid(),
  starts_on date not null,
  ends_on date not null,
  reason text,
  check (ends_on > starts_on)
);

create table public.rate_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  price_modifier_pct numeric(6,2) not null default 0,
  breakfast_included boolean not null default false,
  refundable boolean not null default true,
  free_cancellation_days smallint not null default 2,
  payment_mode text not null default 'deposit' check (payment_mode in ('full', 'deposit', 'at_hotel')),
  active boolean not null default true,
  sort smallint not null default 0
);

create table public.seasonal_rates (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.room_categories(id) on delete cascade,
  name text not null,
  kind text not null default 'season' check (kind in ('season', 'holiday', 'promo')),
  starts_on date not null,
  ends_on date not null,
  price_modifier_pct numeric(6,2) not null default 0,
  min_nights smallint,
  priority smallint not null default 0,
  active boolean not null default true,
  check (ends_on >= starts_on)
);
create index seasonal_rates_dates on public.seasonal_rates (starts_on, ends_on);
create index seasonal_rates_category on public.seasonal_rates (category_id);

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text,
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  valid_from date,
  valid_until date,
  min_nights smallint not null default 1,
  max_uses integer,
  uses integer not null default 0,
  active boolean not null default true
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text,
  description text,
  image_url text,
  badge text,
  discount_type text check (discount_type in ('percent', 'fixed', 'package')),
  discount_value numeric(10,2),
  price_from numeric(10,2),
  promo_code_id uuid references public.promo_codes(id) on delete set null,
  starts_on date,
  ends_on date,
  conditions text,
  min_nights smallint not null default 1,
  active boolean not null default true,
  sort smallint not null default 0
);
create index offers_promo on public.offers (promo_code_id);

create table public.additional_services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(10,2) not null check (price >= 0),
  pricing_type text not null default 'per_stay' check (pricing_type in ('per_stay', 'per_night', 'per_person')),
  image_url text,
  active boolean not null default true,
  sort smallint not null default 0
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(translate(replace(gen_random_uuid()::text, '-', ''), '01ilo', 'XYZWV'), 1, 8)),
  guest_id uuid not null references public.guests(id) on delete restrict,
  user_id uuid references auth.users(id) on delete set null,
  status public.reservation_status not null default 'pending',
  check_in date not null,
  check_out date not null,
  nights smallint generated always as ((check_out - check_in)::smallint) stored,
  adults smallint not null check (adults >= 1),
  children smallint not null default 0 check (children >= 0),
  rooms_count smallint not null default 1 check (rooms_count >= 1),
  rate_plan_id uuid references public.rate_plans(id) on delete set null,
  promo_code_id uuid references public.promo_codes(id) on delete set null,
  currency text not null default 'EUR',
  subtotal numeric(10,2) not null default 0,
  discount_total numeric(10,2) not null default 0,
  services_total numeric(10,2) not null default 0,
  vat_total numeric(10,2) not null default 0,
  tourist_tax_total numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  paid_total numeric(10,2) not null default 0,
  refunded_total numeric(10,2) not null default 0,
  balance_due numeric(10,2) generated always as (total - paid_total + refunded_total) stored,
  payment_method text check (payment_method in ('card', 'transfer', 'cash', 'pay_at_hotel', 'mbway')),
  payment_deadline timestamptz,
  hold_expires_at timestamptz,
  special_requests text check (char_length(special_requests) <= 1500),
  source text not null default 'web' check (source in ('web', 'staff')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out > check_in)
);
create index reservations_user on public.reservations (user_id);
create index reservations_guest on public.reservations (guest_id);
create index reservations_status on public.reservations (status);
create index reservations_check_in on public.reservations (check_in);
create index reservations_check_out on public.reservations (check_out);
create index reservations_created on public.reservations (created_at desc);
create index reservations_rate_plan on public.reservations (rate_plan_id);
create index reservations_promo on public.reservations (promo_code_id);

create table public.reservation_rooms (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete restrict,
  category_id uuid not null references public.room_categories(id) on delete restrict,
  check_in date not null,
  check_out date not null,
  adults smallint not null default 1,
  children smallint not null default 0,
  nightly_average numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  blocks boolean not null default true,
  period daterange generated always as (daterange(check_in, check_out, '[)')) stored,
  check (check_out > check_in),
  constraint sem_reservas_sobrepostas exclude using gist (room_id with =, period with &&) where (blocks)
);
create index reservation_rooms_reservation on public.reservation_rooms (reservation_id);
create index reservation_rooms_category on public.reservation_rooms (category_id);

create table public.reservation_services (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  service_id uuid not null references public.additional_services(id) on delete restrict,
  quantity smallint not null default 1 check (quantity >= 1),
  unit_price numeric(10,2) not null,
  total numeric(10,2) not null
);
create index reservation_services_reservation on public.reservation_services (reservation_id);
create index reservation_services_service on public.reservation_services (service_id);

create table public.reservation_notes (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index reservation_notes_reservation on public.reservation_notes (reservation_id);

create table public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  reason text check (char_length(reason) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  response text,
  created_at timestamptz not null default now()
);
create index cancellation_requests_reservation on public.cancellation_requests (reservation_id);
create unique index cancellation_requests_one_pending on public.cancellation_requests (reservation_id) where status = 'pending';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  method text not null check (method in ('card', 'transfer', 'cash', 'pay_at_hotel', 'mbway')),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'cancelled')),
  provider text not null default 'manual',
  provider_ref text unique,
  paid_at timestamptz,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index payments_reservation on public.payments (reservation_id);
create index payments_created on public.payments (created_at desc);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments(id) on delete set null,
  reservation_id uuid not null references public.reservations(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  reason text,
  status text not null default 'succeeded' check (status in ('pending', 'succeeded', 'failed')),
  provider_ref text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index refunds_reservation on public.refunds (reservation_id);
create index refunds_payment on public.refunds (payment_id);

create table public.hotel_services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text,
  description text,
  details text,
  image_url text,
  icon text,
  active boolean not null default true,
  sort smallint not null default 0
);

create table public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('quartos', 'suites', 'fachada', 'rececao', 'restaurante', 'piscina', 'spa', 'exterior', 'outros')),
  url text not null,
  caption text,
  credit text,
  sort smallint not null default 0,
  active boolean not null default true
);

create table public.website_content (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  sort smallint not null default 0,
  active boolean not null default true
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references public.reservations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  guest_name text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 5 and 1500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  created_at timestamptz not null default now()
);
create index reviews_status on public.reviews (status, created_at desc);
create index reviews_user on public.reviews (user_id);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) between 6 and 30),
  subject text not null check (char_length(subject) between 2 and 160),
  message text not null check (char_length(message) between 5 and 2000),
  consent boolean not null default false check (consent),
  status text not null default 'new' check (status in ('new', 'in_progress', 'closed')),
  created_at timestamptz not null default now()
);

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  consent_at timestamptz not null default now(),
  active boolean not null default true
);
create unique index newsletter_email on public.newsletter_subscribers (lower(email));

create table public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.room_categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);
create index favorites_category on public.favorites (category_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  audience text not null default 'user' check (audience in ('user', 'staff')),
  type text not null,
  title text not null,
  body text,
  reservation_id uuid references public.reservations(id) on delete cascade,
  email_to text,
  emailed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, read_at);
create index notifications_audience on public.notifications (audience, created_at desc);
create index notifications_reservation on public.notifications (reservation_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_table on public.audit_logs (table_name, created_at desc);
create index audit_logs_actor on public.audit_logs (actor_id);
