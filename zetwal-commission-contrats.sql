-- Zetwal — commission 10 %, jetons de récompense, contrat signé, âge et flou des produits
-- Migration appliquée sur le projet Supabase mzwibzvdcwapqrtbhxox (2026-12-02).
-- Interrupteur d'argent : site_settings.commission_on = '0' (éteint) ; l'administrateur l'allume dans l'admin.

/* ───────── 1. Réglages ───────── */
insert into public.site_settings(key, value) values
  ('commission_on', '0'), ('markup_pct', '10'),
  ('reward_on', '1'), ('reward_buyer_pct', '10'), ('reward_partner_pct', '10')
on conflict (key) do nothing;

create or replace function public.z_cfg(k text, d text default '') returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif((select value from public.site_settings where key = k), ''), d) $$;

/* pourcentage borné 0..50, jamais d'erreur de conversion */
create or replace function public.z_pct(k text, d numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select case when public.z_cfg(k, '') ~ '^[0-9]{1,2}(\.[0-9]{1,2})?$'
              then least(50, public.z_cfg(k, '')::numeric) else d end $$;

/* prix affiché au client = prix du partenaire + majoration (seulement si l'interrupteur est allumé) */
create or replace function public.z_markup(base numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select case when public.z_cfg('commission_on', '0') = '1'
              then round(base * (1 + public.z_pct('markup_pct', 10) / 100), 2) else base end $$;

/* ───────── 2. Produits : âge, nature de la vérification, flou ───────── */
alter table public.partner_items
  add column if not exists age_min int not null default 0,
  add column if not exists review_kind text,
  add column if not exists blurred boolean not null default false;
alter table public.partner_items drop constraint if exists partner_items_age_min_chk;
alter table public.partner_items add constraint partner_items_age_min_chk check (age_min in (0, 18, 21));

create table if not exists public.partner_img_orig (
  item_id uuid not null references public.partner_items(id) on delete cascade,
  shown_url text not null,
  orig_url text not null,
  created_at timestamptz not null default now(),
  primary key (item_id, shown_url)
);
alter table public.partner_img_orig enable row level security;   -- aucune politique : accès par RPC administrateur seulement

create or replace function public.partner_items_guard() returns trigger
language plpgsql set search_path = public as $$
declare
  trusted boolean := (current_user not in ('authenticated','anon')) or public.is_admin() or public.z_staff(array['partners','apply']);
  base text := 'https://mzwibzvdcwapqrtbhxox.supabase.co/storage/v1/object/public/partner-items/';
  g text; changed boolean; imgs_changed boolean;
begin
  if trusted then return new; end if;
  if new.name is null or char_length(btrim(new.name)) < 2 or char_length(new.name) > 120 then raise exception 'nom_invalide'; end if;
  if new.price is null or new.price <= 0 or new.price > 100000000 then raise exception 'prix_invalide'; end if;
  if coalesce(char_length(new.description),0) > 1500 or coalesce(char_length(new.category),0) > 60 then raise exception 'texte_trop_long'; end if;
  if new.image_url is not null and left(new.image_url, char_length(base)) <> base then raise exception 'image_invalide'; end if;
  if new.gallery is not null then
    if jsonb_typeof(new.gallery) <> 'array' or jsonb_array_length(new.gallery) > 8 then raise exception 'galerie_invalide'; end if;
    for g in select jsonb_array_elements_text(new.gallery) loop
      if left(g, char_length(base)) <> base then raise exception 'image_invalide'; end if;
    end loop;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.ai_status := null; new.ai_flags := null; new.ai_summary := null; new.ai_checked_at := null;
    new.reviewed_at := null; new.admin_note := null; new.submitted_by := public.z_uid();
    new.age_min := 0; new.review_kind := null; new.blurred := false;
  else
    new.partner_id := old.partner_id; new.submitted_by := old.submitted_by;
    new.ai_status := old.ai_status; new.ai_flags := old.ai_flags; new.ai_summary := old.ai_summary; new.ai_checked_at := old.ai_checked_at;
    new.admin_note := old.admin_note; new.reviewed_at := old.reviewed_at; new.status := old.status;
    new.age_min := old.age_min; new.review_kind := old.review_kind; new.blurred := old.blurred;
    changed := (new.name, new.description, new.price, new.category, new.image_url, new.gallery) is distinct from (old.name, old.description, old.price, old.category, old.image_url, old.gallery);
    imgs_changed := (new.image_url, new.gallery) is distinct from (old.image_url, old.gallery);
    if changed then
      new.status := 'pending'; new.ai_status := null; new.ai_flags := null; new.ai_summary := null; new.ai_checked_at := null; new.reviewed_at := null;
      new.review_kind := null;
      if imgs_changed then new.blurred := false; end if;
    end if;
  end if;
  return new;
end $$;

create or replace function public.item_set_age(p_id uuid, p_age int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  if p_age not in (0, 18, 21) then raise exception 'age_invalide'; end if;
  update public.partner_items set age_min = p_age where id = p_id;
end $$;

create or replace function public.item_blur_apply(p_item uuid, p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
declare base text := 'https://mzwibzvdcwapqrtbhxox.supabase.co/storage/v1/object/public/partner-items/'; it public.partner_items;
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  if left(coalesce(p_new,''), char_length(base)) <> base or left(coalesce(p_old,''), char_length(base)) <> base then raise exception 'image_invalide'; end if;
  select * into it from public.partner_items where id = p_item for update;
  if not found then raise exception 'introuvable'; end if;
  if it.image_url is distinct from p_old and not (coalesce(it.gallery,'[]'::jsonb) ? p_old) then raise exception 'image_absente'; end if;
  insert into public.partner_img_orig(item_id, shown_url, orig_url) values (p_item, p_new, p_old)
    on conflict (item_id, shown_url) do update set orig_url = excluded.orig_url;
  update public.partner_items set
    image_url = case when image_url = p_old then p_new else image_url end,
    gallery = coalesce((select jsonb_agg(case when e.v = p_old then to_jsonb(p_new) else to_jsonb(e.v) end order by e.n)
                          from jsonb_array_elements_text(gallery) with ordinality as e(v, n)), '[]'::jsonb),
    blurred = true
  where id = p_item;
end $$;

create or replace function public.item_blur_undo(p_item uuid, p_shown text) returns void
language plpgsql security definer set search_path = public as $$
declare o text;
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  select orig_url into o from public.partner_img_orig where item_id = p_item and shown_url = p_shown;
  if o is null then raise exception 'pas_de_flou'; end if;
  update public.partner_items set
    image_url = case when image_url = p_shown then o else image_url end,
    gallery = coalesce((select jsonb_agg(case when e.v = p_shown then to_jsonb(o) else to_jsonb(e.v) end order by e.n)
                          from jsonb_array_elements_text(gallery) with ordinality as e(v, n)), '[]'::jsonb)
  where id = p_item;
  delete from public.partner_img_orig where item_id = p_item and shown_url = p_shown;
  update public.partner_items set blurred = exists (select 1 from public.partner_img_orig where item_id = p_item) where id = p_item;
end $$;

create or replace function public.item_blur_list(p_item uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('shown', shown_url, 'orig', orig_url)) from public.partner_img_orig where item_id = p_item), '[]'::jsonb);
end $$;

/* ───────── 3. Contrat partenaire signé à l'écran ───────── */
create table if not exists public.partner_contracts (
  id uuid primary key default gen_random_uuid(),
  user_uid text not null,
  user_email text,
  partner_id uuid references public.partners(id) on delete set null,
  kind text,
  version text not null,
  text_hash text,
  signer_name text not null,
  biz_name text,
  biz_address text,
  signature text not null,
  signed_at timestamptz not null default now(),
  ip text,
  ua text
);
create index if not exists partner_contracts_partner_idx on public.partner_contracts(partner_id);
create index if not exists partner_contracts_user_idx on public.partner_contracts(user_uid);
alter table public.partner_contracts enable row level security;   -- aucune politique : tout passe par les RPC ci-dessous

alter table public.applications add column if not exists contract_id uuid;

create or replace function public.contract_sign(p_version text, p_hash text, p_name text, p_kind text, p_biz text, p_addr text, p_signature text, p_partner uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; n int; hdr jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
begin
  if not public.z_authed() then raise exception 'connexion_requise' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name,''))) < 3 or char_length(p_name) > 80 then raise exception 'nom_invalide'; end if;
  if coalesce(p_signature,'') !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(p_signature) < 800 or char_length(p_signature) > 400000 then raise exception 'signature_invalide'; end if;
  if char_length(coalesce(p_version,'')) < 2 or char_length(p_version) > 40 then raise exception 'version_invalide'; end if;
  if p_partner is not null and not (p_partner in (select public.z_partner_ids())) then raise exception 'interdit' using errcode = '42501'; end if;
  select count(*) into n from public.partner_contracts where user_uid = public.z_uid() and signed_at > now() - interval '1 day';
  if n >= 10 then raise exception 'trop_de_signatures'; end if;
  insert into public.partner_contracts(user_uid, user_email, partner_id, kind, version, text_hash, signer_name, biz_name, biz_address, signature, ip, ua)
  values (public.z_uid(), public.z_email(), p_partner, left(p_kind, 20), p_version, left(p_hash, 80), btrim(p_name), left(p_biz, 120), left(p_addr, 200), p_signature,
          left(coalesce(hdr->>'x-forwarded-for', ''), 60), left(coalesce(hdr->>'user-agent', ''), 200))
  returning id into cid;
  return cid;
