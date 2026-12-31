-- ============================================================================
-- NUVORA Stetic — Schema Multi-Tenant Supabase (PostgreSQL + RLS + Storage)
-- Execute este script completo no SQL Editor do seu projeto Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Função auxiliar: identifica o usuário Master exclusivo
-- ----------------------------------------------------------------------------
create or replace function public.is_master_user()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'jonatan.jc1919@gmail.com';
$$;

-- Trigger auxiliar para atualizar updated_at automaticamente
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. service_categories (Tipos de Serviço Dinâmicos controlados pelo Master)
-- ----------------------------------------------------------------------------
create table if not exists public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_service_categories_active
  on public.service_categories (is_active, sort_order, name);

-- Seed inicial de categorias (podem ser editadas/desativadas/excluídas pelo Master)
insert into public.service_categories (name, slug, is_active, sort_order)
values
  ('Sobrancelha', 'sobrancelha', true, 1),
  ('Unha', 'unha', true, 2),
  ('Cílios', 'cilios', true, 3),
  ('Maquiagem', 'maquiagem', true, 4),
  ('Cabelo (tinturas, loiros, etc.)', 'cabelo-tinturas-loiros-etc', true, 5)
on conflict (slug) do nothing;

alter table public.service_categories enable row level security;

drop policy if exists "Public can view active service categories" on public.service_categories;
create policy "Public can view active service categories"
  on public.service_categories
  for select
  using (is_active = true or public.is_master_user());

drop policy if exists "Master can insert service categories" on public.service_categories;
create policy "Master can insert service categories"
  on public.service_categories
  for insert
  with check (public.is_master_user());

drop policy if exists "Master can update service categories" on public.service_categories;
create policy "Master can update service categories"
  on public.service_categories
  for update
  using (public.is_master_user())
  with check (public.is_master_user());

drop policy if exists "Master can delete service categories" on public.service_categories;
create policy "Master can delete service categories"
  on public.service_categories
  for delete
  using (public.is_master_user());

-- ----------------------------------------------------------------------------
-- 2. stetic_profiles (Perfis / Estúdios das Empreendedoras)
-- ----------------------------------------------------------------------------
create table if not exists public.stetic_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  owner_name text,
  studio_name text not null,
  slug text not null unique,
  service_categories text[] not null default '{}',
  logo_url text,
  primary_color text not null default '#be185d',
  accent_color text not null default '#d97706',
  design_style text not null default 'classico'
    check (design_style in ('classico', 'minimalista', 'sofisticado')),
  bio text,
  whatsapp text,
  address text,
  instagram text,
  opening_hours text default 'Seg a Sáb • 09:00 às 19:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stetic_profiles_slug on public.stetic_profiles (slug);
create index if not exists idx_stetic_profiles_email on public.stetic_profiles (lower(email));

drop trigger if exists trg_stetic_profiles_updated_at on public.stetic_profiles;
create trigger trg_stetic_profiles_updated_at
  before update on public.stetic_profiles
  for each row execute function public.handle_updated_at();

alter table public.stetic_profiles enable row level security;

drop policy if exists "Public can view stetic profiles for showcase" on public.stetic_profiles;
create policy "Public can view stetic profiles for showcase"
  on public.stetic_profiles
  for select
  using (true);

drop policy if exists "Users can insert own stetic profile" on public.stetic_profiles;
create policy "Users can insert own stetic profile"
  on public.stetic_profiles
  for insert
  with check (auth.uid() = id or public.is_master_user());

drop policy if exists "Users can update own stetic profile" on public.stetic_profiles;
create policy "Users can update own stetic profile"
  on public.stetic_profiles
  for update
  using (auth.uid() = id or public.is_master_user())
  with check (auth.uid() = id or public.is_master_user());

drop policy if exists "Master can delete stetic profiles" on public.stetic_profiles;
create policy "Master can delete stetic profiles"
  on public.stetic_profiles
  for delete
  using (public.is_master_user());

