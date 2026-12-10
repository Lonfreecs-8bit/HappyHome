-- HappyHome v1 : schéma complet à coller dans Supabase > SQL Editor > New query > Run.
-- Le script peut être relancé : il ne casse pas une base déjà créée.


-- ───────────────────────── Tables ─────────────────────────

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Notre foyer',
  invite_code text not null unique,
  aisle_order text[],
  created_by uuid references auth.users on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.members (
  household_id uuid not null references public.households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  display_name text not null default '',
  avatar_color text not null default '#B69CFF',
  theme text not null default 'nuit',
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create unique index if not exists members_one_household_per_user on public.members (user_id);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  name text not null,
  kind text not null default 'autre',
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  barcode text,
  name text not null,
  brand text,
  category text not null default 'Autre',
  default_unit text not null default 'pièce',
  always_in_stock boolean not null default false,
  min_qty numeric not null default 1,
  image_url text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists products_household_barcode on public.products (household_id, barcode);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  location_id uuid references public.locations on delete set null,
  qty numeric,
  unit text not null default 'pièce',
  fill_level smallint check (fill_level between 1 and 3),
  expires_on date,
  opened_on date,
  finished_at timestamptz,
  added_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists items_household on public.items (household_id);
alter table public.items add column if not exists finished_at timestamptz;

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  product_id uuid references public.products on delete set null,
  label text not null,
  qty numeric,
  unit text,
  category text not null default 'Autre',
  status text not null default 'to_buy' check (status in ('suggested', 'to_buy', 'in_cart', 'done', 'dismissed')),
  source text not null default 'manual' check (source in ('auto', 'suggested', 'manual')),
  added_by uuid default auth.uid(),
  checked_by uuid,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists shopping_household on public.shopping_items (household_id);

-- Historique : on ajoute, on ne modifie jamais.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  actor_id uuid not null default auth.uid(),
  type text not null,
  item_id uuid,
  product_id uuid,
  label text,
  delta numeric,
  payload jsonb,
  created_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);
create index if not exists events_household_synced on public.events (household_id, synced_at);

-- Opérations déjà appliquées (pour qu'un -1 rejoué hors-ligne ne compte qu'une fois).
create table if not exists public.applied_ops (
  op_id uuid primary key,
  applied_at timestamptz not null default now()
);

-- ───────────────────────── Horodatage serveur ─────────────────────────

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.touch_synced_at() returns trigger
language plpgsql as $$
begin
  new.synced_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['households', 'members', 'locations', 'products', 'items', 'shopping_items'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before insert or update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

drop trigger if exists touch_events on public.events;
create trigger touch_events before insert on public.events for each row execute function public.touch_synced_at();

-- ───────────────────────── Appartenance au foyer ─────────────────────────

create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where household_id = hid and user_id = auth.uid());
$$;

-- Deux personnes maximum par foyer, même si quelqu'un contourne l'app.
create or replace function public.enforce_household_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.members where household_id = new.household_id) >= 2 then
    raise exception 'Ce foyer est déjà complet (2 personnes).';
  end if;
  return new;
end $$;

drop trigger if exists household_limit on public.members;
create trigger household_limit before insert on public.members for each row execute function public.enforce_household_limit();

create or replace function public.new_invite_code() returns text
language plpgsql as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  return code;
end $$;

create or replace function public.create_household(p_name text, p_display_name text, p_color text)
returns public.households
language plpgsql security definer set search_path = public as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Tu fais déjà partie d''un foyer.';
  end if;
  insert into public.households (name, invite_code, created_by)
    values (coalesce(nullif(trim(p_name), ''), 'Notre foyer'), public.new_invite_code(), auth.uid())
    returning * into h;
  insert into public.members (household_id, user_id, display_name, avatar_color)
    values (h.id, auth.uid(), coalesce(p_display_name, ''), coalesce(p_color, '#B69CFF'));
  insert into public.locations (household_id, name, kind, sort) values
    (h.id, 'Frigo', 'frigo', 0),
    (h.id, 'Congélateur', 'congelateur', 1),
    (h.id, 'Placards', 'placards', 2),
    (h.id, 'Ménage', 'menage', 3);
  return h;
end $$;

create or replace function public.join_household(p_code text, p_display_name text, p_color text)
returns public.households
language plpgsql security definer set search_path = public as $$
declare h public.households;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception 'Tu fais déjà partie d''un foyer.';
  end if;
  select * into h from public.households where invite_code = upper(trim(p_code));
  if not found then raise exception 'Code inconnu. Vérifie les 6 caractères.'; end if;
  insert into public.members (household_id, user_id, display_name, avatar_color)
    values (h.id, auth.uid(), coalesce(p_display_name, ''), coalesce(p_color, '#7FE0BE'));
  return h;
end $$;

create or replace function public.regenerate_invite_code(p_household uuid) returns text
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_member(p_household) then raise exception 'Accès refusé.'; end if;
  code := public.new_invite_code();
  update public.households set invite_code = code where id = p_household;
  return code;
end $$;

-- Ajoute (ou retire) une quantité sans écraser ce que l'autre a fait en même temps.
create or replace function public.adjust_qty(p_item uuid, p_delta numeric, p_op uuid)
returns public.items
language plpgsql security definer set search_path = public as $$
declare it public.items;
begin
  select * into it from public.items where id = p_item;
  if not found then return null; end if;
  if not public.is_member(it.household_id) then raise exception 'Accès refusé.'; end if;
  insert into public.applied_ops (op_id) values (p_op) on conflict do nothing;
  if not found then return it; end if; -- déjà appliquée
  update public.items set qty = greatest(0, coalesce(qty, 0) + p_delta) where id = p_item returning * into it;
  return it;
end $$;

revoke all on function public.create_household(text, text, text) from public, anon;
revoke all on function public.join_household(text, text, text) from public, anon;
revoke all on function public.regenerate_invite_code(uuid) from public, anon;
revoke all on function public.adjust_qty(uuid, numeric, uuid) from public, anon;
grant execute on function public.create_household(text, text, text) to authenticated;
grant execute on function public.join_household(text, text, text) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;
grant execute on function public.adjust_qty(uuid, numeric, uuid) to authenticated;

-- ───────────────────────── Sécurité (RLS) ─────────────────────────

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.locations enable row level security;
alter table public.products enable row level security;
alter table public.items enable row level security;
alter table public.shopping_items enable row level security;
alter table public.events enable row level security;
alter table public.applied_ops enable row level security; -- aucune politique : invisible côté app

drop policy if exists households_read on public.households;
create policy households_read on public.households for select to authenticated using (public.is_member(id));
drop policy if exists households_update on public.households;
create policy households_update on public.households for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (public.is_member(household_id));
drop policy if exists members_update_self on public.members;
create policy members_update_self on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['locations', 'products', 'items', 'shopping_items'] loop
    execute format('drop policy if exists %1$s_all on public.%1$s', t);
    execute format('create policy %1$s_all on public.%1$s for all to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id))', t);
  end loop;
end $$;

drop policy if exists events_read on public.events;
create policy events_read on public.events for select to authenticated using (public.is_member(household_id));
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to authenticated with check (public.is_member(household_id) and actor_id = auth.uid());
-- Pas de politique update/delete sur events : l'historique ne se modifie pas.

-- ───────────────────────── Temps réel ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['households', 'members', 'locations', 'products', 'items', 'shopping_items', 'events'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