end $$;

/* un partenaire de Kòmand/Shop ne peut pas déposer de demande restaurant/magasin sans avoir signé */
create or replace function public.applications_need_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('manje', 'pake') and not public.z_any_staff() then
    if new.contract_id is null or not exists (select 1 from public.partner_contracts c where c.id = new.contract_id and c.user_uid = public.z_uid()) then
      raise exception 'contrat_requis' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists z_apps_contract on public.applications;
create trigger z_apps_contract before insert on public.applications for each row execute function public.applications_need_contract();

/* quand l'administrateur rattache la demande à un partenaire, le contrat suit */
create or replace function public.applications_link_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.partner_id is not null and new.contract_id is not null then
    update public.partner_contracts set partner_id = new.partner_id where id = new.contract_id and partner_id is null;
  end if;
  return new;
end $$;
drop trigger if exists z_apps_contract_link on public.applications;
create trigger z_apps_contract_link after insert or update of partner_id on public.applications for each row execute function public.applications_link_contract();

create or replace function public.contract_mine() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_authed() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'partner_id', c.partner_id, 'kind', c.kind, 'version', c.version, 'signer_name', c.signer_name,
          'biz_name', c.biz_name, 'biz_address', c.biz_address, 'signed_at', c.signed_at, 'signature', c.signature) order by c.signed_at desc)
     from public.partner_contracts c
    where c.user_uid = public.z_uid() or c.partner_id in (select public.z_partner_ids())), '[]'::jsonb);
