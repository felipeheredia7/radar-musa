-- Radar Musa · cadastro da revendedora (Supabase / Postgres)
-- Cada revendedora entra com o próprio login e só enxerga os próprios dados (RLS).
-- A página pública da oferta lê só a campanha ativa pelo token, por uma função com permissão restrita.

create extension if not exists pgcrypto;

-- Perfil: nome e WhatsApp que vão na abordagem, na arte e na página da oferta.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  seller_name text not null default '' check (char_length(seller_name) <= 40),
  seller_phone text not null default '' check (seller_phone ~ '^[0-9]{0,11}$'),
  city_code text check (city_code ~ '^[0-9]{7}$'),
  created_at timestamptz not null default now()
);

-- Clientes da revendedora. Telefone fica aqui, nunca nos eventos.
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  phone text check (phone ~ '^[0-9]{10,13}$'),
  city_code text check (city_code ~ '^[0-9]{7}$'),
  district text,
  created_at timestamptz not null default now()
);
create index on public.customers (owner);

-- Estoque local por produto (valida "pronta entrega").
create table public.stock (
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  product_id text not null,
  units integer not null default 0 check (units >= 0),
  primary key (owner, product_id)
);

-- Locais abordados: cópia do local real (Overture) e a situação da parceria.
create table public.partners (
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  business_id text not null,
  business jsonb not null,
  status text not null default 'novo'
    check (status in ('novo', 'reservado', 'abordado', 'retorno', 'aceitou', 'ativo', 'pausado', 'recusou')),
  history jsonb not null default '[]',
  reserved_until timestamptz,
  follow_up date,
  follow_up_note text,
  updated_at timestamptz not null default now(),
  primary key (owner, business_id)
);

-- Campanhas: uma por local e produto, com os tokens públicos do Status e do balcão.
create table public.campaigns (
  id text primary key,
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  partner_id text not null,
  product_id text not null,
  offer_version integer not null default 1,
  sale_mode text not null check (sale_mode in ('estoque', 'afiliada')),
  ref text not null,
  token_status text not null unique,
  token_balcao text not null unique,
  status text not null default 'ativa' check (status in ('ativa', 'pausada')),
  kit_delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.campaigns (owner);

-- Pedidos e mensagens de clientes que esperam resposta.
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  customer_id uuid references public.customers (id) on delete set null,
  product_id text not null,
  district text,
  note text not null default '' check (char_length(note) <= 120),
  ref text,
  status text not null default 'aguardando' check (status in ('aguardando', 'atendida')),
  received_at timestamptz not null default now()
);
create index on public.requests (owner, status);

-- Funil: visita, clique, conversa, pedido. Idempotente pela chave.
create table public.events (
  owner uuid not null references auth.users (id) on delete cascade default auth.uid(),
  key text not null,
  stage text not null check (stage in ('view', 'click', 'conversation', 'order_paid', 'order_refunded')),
  at timestamptz not null default now(),
  product_id text not null,
  campaign_id text references public.campaigns (id) on delete set null,
  partner_id text,
  channel text check (channel in ('status', 'balcao')),
  customer_id uuid references public.customers (id) on delete set null,
  district text,
  order_origin text,
  external_order_id text,
  refund_full boolean not null default false,
  is_preview boolean not null default false,
  primary key (owner, key)
);
create unique index events_order_once on public.events (owner, order_origin, external_order_id)
  where stage = 'order_paid' and external_order_id is not null;

-- RLS: cada linha pertence à revendedora logada.
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.stock enable row level security;
alter table public.partners enable row level security;
alter table public.campaigns enable row level security;
alter table public.requests enable row level security;
alter table public.events enable row level security;

create policy own_profile on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy own_rows on public.customers for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_rows on public.stock for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_rows on public.partners for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_rows on public.campaigns for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_rows on public.requests for all using (owner = auth.uid()) with check (owner = auth.uid());
create policy own_rows on public.events for all using (owner = auth.uid()) with check (owner = auth.uid());

-- Perfil criado no primeiro login.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Página pública da oferta: lê só o necessário de uma campanha ativa pelo token.
create function public.offer_by_token(p_token text)
returns table (
  campaign_id text, product_id text, sale_mode text, ref text, status text, channel text,
  partner_name text, seller_name text, seller_phone text, stock_units integer
)
language sql stable security definer set search_path = public as $$
  select c.id, c.product_id, c.sale_mode, c.ref, c.status,
         case when c.token_status = p_token then 'status' else 'balcao' end,
         p.business ->> 'name', pr.seller_name, pr.seller_phone,
         coalesce(s.units, 0)
  from campaigns c
  join partners p on p.owner = c.owner and p.business_id = c.partner_id
  join profiles pr on pr.id = c.owner
  left join stock s on s.owner = c.owner and s.product_id = c.product_id
  where c.token_status = p_token or c.token_balcao = p_token
  limit 1
$$;

-- Visita e clique na página pública, sem login. Idempotente pela chave; prévias ficam marcadas.
create function public.record_offer_event(p_token text, p_stage text, p_key text, p_preview boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare c campaigns%rowtype;
begin
  if p_stage not in ('view', 'click') then raise exception 'etapa inválida'; end if;
  select * into c from campaigns where (token_status = p_token or token_balcao = p_token) and status = 'ativa';
  if not found then return; end if;
  insert into events (owner, key, stage, product_id, campaign_id, partner_id, channel, is_preview)
  values (c.owner, left(p_key, 120), p_stage, c.product_id, c.id, c.partner_id,
          case when c.token_status = p_token then 'status' else 'balcao' end, p_preview)
  on conflict (owner, key) do nothing;
end $$;

revoke all on function public.offer_by_token(text) from public;
revoke all on function public.record_offer_event(text, text, text, boolean) from public;
grant execute on function public.offer_by_token(text) to anon, authenticated;
grant execute on function public.record_offer_event(text, text, text, boolean) to anon, authenticated;
