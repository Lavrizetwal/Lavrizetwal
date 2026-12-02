-- Zetwal — profil/couverture des boutiques partenaires, avis vérifiés, tableau de bord du partenaire
-- Migration appliquée sur le projet Supabase mzwibzvdcwapqrtbhxox (2026-12-02).

/* ───────── 1. Avis (accès par RPC seulement) ───────── */
create table if not exists public.partner_reviews (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  order_id uuid not null references public.move_orders(id) on delete cascade,
  user_uid text not null,
  user_name text,
  rating int not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 600),
  hidden boolean not null default false,
  reply text check (reply is null or char_length(reply) <= 400),
  reply_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, partner_id)
);
create index if not exists partner_reviews_partner_idx on public.partner_reviews(partner_id, created_at desc);
alter table public.partner_reviews enable row level security;   -- aucune politique : tout passe par les RPC

/* la note moyenne reste à jour sur la fiche du partenaire */
create or replace function public.z_review_avg() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.partner_id, old.partner_id);
begin
  update public.partners set rating = (select round(avg(rating)::numeric, 1) from public.partner_reviews where partner_id = pid and not hidden)
   where id = pid;
  return null;
end $$;
drop trigger if exists z_review_avg_trg on public.partner_reviews;
create trigger z_review_avg_trg after insert or update of rating, hidden or delete on public.partner_reviews
  for each row execute function public.z_review_avg();

/* ───────── 2. RPC : avis ───────── */
create or replace function public.review_add(p_order uuid, p_rating int, p_comment text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.move_orders; nm text; c text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if not public.z_authed() then raise exception 'connexion_requise'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'note_invalide'; end if;
  if c is not null and char_length(c) > 600 then raise exception 'commentaire_trop_long'; end if;
  select * into o from public.move_orders where id = p_order;
  if not found or o.partner_id is null or o.client_uid is distinct from public.z_uid() then raise exception 'commande_introuvable'; end if;
  if o.status <> 'done' then raise exception 'commande_pas_terminee'; end if;
  nm := split_part(btrim(coalesce(o.client_name, '')), ' ', 1);
  insert into public.partner_reviews(partner_id, order_id, user_uid, user_name, rating, comment)
    values (o.partner_id, o.id, public.z_uid(), nullif(left(nm, 20), ''), p_rating, c);
  return jsonb_build_object('ok', true);
exception when unique_violation then raise exception 'deja_note';
end $$;

/* commandes terminées que le client connecté n'a pas encore notées */
create or replace function public.review_pending() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('order_id', o.id, 'partner_id', o.partner_id, 'partner_name', o.partner_name, 'done_at', o.done_at) order by o.done_at desc nulls last), '[]'::jsonb)
    from public.move_orders o
   where public.z_authed() and o.client_uid = public.z_uid() and o.status = 'done' and o.partner_id is not null
     and not exists (select 1 from public.partner_reviews r where r.order_id = o.id and r.partner_id = o.partner_id) $$;

create or replace function public.review_list(p_partner uuid, p_limit int default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select r.id, r.rating, r.comment, coalesce(r.user_name, 'Kliyan') as name, r.reply, r.reply_at, r.created_at
      from public.partner_reviews r
     where r.partner_id = p_partner and not r.hidden
     order by r.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100)) x $$;

create or replace function public.review_reply(p_review uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare t text := nullif(btrim(coalesce(p_text, '')), '');
begin
  if not public.z_authed() then raise exception 'connexion_requise'; end if;
  if t is not null and char_length(t) > 400 then raise exception 'reponse_trop_longue'; end if;
  update public.partner_reviews r set reply = t, reply_at = case when t is null then null else now() end
   where r.id = p_review and (r.partner_id in (select public.z_partner_ids()) or public.is_admin());
  if not found then raise exception 'non_autorise'; end if;
end $$;

create or replace function public.review_hide(p_review uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.z_staff(array['partners'])) then raise exception 'non_autorise'; end if;
  update public.partner_reviews set hidden = coalesce(p_hidden, true) where id = p_review;
end $$;

create or replace function public.review_admin_list(p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.z_staff(array['partners'])) then raise exception 'non_autorise'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select r.id, r.partner_id, p.name as partner_name, r.rating, r.comment, r.user_name, r.hidden, r.reply, r.created_at
      from public.partner_reviews r join public.partners p on p.id = r.partner_id
     order by r.created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 300)) x), '[]'::jsonb);
end $$;

/* ───────── 3. Chiffres publics d'une boutique ───────── */
create or replace function public.partner_public(p_partner uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'rating', (select round(avg(rating)::numeric, 1) from public.partner_reviews where partner_id = p_partner and not hidden),
    'reviews', (select count(*) from public.partner_reviews where partner_id = p_partner and not hidden),
    'sales', (select count(*) from public.move_orders where partner_id = p_partner and status = 'done'),
    'items', (select count(*) from public.partner_items where partner_id = p_partner and status = 'approved' and available),
    'since', (select created_at from public.partners where id = p_partner))
  where exists (select 1 from public.partners where id = p_partner and active) $$;

/* ───────── 4. Profil : photo de profil (logo) et couverture ───────── */
create or replace function public.partner_set_profile(p_partner uuid, p_logo text, p_cover text, p_description text default null) returns void
language plpgsql security definer set search_path = public as $$
declare base text := 'https://mzwibzvdcwapqrtbhxox.supabase.co/storage/v1/object/public/partner-items/';
begin
  if not public.z_authed() then raise exception 'connexion_requise'; end if;
  if not (p_partner in (select public.z_partner_ids()) or public.is_admin() or public.z_staff(array['partners'])) then raise exception 'non_autorise'; end if;
  if p_logo is not null and p_logo <> '' and left(p_logo, char_length(base)) <> base then raise exception 'image_invalide'; end if;
  if p_cover is not null and p_cover <> '' and left(p_cover, char_length(base)) <> base then raise exception 'image_invalide'; end if;
  if p_description is not null and char_length(p_description) > 600 then raise exception 'texte_trop_long'; end if;
  update public.partners set
    logo_url = case when p_logo is null then logo_url else nullif(p_logo, '') end,
    cover_url = case when p_cover is null then cover_url else nullif(p_cover, '') end,
    description = case when p_description is null then description else nullif(btrim(p_description), '') end,
    updated_at = now()
   where id = p_partner;