end $$;

create or replace function public.contract_admin_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'partner_id', c.partner_id, 'kind', c.kind, 'version', c.version, 'signer_name', c.signer_name,
          'biz_name', c.biz_name, 'user_email', c.user_email, 'signed_at', c.signed_at) order by c.signed_at desc)
     from (select * from public.partner_contracts order by signed_at desc limit 500) c), '[]'::jsonb);
end $$;

create or replace function public.contract_admin_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.partner_contracts;
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  select * into r from public.partner_contracts where id = p_id;
  if not found then return null; end if;
  return to_jsonb(r);
end $$;

/* ───────── 4. Commandes : majoration, partage partenaire ───────── */
alter table public.move_orders add column if not exists commission jsonb;

/* contrôle des prix du Shop : un article partenaire est vendu au prix affiché (prix du partenaire + majoration) */
create or replace function public.z_check_shop_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  it jsonb; pid uuid; qty int; prc numeric; real_price numeric; real_stock int; real_status text;
  sub numeric := 0; fee numeric; rate numeric; tot numeric;
begin
  if new.kind is distinct from 'shop' then return new; end if;
  if public.z_any_staff() then return new; end if;
  if jsonb_typeof(coalesce(new.items, '[]'::jsonb)) <> 'array' or jsonb_array_length(new.items) = 0 then
    raise exception 'Panier vide' using errcode = '23514';
  end if;
  for it in select * from jsonb_array_elements(new.items) loop
    begin pid := (it ->> 'id')::uuid; exception when others then raise exception 'Article invalide' using errcode = '23514'; end;
    qty := coalesce((it ->> 'q')::int, 0);
    prc := coalesce((it ->> 'price')::numeric, -1);
    if qty < 1 or qty > 999 then raise exception 'Quantité invalide' using errcode = '23514'; end if;
    select p.price, p.stock_quantity, p.status into real_price, real_stock, real_status from public.products p where p.id = pid;
    if not found then
      select public.z_markup(i.price), 999, case when i.status = 'approved' and coalesce(i.available, true) then 'available' else 'sold' end
        into real_price, real_stock, real_status from public.partner_items i where i.id = pid;
      if not found then raise exception 'Article introuvable' using errcode = '23514'; end if;
    end if;
    if real_status in ('sold', 'coming') or real_stock < qty then raise exception 'Article indisponible' using errcode = '23514'; end if;
    if abs(prc - real_price) > 0.009 then raise exception 'Le prix a changé' using errcode = '23514'; end if;
    sub := sub + real_price * qty;
  end loop;
  select coalesce(nullif(value, '')::numeric, 150) into fee from public.site_settings where key = 'shop_delivery_fee';
  if fee is null then fee := 150; end if;
  if new.order_mode = 'pickup' then fee := 0; end if;
  tot := sub + fee;
  if abs(coalesce(new.subtotal, -1) - sub) > 0.009 or abs(coalesce(new.delivery_fee, -1) - fee) > 0.009
     or abs(coalesce(new.total, -1) - tot) > 0.009 then
    raise exception 'Montants incohérents' using errcode = '23514';
  end if;
  if new.paid_with = 'pwen' then
    select coalesce(nullif(value, '')::numeric, 1) into rate from public.site_settings where key = 'move_points_rate';
    if rate is null or rate <= 0 then rate := 1; end if;
    if abs(coalesce(new.points_used, -1) - round(tot / rate, 2)) > 0.06 then
      raise exception 'Points incohérents' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