-- ----------------------------------------------------------------------------
-- 3. stetic_services (Catálogo de Serviços de cada Empreendedora)
-- ----------------------------------------------------------------------------
create table if not exists public.stetic_services (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.stetic_profiles (id) on delete cascade,
  category_slug text not null,
  name text not null,
  description text,
  price_brl numeric(10, 2) not null default 0 check (price_brl >= 0),
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stetic_services_profile
  on public.stetic_services (profile_id, is_active, category_slug);

drop trigger if exists trg_stetic_services_updated_at on public.stetic_services;
create trigger trg_stetic_services_updated_at
  before update on public.stetic_services
  for each row execute function public.handle_updated_at();

alter table public.stetic_services enable row level security;

drop policy if exists "Public can view active services" on public.stetic_services;
create policy "Public can view active services"
  on public.stetic_services
  for select
  using (is_active = true or auth.uid() = profile_id or public.is_master_user());

drop policy if exists "Owner can insert services" on public.stetic_services;
create policy "Owner can insert services"
  on public.stetic_services
  for insert
  with check (auth.uid() = profile_id or public.is_master_user());

drop policy if exists "Owner can update services" on public.stetic_services;
create policy "Owner can update services"
  on public.stetic_services
  for update
  using (auth.uid() = profile_id or public.is_master_user())
  with check (auth.uid() = profile_id or public.is_master_user());

drop policy if exists "Owner can delete services" on public.stetic_services;
create policy "Owner can delete services"
  on public.stetic_services
  for delete
  using (auth.uid() = profile_id or public.is_master_user());

-- ----------------------------------------------------------------------------
-- 4. stetic_appointments (Agendamentos recebidos via Vitrine Pública)
-- ----------------------------------------------------------------------------
create table if not exists public.stetic_appointments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.stetic_profiles (id) on delete cascade,
  service_id uuid references public.stetic_services (id) on delete set null,
  service_name text not null,
  service_price_brl numeric(10, 2),
  category_slug text,
  client_name text not null,
  client_phone text not null,
  appointment_date date not null,
  appointment_time text not null,
  notes text,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists idx_stetic_appointments_profile_date
  on public.stetic_appointments (profile_id, appointment_date desc, appointment_time asc);

-- Impede dois agendamentos ativos no mesmo horário para o mesmo estúdio
create unique index if not exists idx_unique_active_appointment_slot
  on public.stetic_appointments (profile_id, appointment_date, appointment_time)
  where status <> 'cancelled';

alter table public.stetic_appointments enable row level security;

drop policy if exists "Public can create appointments via showcase" on public.stetic_appointments;
create policy "Public can create appointments via showcase"
  on public.stetic_appointments
  for insert
  with check (true);

drop policy if exists "Owner can view own appointments" on public.stetic_appointments;
create policy "Owner can view own appointments"
  on public.stetic_appointments
  for select
  using (auth.uid() = profile_id or public.is_master_user());

drop policy if exists "Owner can update own appointments" on public.stetic_appointments;
create policy "Owner can update own appointments"
  on public.stetic_appointments
  for update
  using (auth.uid() = profile_id or public.is_master_user())
  with check (auth.uid() = profile_id or public.is_master_user());

drop policy if exists "Owner can delete own appointments" on public.stetic_appointments;
create policy "Owner can delete own appointments"
  on public.stetic_appointments
  for delete
  using (auth.uid() = profile_id or public.is_master_user());

-- ----------------------------------------------------------------------------
-- 5. subscriptions (Assinaturas, Trial 3 dias e Preço Pix Configurável)
-- ----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  user_email text not null,
  status text not null default 'trial'
    check (status in ('trial', 'active', 'expired', 'revoked')),
  trial_ends_at timestamptz default (now() + interval '3 days'),
  current_period_end timestamptz,
  custom_price_brl numeric(10, 2) not null default 51.00 check (custom_price_brl >= 1),
  last_payment_id text,
  last_payment_status text,
  last_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_user_id on public.subscriptions (user_id);
create index if not exists idx_subscriptions_email on public.subscriptions (lower(user_email));

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.handle_updated_at();

alter table public.subscriptions enable row level security;

drop policy if exists "User can view own subscription" on public.subscriptions;
create policy "User can view own subscription"
  on public.subscriptions
  for select
  using (auth.uid() = user_id or public.is_master_user());

drop policy if exists "User can insert own initial trial subscription" on public.subscriptions;
create policy "User can insert own initial trial subscription"
  on public.subscriptions
  for insert
  with check (
    (
      auth.uid() = user_id
      and status = 'trial'
      and custom_price_brl = 51.00
    )
    or public.is_master_user()
  );

drop policy if exists "Master can update subscriptions" on public.subscriptions;
create policy "Master can update subscriptions"
  on public.subscriptions
  for update
  using (public.is_master_user())
  with check (public.is_master_user());

drop policy if exists "Master can delete subscriptions" on public.subscriptions;
create policy "Master can delete subscriptions"
  on public.subscriptions
  for delete
  using (public.is_master_user());

-- ----------------------------------------------------------------------------
-- 6. Storage Bucket para Logos dos Estúdios (studio-logos)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('studio-logos', 'studio-logos', true)
on conflict (id) do nothing;

drop policy if exists "Public can view studio logos" on storage.objects;
create policy "Public can view studio logos"
  on storage.objects
  for select
  using (bucket_id = 'studio-logos');

drop policy if exists "Authenticated users can upload own logo" on storage.objects;
create policy "Authenticated users can upload own logo"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'studio-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can update own logo" on storage.objects;
create policy "Authenticated users can update own logo"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'studio-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can delete own logo" on storage.objects;
create policy "Authenticated users can delete own logo"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'studio-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 7. Permissões explícitas (GRANT) para anon, authenticated e service_role
-- (O controle fino de acesso continua protegido pelas políticas RLS acima)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on public.service_categories to anon;
grant select, insert, update, delete on public.service_categories to authenticated, service_role;

grant select on public.stetic_profiles to anon;
grant select, insert, update, delete on public.stetic_profiles to authenticated, service_role;

grant select on public.stetic_services to anon;
grant select, insert, update, delete on public.stetic_services to authenticated, service_role;

grant insert on public.stetic_appointments to anon;
grant select, insert, update, delete on public.stetic_appointments to authenticated, service_role;

grant select, insert, update, delete on public.subscriptions to authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;
grant execute on function public.is_master_user() to anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 8. push_subscriptions (Notificações Web Push na barra do celular)
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user
  on public.push_subscriptions (user_id);

drop trigger if exists trg_push_subscriptions_updated_at on public.push_subscriptions;
create trigger trg_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.handle_updated_at();

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
  on public.push_subscriptions
  for all
  using (auth.uid() = user_id or public.is_master_user())
  with check (auth.uid() = user_id or public.is_master_user());

grant select, insert, update, delete on public.push_subscriptions to authenticated, service_role;