end $$;

/* ───────── 5. Tableau de bord du partenaire ───────── */
create or replace function public.partner_dashboard(p_partner uuid, p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d int := case when p_days is null or p_days <= 0 then 36500 else least(p_days, 3650) end;
  since timestamptz; out jsonb; own text; rate numeric := public.z_partner_rate();
begin
  if not public.z_authed() then raise exception 'connexion_requise'; end if;
  if not (p_partner in (select public.z_partner_ids()) or public.is_admin() or public.z_staff(array['partners'])) then raise exception 'non_autorise'; end if;
  since := now() - make_interval(days => d);
  select owner_uid into own from public.partners where id = p_partner;
  with o as (
    select m.id, m.status, m.paid_with, m.client_uid, m.subtotal, m.items, coalesce(m.done_at, m.created_at) as at,
           case when (m.commission ->> 'on') = 'true'
                then coalesce((select sum((l ->> 'base')::numeric) from jsonb_array_elements(coalesce(m.commission -> 'lines', '[]'::jsonb)) l where (l ->> 'partner_id')::uuid = p_partner), 0)
                else coalesce(m.subtotal, 0) end as base
      from public.move_orders m where m.partner_id = p_partner and m.created_at >= since),
  done as (select * from o where status = 'done'),
  lines as (
    select coalesce(i ->> 'id', i ->> 'name') as k, max(i ->> 'name') as name,
           sum(coalesce((i ->> 'q')::numeric, 1)) as qty,
           sum(coalesce((i ->> 'q')::numeric, 1) * coalesce(pi.price, (i ->> 'price')::numeric, 0)) as revenue
      from done cross join lateral jsonb_array_elements(coalesce(done.items, '[]'::jsonb)) i
      left join public.partner_items pi on pi.id::text = (i ->> 'id') and pi.partner_id = p_partner
     group by 1),
  days as (
    select to_char(date_trunc('day', at), 'YYYY-MM-DD') as day, count(*) as n, sum(base) as base from done
     where at >= now() - interval '14 days' group by 1)
  select jsonb_build_object(
    'days', case when d > 36000 then 0 else d end,
    'orders_done', (select count(*) from done),
    'orders_open', (select count(*) from o where status not in ('done', 'refused', 'cancelled', 'canceled', 'rejected')),
    'orders_lost', (select count(*) from o where status in ('refused', 'cancelled', 'canceled', 'rejected')),
    'clients', (select count(distinct client_uid) from done),
    'repeat_clients', (select count(*) from (select client_uid from done where client_uid is not null group by 1 having count(*) > 1) z),
    'gross', (select coalesce(sum(subtotal), 0) from done),
    'earned', (select coalesce(sum(base), 0) from done),
    'avg_basket', (select coalesce(round(avg(subtotal), 2), 0) from done),
    'paid_points', (select count(*) from done where paid_with = 'pwen'),
    'paid_cash', (select count(*) from done where paid_with is distinct from 'pwen'),
    'top_items', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'revenue', round(revenue, 2)) order by qty desc, revenue desc) from (select * from lines order by qty desc, revenue desc limit 8) t), '[]'::jsonb),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'orders', n, 'earned', base) order by day) from days), '[]'::jsonb),
    'rating', (select round(avg(rating)::numeric, 1) from public.partner_reviews where partner_id = p_partner and not hidden),
    'reviews', (select count(*) from public.partner_reviews where partner_id = p_partner and not hidden),
    'stars', coalesce((select jsonb_object_agg(rating::text, n) from (select rating, count(*) n from public.partner_reviews where partner_id = p_partner and not hidden group by 1) s), '{}'::jsonb),
    'items_live', (select count(*) from public.partner_items where partner_id = p_partner and status = 'approved' and available),
    'items_wait', (select count(*) from public.partner_items where partner_id = p_partner and status = 'pending'),
    'items_refused', (select count(*) from public.partner_items where partner_id = p_partner and status = 'rejected'),
    'tokens', (select coalesce(sum(delta), 0) from public.zj_ledger where uid = own and kind = 'reward_partner' and ref like '%' || p_partner::text),
    'points_paid', (select coalesce(sum(x.points), 0) from public.partner_payouts x where x.partner_id = p_partner and x.status = 'paid'),
    'commission_on', public.z_cfg('commission_on', '0') = '1'
  ) into out;
  return out;
end $$;

/* ───────── 6. Droits ───────── */
revoke all on function public.review_add(uuid, int, text), public.review_pending(), public.review_reply(uuid, text), public.review_hide(uuid, boolean),
  public.review_admin_list(int), public.partner_set_profile(uuid, text, text, text), public.partner_dashboard(uuid, int) from public, anon;
grant execute on function public.review_add(uuid, int, text), public.review_pending(), public.review_reply(uuid, text), public.review_hide(uuid, boolean),
  public.review_admin_list(int), public.partner_set_profile(uuid, text, text, text), public.partner_dashboard(uuid, int) to authenticated;
revoke all on function public.review_list(uuid, int), public.partner_public(uuid) from public;
grant execute on function public.review_list(uuid, int), public.partner_public(uuid) to anon, authenticated;