/* calcule, pour chaque commande, ce qui revient à chaque partenaire (prix de base) et la part de Zetwal */
create or replace function public.z_mo_commission() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  it jsonb; pid uuid; q numeric; prc numeric; r record; rec record;
  on_ boolean := public.z_cfg('commission_on', '0') = '1';
  staff boolean := public.z_any_staff();
  lines jsonb := '{}'::jsonb; arr jsonb := '[]'::jsonb; btot numeric := 0; mtot numeric := 0; k text; v jsonb;
begin
  new.commission := null;
  if jsonb_typeof(coalesce(new.items, '[]'::jsonb)) <> 'array' then return new; end if;
  for it in select * from jsonb_array_elements(new.items) loop
    begin pid := (it ->> 'id')::uuid; exception when others then pid := null; end;
    continue when pid is null;
    begin q := coalesce(nullif(it ->> 'q', '')::numeric, 1); exception when others then q := 1; end;
    select i.price, i.partner_id into r from public.partner_items i where i.id = pid;
    continue when not found;
    begin prc := coalesce((it ->> 'price')::numeric, -1); exception when others then prc := -1; end;
    if on_ and not staff and abs(prc - public.z_markup(r.price)) > 0.009 then
      raise exception 'Le prix a changé' using errcode = '23514';
    end if;
    k := r.partner_id::text;
    v := coalesce(lines -> k, '{"base":0,"shown":0}'::jsonb);
    lines := jsonb_set(lines, array[k], jsonb_build_object(
      'base', (v ->> 'base')::numeric + r.price * q,
      'shown', (v ->> 'shown')::numeric + public.z_markup(r.price) * q), true);
  end loop;
  if lines = '{}'::jsonb then return new; end if;
  for rec in select key, value from jsonb_each(lines) loop
    arr := arr || jsonb_build_object('partner_id', rec.key, 'base', round((rec.value ->> 'base')::numeric, 2), 'shown', round((rec.value ->> 'shown')::numeric, 2));
    btot := btot + (rec.value ->> 'base')::numeric;
    mtot := mtot + (rec.value ->> 'shown')::numeric - (rec.value ->> 'base')::numeric;
  end loop;
  new.commission := jsonb_build_object('on', on_, 'pct', public.z_pct('markup_pct', 10), 'base_total', round(btot, 2), 'markup_total', round(mtot, 2), 'lines', arr);
  return new;
