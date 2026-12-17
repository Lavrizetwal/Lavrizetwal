-- ZETWAL — Cartes de fidélité Polaris / Vega / Sirius (17 déc. 2026)
-- Remise Shop calculée CÔTÉ SERVEUR. Identifiants internes : polaris / vega / sirius (le nom affiché est un réglage).
-- Vente fermée par défaut (card_open = 0) : l'administrateur peut acheter pour tester, le public attend l'ouverture.

-- ───────── Réglages (modifiables par l'admin dans site_settings) ─────────
insert into public.site_settings(key, value) values
  ('card_open','0'), ('card_cap_pct','5'), ('card_months','12'),
  ('card_polaris_price','350'),  ('card_vega_price','2500'),  ('card_sirius_price','11000'),
  ('card_polaris_pct','0.5'),    ('card_vega_pct','1.5'),     ('card_sirius_pct','3'),
  ('card_polaris_name','Polaris'), ('card_vega_name','Vega'), ('card_sirius_name','Sirius'),
  ('card_print_price','750'), ('card_print_replace_price','300')
on conflict (key) do nothing;

-- ───────── Table des cartes ─────────
create table if not exists public.z_cards (
  id uuid primary key default gen_random_uuid(),
  uid text not null,
  email text,
  tier text not null check (tier in ('polaris','vega','sirius')),
  design text not null default 'nuit' check (design in ('nuit','etoile','couronne','citadelle','sanssouci','marron','gonaives','marbre','artdeco','cristal','baie','bassin','montagnes','ciel','nebuleuse')),
  color text not null default 'bleu' check (color in ('bleu','grenat','emeraude','violet','onyx','nacre')),
  number text not null unique,
  holder text not null,
  pct numeric not null,
  price numeric not null,
  txn uuid not null unique,
  status text not null default 'active' check (status in ('active','expired','suspended')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  terms jsonb,
  print_status text not null default 'none' check (print_status in ('none','requested','ready','delivered')),
  print_txn uuid unique,
  print_price numeric,
  print_name text, print_phone text, print_where text,
  print_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists z_cards_one_active on public.z_cards(uid) where status = 'active';
create index if not exists z_cards_uid on public.z_cards(uid);
alter table public.z_cards enable row level security;
revoke all on public.z_cards from anon, authenticated;

-- Colonnes de la commande Shop (protégées en UPDATE par z_guard_orders : liste blanche)
alter table public.move_orders add column if not exists card_id uuid;
alter table public.move_orders add column if not exists card_discount numeric not null default 0;
alter table public.move_orders add column if not exists card_pct numeric;

-- ───────── Calcul de la remise (interne) ─────────
create or replace function public.z_card_calc(p_uid text, p_base numeric)
returns table(o_card uuid, o_pct numeric, o_disc numeric)
language plpgsql stable security definer set search_path = public as $$
declare c public.z_cards; cap numeric; p numeric;
begin
  o_card := null; o_pct := 0; o_disc := 0;
  if p_uid is null or coalesce(p_base, 0) <= 0 then return next; return; end if;
  select * into c from public.z_cards
   where uid = p_uid and status = 'active' and expires_at > now() order by created_at desc limit 1;
  if not found then return next; return; end if;
  begin cap := nullif(public.z_cfg('card_cap_pct','5'),'')::numeric; exception when others then cap := 5; end;
  if cap is null or cap < 0 then cap := 5; end if;
  p := least(c.pct, cap);
  o_card := c.id; o_pct := p; o_disc := round(p_base * p / 100, 2);
  return next;
end $$;
revoke all on function public.z_card_calc(text, numeric) from public, anon, authenticated;

-- ───────── Infos publiques (prix, noms, ouverture) ─────────
create or replace function public.card_info()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t text; arr jsonb := '[]'::jsonb;
begin
  foreach t in array array['polaris','vega','sirius'] loop
    arr := arr || jsonb_build_array(jsonb_build_object(
      'id', t,
      'name', public.z_cfg('card_' || t || '_name', initcap(t)),
      'price', public.z_cfg('card_' || t || '_price', '0')::numeric,
      'pct', public.z_cfg('card_' || t || '_pct', '0')::numeric));
  end loop;
  return jsonb_build_object('open', public.z_cfg('card_open','0') = '1', 'cap', public.z_cfg('card_cap_pct','5')::numeric,
    'months', public.z_cfg('card_months','12')::int, 'print_price', public.z_cfg('card_print_price','750')::numeric,
    'print_replace_price', public.z_cfg('card_print_replace_price','300')::numeric,
    'rate', coalesce(nullif(public.z_cfg('move_points_rate','1'),'')::numeric, 1), 'tiers', arr);
end $$;
grant execute on function public.card_info() to anon, authenticated;

-- ───────── Ma carte ─────────
create or replace function public.card_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text := public.z_uid(); c public.z_cards; sav numeric := 0; n int := 0; nm text;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  select * into c from public.z_cards where uid = me and status in ('active','suspended') and expires_at > now() order by created_at desc limit 1;
  select coalesce(sum(card_discount), 0), count(*) into sav, n
    from public.move_orders where client_uid = me and status <> 'cancelled' and card_discount > 0;
  if c.id is null then
    return jsonb_build_object('ok', true, 'card', null, 'savings', sav, 'orders', n);
  end if;
  nm := public.z_cfg('card_' || c.tier || '_name', initcap(c.tier));
  return jsonb_build_object('ok', true, 'savings', sav, 'orders', n, 'card', jsonb_build_object(
    'id', c.id, 'tier', c.tier, 'name', nm, 'design', c.design, 'color', c.color, 'number', c.number, 'holder', c.holder,
    'pct', c.pct, 'applied_pct', least(c.pct, coalesce(nullif(public.z_cfg('card_cap_pct','5'),'')::numeric, 5)),
    'status', c.status, 'starts_at', c.starts_at, 'expires_at', c.expires_at,
    'print_status', c.print_status, 'print_price', c.print_price));
end $$;
grant execute on function public.card_mine() to authenticated;

-- ───────── Achat (le débit de points est fait avant par zpoints « charge », raison « carte ») ─────────
create or replace function public.card_buy(p_tier text, p_design text, p_color text, p_holder text, p_txn uuid, p_terms jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text := public.z_uid(); price numeric; pct numeric; rate numeric; pts numeric; months int; h text; c public.z_cards; num text; i int := 0;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if p_tier is null or p_tier not in ('polaris','vega','sirius') then return jsonb_build_object('ok', false, 'error', 'tier'); end if;
  if p_design is null or p_design not in ('nuit','etoile','couronne','citadelle','sanssouci','marron','gonaives','marbre','artdeco','cristal','baie','bassin','montagnes','ciel','nebuleuse') then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  if p_color is null or p_color not in ('bleu','grenat','emeraude','violet','onyx','nacre') then return jsonb_build_object('ok', false, 'error', 'color'); end if;
  if public.z_cfg('card_open','0') <> '1' and not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if coalesce(p_terms ->> 'ack', '') <> 'true' then return jsonb_build_object('ok', false, 'error', 'terms'); end if;
  h := upper(regexp_replace(btrim(coalesce(p_holder, '')), '\s+', ' ', 'g'));
  if length(h) < 2 or length(h) > 26 or h !~ '^[A-ZÀ-ÖØ-Ý'' .-]+$' then return jsonb_build_object('ok', false, 'error', 'holder'); end if;
  update public.z_cards set status = 'expired', updated_at = now() where uid = me and status = 'active' and expires_at <= now();
  if exists (select 1 from public.z_cards where uid = me and status in ('active','suspended') and expires_at > now()) then
    return jsonb_build_object('ok', false, 'error', 'already');
  end if;
  price := public.z_cfg('card_' || p_tier || '_price', '0')::numeric;
  pct   := public.z_cfg('card_' || p_tier || '_pct', '0')::numeric;
  months := coalesce(nullif(public.z_cfg('card_months','12'),'')::int, 12);
  rate := coalesce(nullif(public.z_cfg('move_points_rate','1'),'')::numeric, 1); if rate <= 0 then rate := 1; end if;
  pts := round(price / rate, 2);
  if price <= 0 then return jsonb_build_object('ok', false, 'error', 'price'); end if;
  if not exists (select 1 from public.points_ops o where o.id = p_txn and o.uid = me and o.op = 'charge' and o.status = 'done'
                   and o.ref = 'carte' and o.amount = pts and o.created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'no_debit');
  end if;
  loop
    i := i + 1;
    num := lpad(floor(random() * 1e16)::bigint::text, 16, '0');
    begin
      insert into public.z_cards(uid, email, tier, design, color, number, holder, pct, price, txn, expires_at, terms)
      values (me, public.z_email(), p_tier, p_design, p_color, num, h, pct, price, p_txn, now() + make_interval(months => months),
              jsonb_build_object('ack', true, 'v', 1, 'at', now(), 'via', coalesce(p_terms ->> 'via', 'web')))
      returning * into c;
      exit;
    exception when unique_violation then
      if exists (select 1 from public.z_cards where txn = p_txn) then return jsonb_build_object('ok', false, 'error', 'duplicate'); end if;
      if exists (select 1 from public.z_cards where uid = me and status = 'active') then return jsonb_build_object('ok', false, 'error', 'already'); end if;
      if i >= 6 then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
    end;
  end loop;
  return jsonb_build_object('ok', true, 'id', c.id, 'number', c.number, 'expires_at', c.expires_at);
end $$;
grant execute on function public.card_buy(text, text, text, text, uuid, jsonb) to authenticated;

-- ───────── Changer le dessin / la couleur (gratuit tant que l'impression n'est pas demandée) ─────────
create or replace function public.card_design(p_design text, p_color text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text := public.z_uid(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if p_design is null or p_design not in ('nuit','etoile','couronne','citadelle','sanssouci','marron','gonaives','marbre','artdeco','cristal','baie','bassin','montagnes','ciel','nebuleuse') then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  if p_color is null or p_color not in ('bleu','grenat','emeraude','violet','onyx','nacre') then return jsonb_build_object('ok', false, 'error', 'color'); end if;
  update public.z_cards set design = p_design, color = p_color, updated_at = now()
   where uid = me and status = 'active' and expires_at > now() and print_status = 'none';
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.card_design(text, text) to authenticated;

-- ───────── Demande d'impression (débit « carte-impression » fait avant) ─────────
create or replace function public.card_print_request(p_txn uuid, p_name text, p_phone text, p_where text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me text := public.z_uid(); c public.z_cards; price numeric; rate numeric; pts numeric;
        nm text := left(btrim(coalesce(p_name, '')), 60); ph text := left(btrim(coalesce(p_phone, '')), 30); wh text := left(btrim(coalesce(p_where, '')), 160);
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if length(nm) < 2 or length(ph) < 6 or length(wh) < 2 then return jsonb_build_object('ok', false, 'error', 'contact'); end if;
  select * into c from public.z_cards where uid = me and status = 'active' and expires_at > now() order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'nocard'); end if;
  if c.print_status in ('requested','ready') then return jsonb_build_object('ok', false, 'error', 'pending'); end if;
  price := case when c.print_status = 'delivered' then public.z_cfg('card_print_replace_price','300')::numeric else public.z_cfg('card_print_price','750')::numeric end;
  rate := coalesce(nullif(public.z_cfg('move_points_rate','1'),'')::numeric, 1); if rate <= 0 then rate := 1; end if;
  pts := round(price / rate, 2);
  if not exists (select 1 from public.points_ops o where o.id = p_txn and o.uid = me and o.op = 'charge' and o.status = 'done'
                   and o.ref = 'carte-impression' and o.amount = pts and o.created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'no_debit');
  end if;
  begin
    update public.z_cards set print_status = 'requested', print_txn = p_txn, print_price = price, print_name = nm, print_phone = ph,
           print_where = wh, print_requested_at = now(), updated_at = now() where id = c.id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate');
  end;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.card_print_request(uuid, text, text, text) to authenticated;

-- ───────── Devis de remise pour un panier (même calcul que le contrôle à l'insertion) ─────────
create or replace function public.card_quote(p_items jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me text := public.z_uid(); it jsonb; pid uuid; q int; pr numeric; base numeric := 0; r record;
begin
  if me is null or jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then return jsonb_build_object('ok', true, 'discount', 0); end if;
  for it in select * from jsonb_array_elements(p_items) loop
    begin pid := (it ->> 'id')::uuid; q := coalesce((it ->> 'q')::int, 0); exception when others then continue; end;
    if q < 1 or q > 999 then continue; end if;
    select p.price into pr from public.products p where p.id = pid;
    if found then base := base + pr * q; end if;
  end loop;
  select * into r from public.z_card_calc(me, base);
  if r.o_card is null then return jsonb_build_object('ok', true, 'discount', 0); end if;
  return jsonb_build_object('ok', true, 'card_id', r.o_card, 'pct', r.o_pct, 'base', base, 'discount', r.o_disc);
end $$;
grant execute on function public.card_quote(jsonb) to authenticated;

-- ───────── Administration ─────────
create or replace function public.card_admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sold jsonb; disc numeric; dn int; pend int; rows jsonb;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'admin'); end if;
  select coalesce(jsonb_object_agg(tier, jsonb_build_object('n', n, 'g', g)), '{}'::jsonb) into sold
    from (select tier, count(*) n, sum(price) g from public.z_cards group by tier) s;
  select coalesce(sum(card_discount), 0), count(*) into disc, dn from public.move_orders where status <> 'cancelled' and card_discount > 0;
  select count(*) into pend from public.z_cards where print_status in ('requested','ready');
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into rows from (
    select id, email, holder, tier, design, color, number, pct, price, status, expires_at, print_status, print_price, print_name, print_phone, print_where, print_requested_at, created_at
      from public.z_cards order by created_at desc limit 200) x;
  return jsonb_build_object('ok', true, 'sold', sold, 'discount_total', disc, 'discount_orders', dn, 'print_pending', pend, 'rows', rows);
end $$;
grant execute on function public.card_admin_stats() to authenticated;

create or replace function public.card_admin_set(p_id uuid, p_print text, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'admin'); end if;
  if p_print is not null then
    if p_print not in ('none','requested','ready','delivered') then return jsonb_build_object('ok', false, 'error', 'print'); end if;
    update public.z_cards set print_status = p_print, updated_at = now() where id = p_id;
  end if;
  if p_status is not null then
    if p_status not in ('active','suspended','expired') then return jsonb_build_object('ok', false, 'error', 'status'); end if;
    update public.z_cards set status = p_status, updated_at = now() where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.card_admin_set(uuid, text, text) to authenticated;

-- ───────── Contrôle des commandes Shop (z_check_shop_order) ─────────
-- Version appliquée : migration cartes_remise_controle_shop_2026_12_17.
-- Ajouts : `own` = total des articles de la table products (Zetwal), jamais ceux des partenaires ;
-- si card_discount <> 0, la remise doit être égale à z_card_calc(z_uid(), own) et card_id celui de la carte active ;
-- total = sub - remise + livraison ; points_used = total / taux. Un panier sans remise reste accepté.
-- Annulation : le remboursement utilise points_used (déjà remisé) ; les économies affichées excluent les commandes annulées.
-- Tests faits en transaction annulée : achat refusé sans débit / sans acceptation ; 2e carte refusée ; remise truquée refusée ;
-- remise juste acceptée (Sirius 3 % sur 1 061,78 G = 31,85 G) ; économies à 0 après annulation.

-- ───────── 17 déc. (2) : notifications, reçu, QR ─────────
-- Migration cartes_notifications_recu_2026_12_17 : z_cards.last_weekly ; z_card_money ; z_card_weekly() (cron 'card_weekly', lundi 14:00 UTC,
-- une notification user_note par carte active : économies des 7 jours + total) ; card_mine.savings_week ;
-- card_admin_set : p_print='ready' prévient le client (z_pts_notify) ; z_tx_order renvoie card_discount et card_pct (reçu).
-- Tests en transaction annulée : semaine sans achat, avec achat (15,93 G), pas de renvoi avant 6 jours, reçu = 15,93.