end $$;
drop trigger if exists z_mo_commission on public.move_orders;
create trigger z_mo_commission before insert on public.move_orders for each row execute function public.z_mo_commission();

/* seul le serveur de points ou un administrateur peut changer la commission d'une commande existante */
create or replace function public.z_mo_commission_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.commission is distinct from old.commission and current_user in ('authenticated', 'anon') then new.commission := old.commission; end if;
  return new;
end $$;
drop trigger if exists z_mo_commission_lock on public.move_orders;
create trigger z_mo_commission_lock before update on public.move_orders for each row execute function public.z_mo_commission_lock();

/* ───────── 5. Jetons de jeu : 10 % à l'acheteur, 10 % du prix du partenaire ───────── */
create unique index if not exists zj_ledger_reward_uq on public.zj_ledger(kind, ref) where kind in ('reward_buyer', 'reward_partner', 'reward_wash');

create or replace function public.z_reward_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o public.move_orders; bpct numeric; ppct numeric; amt int; l jsonb; owner text; selfbuy boolean := false; own text;
begin
  if public.z_cfg('reward_on', '1') <> '1' then return; end if;
  select * into o from public.move_orders where id = p_order;
  if not found then return; end if;
  bpct := public.z_pct('reward_buyer_pct', 10); ppct := public.z_pct('reward_partner_pct', 10);
  if o.commission is not null and o.client_uid is not null then
    for l in select * from jsonb_array_elements(coalesce(o.commission -> 'lines', '[]'::jsonb)) loop
      select owner_uid into own from public.partners where id = (l ->> 'partner_id')::uuid;
      if own is not null and own = o.client_uid then selfbuy := true; end if;
    end loop;
  end if;
  if selfbuy then return; end if;   -- un partenaire qui s'achète son propre produit ne gagne rien
  if o.client_uid is not null then
    amt := floor(coalesce(o.subtotal, 0) * bpct / 100);
    if amt > 0 then
      begin perform public.zj_move(o.client_uid, amt, 'reward_buyer', 'order:' || o.id, 'Récompense achat ' || bpct || ' %');
      exception when unique_violation then null; end;
    end if;
  end if;
  if o.commission is not null then
    for l in select * from jsonb_array_elements(coalesce(o.commission -> 'lines', '[]'::jsonb)) loop
      select owner_uid into owner from public.partners where id = (l ->> 'partner_id')::uuid;
      amt := floor(coalesce((l ->> 'base')::numeric, 0) * ppct / 100);
      if owner is not null and amt > 0 then
        begin perform public.zj_move(owner, amt, 'reward_partner', 'order:' || o.id || ':' || (l ->> 'partner_id'), 'Récompense partenaire ' || ppct || ' %');
        exception when unique_violation then null; end;
      end if;
    end loop;
  end if;
end $$;

create or replace function public.z_mo_reward_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    begin perform public.z_reward_order(new.id);
    exception when others then raise warning 'reward: %', sqlerrm; end;
  end if;
  return new;
end $$;
drop trigger if exists z_mo_reward on public.move_orders;
create trigger z_mo_reward after update of status on public.move_orders for each row execute function public.z_mo_reward_trg();

/* lessive : 10 % du montant, à la livraison, pour le compte retrouvé par le numéro de téléphone */
create or replace function public.z_wash_reward_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare dig text; u text; amt int;
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' and public.z_cfg('reward_on', '1') = '1' then
    begin
      dig := right(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g'), 8);
      if char_length(dig) = 8 then
        select c.uid into u from public.z_contacts c where right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 8) = dig order by c.updated_at desc limit 1;
        amt := floor(coalesce(new.amount_htg, 0) * public.z_pct('reward_buyer_pct', 10) / 100);
        if u is not null and amt > 0 then
          begin perform public.zj_move(u, amt, 'reward_wash', 'wash:' || new.id, 'Récompense lessive');
          exception when unique_violation then null; end;
        end if;
      end if;
    exception when others then raise warning 'wash reward: %', sqlerrm; end;
  end if;
  return new;
end $$;
drop trigger if exists z_wash_reward on public.wash_records;
create trigger z_wash_reward after update of status on public.wash_records for each row execute function public.z_wash_reward_trg();

/* ───────── 6. Règlement des partenaires en points ───────── */
create table if not exists public.partner_payouts (
  order_id uuid not null,
  partner_id uuid not null,
  base numeric not null,
  points numeric not null,
  status text not null default 'claimed',
  claimed_by text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  primary key (order_id, partner_id)
);
alter table public.partner_payouts enable row level security;

create or replace function public.z_partner_rate() returns numeric
language sql stable security definer set search_path = public as $$
  select case when public.z_cfg('move_points_rate', '1') ~ '^[0-9]+(\.[0-9]+)?$' and public.z_cfg('move_points_rate', '1')::numeric > 0
              then public.z_cfg('move_points_rate', '1')::numeric else 1 end $$;

/* réserve les lignes à payer (une seule fois par commande et partenaire) ; appelée seulement par le serveur de points */
create or replace function public.z_partner_claim(p_uid text, p_email text, p_partner uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; tot numeric := 0; keys jsonb := '[]'::jsonb; pts numeric; rate numeric := public.z_partner_rate();
begin
  for r in
    select o.id as oid, p.id as pid, (l ->> 'base')::numeric as base
      from public.move_orders o
      cross join lateral jsonb_array_elements(coalesce(o.commission -> 'lines', '[]'::jsonb)) l
      join public.partners p on p.id = (l ->> 'partner_id')::uuid
     where (o.commission ->> 'on') = 'true' and o.status = 'done' and o.paid_with = 'pwen'
       and (p.owner_uid = p_uid or (p_email is not null and p_email <> '' and lower(p.owner_email) = lower(p_email)))
       and (p_partner is null or p.id = p_partner)
       and not exists (select 1 from public.partner_payouts x where x.order_id = o.id and x.partner_id = p.id)
  loop
    pts := round(r.base / rate, 2);
    insert into public.partner_payouts(order_id, partner_id, base, points, status, claimed_by) values (r.oid, r.pid, r.base, pts, 'claimed', p_uid)
      on conflict do nothing;
    if found then tot := tot + pts; keys := keys || to_jsonb(r.oid::text || ':' || r.pid::text); end if;
  end loop;
  return jsonb_build_object('total', round(tot, 2), 'keys', keys);
end $$;

create or replace function public.z_partner_release(p_keys jsonb) returns void
language sql security definer set search_path = public as $$
  delete from public.partner_payouts where status = 'claimed' and (order_id::text || ':' || partner_id::text) in (select jsonb_array_elements_text(p_keys)) $$;

create or replace function public.z_partner_confirm(p_keys jsonb) returns void
language sql security definer set search_path = public as $$
  update public.partner_payouts set status = 'paid', paid_at = now() where status = 'claimed' and (order_id::text || ':' || partner_id::text) in (select jsonb_array_elements_text(p_keys)) $$;

/* ce que le partenaire connecté peut encore réclamer (sans rien réserver) */
create or replace function public.partner_due() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rate numeric := public.z_partner_rate(); tot numeric := 0; n int := 0; paid numeric := 0;
begin
  if not public.z_authed() then return jsonb_build_object('points', 0, 'orders', 0, 'paid', 0); end if;
  select coalesce(sum(round((l ->> 'base')::numeric / rate, 2)), 0), count(*) into tot, n
    from public.move_orders o
    cross join lateral jsonb_array_elements(coalesce(o.commission -> 'lines', '[]'::jsonb)) l
    join public.partners p on p.id = (l ->> 'partner_id')::uuid
   where (o.commission ->> 'on') = 'true' and o.status = 'done' and o.paid_with = 'pwen'
     and (p.owner_uid = public.z_uid() or (public.z_verified() and lower(p.owner_email) = public.z_email()))
     and not exists (select 1 from public.partner_payouts x where x.order_id = o.id and x.partner_id = p.id);
  select coalesce(sum(x.points), 0) into paid from public.partner_payouts x join public.partners p on p.id = x.partner_id
   where x.status = 'paid' and (p.owner_uid = public.z_uid() or (public.z_verified() and lower(p.owner_email) = public.z_email()));
  return jsonb_build_object('points', tot, 'orders', n, 'paid', paid);
end $$;

create or replace function public.partner_payouts_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_staff(array['partners','move','cashpay']) then raise exception 'interdit' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select x.order_id, x.partner_id, p.name as partner_name, x.base, x.points, x.status, x.created_at, x.paid_at
      from public.partner_payouts x left join public.partners p on p.id = x.partner_id order by x.created_at desc limit 200) x), '[]'::jsonb);
end $$;

/* ───────── 7. Droits d'exécution ───────── */
revoke all on function public.z_partner_claim(text, text, uuid) from public, anon, authenticated;
revoke all on function public.z_partner_release(jsonb) from public, anon, authenticated;
revoke all on function public.z_partner_confirm(jsonb) from public, anon, authenticated;
revoke all on function public.z_reward_order(uuid) from public, anon, authenticated;
revoke all on function public.item_set_age(uuid, int) from public, anon;
revoke all on function public.item_blur_apply(uuid, text, text) from public, anon;
revoke all on function public.item_blur_undo(uuid, text) from public, anon;
revoke all on function public.item_blur_list(uuid) from public, anon;
revoke all on function public.contract_sign(text, text, text, text, text, text, text, uuid) from public, anon;
revoke all on function public.contract_mine() from public, anon;
revoke all on function public.contract_admin_list() from public, anon;
revoke all on function public.contract_admin_get(uuid) from public, anon;
revoke all on function public.partner_due() from public, anon;
revoke all on function public.partner_payouts_admin() from public, anon;
grant execute on function public.item_set_age(uuid, int) to authenticated;
grant execute on function public.item_blur_apply(uuid, text, text) to authenticated;
grant execute on function public.item_blur_undo(uuid, text) to authenticated;
grant execute on function public.item_blur_list(uuid) to authenticated;
grant execute on function public.contract_sign(text, text, text, text, text, text, text, uuid) to authenticated;
grant execute on function public.contract_mine() to authenticated;
grant execute on function public.contract_admin_list() to authenticated;
grant execute on function public.contract_admin_get(uuid) to authenticated;
grant execute on function public.partner_due() to authenticated;
grant execute on function public.partner_payouts_admin() to authenticated;

/* ───────── 8. Dépôt des photos floutées par l'administration (dossier « flou/ ») ───────── */
create policy "zt pitems admin depot" on storage.objects for insert to authenticated
  with check (bucket_id = 'partner-items' and public.z_authed() and (public.is_admin() or public.z_staff(array['partners','apply'])) and (storage.foldername(name))[1] = 'flou');

/* ───────── 9. Revue admin : nature de la vérification, âge, flou ; bannissement ───────── */
create or replace function public.zmod_admin_inbox() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'interdit'; end if;
  return jsonb_build_object(
    'auto', coalesce((select value from public.site_settings where key='partner_auto_publish'),'1') <> '0',
    'pending', (select count(*) from public.partner_items where status='pending'),
    'items', coalesce((select jsonb_agg(to_jsonb(x) order by x.rk desc, x.created_at) from (
      select i.id,i.name,i.description,i.price,i.category,i.image_url,i.gallery,i.ai_status,i.ai_flags,i.ai_summary,i.ai_checked_at,i.created_at,i.partner_id,
             i.review_kind, i.age_min, i.blurred,
             p.name as partner_name, p.address as partner_address, p.kind as partner_kind,
             (case when i.review_kind in ('banned','banned_product') then 4 when i.ai_status='risk' then 3 when i.ai_status='unavailable' then 2 when i.ai_status is null then 1 else 0 end) as rk
      from public.partner_items i join public.partners p on p.id = i.partner_id
      where i.status='pending' order by rk desc, i.created_at limit 60) x), '[]'::jsonb));
end $$;

/* bannissement : le partenaire disparaît du site et ses produits en attente sont refusés */
create or replace function public.partner_ban(p_partner uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_staff(array['partners','apply']) then raise exception 'interdit' using errcode = '42501'; end if;
  update public.partners set active = false where id = p_partner;
  update public.partner_items set available = false, status = case when status = 'pending' then 'rejected' else status end,
         admin_note = case when status = 'pending' then left(coalesce(p_reason, 'Partenaire banni'), 500) else admin_note end where partner_id = p_partner;
end $$;
revoke all on function public.partner_ban(uuid, text) from public, anon;
grant execute on function public.partner_ban(uuid, text) to authenticated;
