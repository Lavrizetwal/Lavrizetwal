/* ═════════════════════════════════════════════════════════════════════
   ZETWAL — Horaires des magasins, commande différée, disponibilité des articles,
   acceptation des règles avant chaque commande, interdiction de partager un contact.
   Règles du 4 déc. 2026. Fuseau : America/Port-au-Prince.

   · chaque partenaire actif a des heures de fonctionnement automatiques (open_from / open_to, en heures,
     open_to = 24 pour minuit) et un bouton ouvert/fermé (is_open) ; Zetwal a les siennes (site_settings)
   · état : open | closing (moins d'une heure avant la fermeture) | closed
   · en « closing » ou « closed », le client ne peut commander qu'en choisissant une date et une heure de
     réception (scheduled_for) tombant dans les heures d'ouverture, au moins une heure avant la fermeture,
     et en acceptant (late_ack). Il est prévenu (notification) à l'ouverture du magasin.
   · chaque commande enregistre la disponibilité de chaque article et l'acceptation des règles (terms_ack)
   · prestations de service : prix fixes sur le site, date gérée entre client et prestataire (hors site)
   · aucun contact (téléphone, e-mail, lien, réseau social) dans les textes libres
   ═════════════════════════════════════════════════════════════════════ */

alter table public.partner_items
  add column if not exists available_at timestamptz,
  add column if not exists is_service boolean not null default false;

alter table public.move_orders
  add column if not exists scheduled_for timestamptz,
  add column if not exists late_ack boolean not null default false,
  add column if not exists placed_state text,
  add column if not exists terms_ack jsonb,
  add column if not exists open_notified_at timestamptz;

/* ── état d'ouverture ─────────────────────────────────────────────── */
create or replace function public.z_open_state(p_from int, p_to int, p_manual boolean, p_at timestamptz default now()) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  loc timestamp := p_at at time zone 'America/Port-au-Prince';
  d timestamp := date_trunc('day', loc);
  hh numeric := extract(hour from loc) + extract(minute from loc) / 60.0;
  inh boolean := true; cl timestamp; nx timestamp; st text;
begin
  if p_from is not null and p_to is not null and p_from <> p_to then
    if p_from < p_to then inh := hh >= p_from and hh < p_to; else inh := hh >= p_from or hh < p_to; end if;
    if inh then
      if p_from < p_to then cl := d + p_to * interval '1 hour';
      elsif hh >= p_from then cl := d + interval '1 day' + p_to * interval '1 hour';
      else cl := d + p_to * interval '1 hour'; end if;
    end if;
    nx := d + p_from * interval '1 hour';
    if nx <= loc then nx := nx + interval '1 day'; end if;
  end if;
  if coalesce(p_manual, true) is false then st := 'closed';
  elsif not inh then st := 'closed';
  elsif cl is not null and cl - loc <= interval '1 hour' then st := 'closing';
  else st := 'open'; end if;
  return jsonb_build_object('state', st, 'manual_closed', coalesce(p_manual, true) is false,
    'closes_at', case when cl is null then null else to_jsonb(cl at time zone 'America/Port-au-Prince') end,
    'next_open', case when nx is null then null else to_jsonb(nx at time zone 'America/Port-au-Prince') end);
end $$;

/* un créneau de réception est valable s'il tombe en heures d'ouverture, au moins une heure avant la fermeture */
create or replace function public.z_slot_ok(p_from int, p_to int, p_at timestamptz) returns boolean
language sql stable set search_path = public as $$
  select (public.z_open_state(p_from, p_to, true, p_at) ->> 'state') = 'open' $$;

/* heures de Zetwal lui-même (boutique Zetwal) : site_settings zshop_open_from / zshop_open_to / zshop_open */
create or replace function public.z_shop_state(p_at timestamptz default now()) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.z_open_state(
    (select nullif(value, '')::int from public.site_settings where key = 'zshop_open_from'),
    (select nullif(value, '')::int from public.site_settings where key = 'zshop_open_to'),
    coalesce((select value from public.site_settings where key = 'zshop_open'), '1') <> '0', p_at) $$;

create or replace function public.z_shop_hours() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'from', (select nullif(value, '')::int from public.site_settings where key = 'zshop_open_from'),
    'to', (select nullif(value, '')::int from public.site_settings where key = 'zshop_open_to'),
    'open', coalesce((select value from public.site_settings where key = 'zshop_open'), '1') <> '0') $$;

/* ── réglages côté partenaire (la table partners n'est modifiable que par le personnel) ── */
create or replace function public.partner_set_open(p_partner uuid, p_open boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if not (public.z_staff(array['partners']) or p_partner in (select public.z_partner_ids())) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update public.partners set is_open = coalesce(p_open, true) where id = p_partner;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.partner_set_hours(p_partner uuid, p_from int, p_to int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if not (public.z_staff(array['partners']) or p_partner in (select public.z_partner_ids())) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_from is null or p_to is null or p_from < 0 or p_from > 23 or p_to < 1 or p_to > 24 then
    return jsonb_build_object('ok', false, 'error', 'hours');
  end if;
  update public.partners set open_from = p_from, open_to = p_to where id = p_partner;
  return jsonb_build_object('ok', found);
end $$;

/* disponibilité d'un article : p_minutes = dans combien de temps il sera de nouveau disponible (null = inconnu) */
create or replace function public.partner_item_stock(p_item uuid, p_available boolean, p_minutes int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pid uuid; m int := least(greatest(coalesce(p_minutes, 0), 0), 60 * 24 * 90);
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select partner_id into pid from public.partner_items where id = p_item;
  if pid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (public.z_staff(array['partners']) or pid in (select public.z_partner_ids())) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  update public.partner_items set available = coalesce(p_available, true),
    available_at = case when coalesce(p_available, true) or m = 0 then null else now() + m * interval '1 minute' end
   where id = p_item;
  return jsonb_build_object('ok', true);
end $$;

/* les articles indisponibles mais avec un délai annoncé restent visibles (« disponible dans … ») */
drop policy if exists zs_pitems_read on public.partner_items;
create policy zs_pitems_read on public.partner_items for select using (
  (status = 'approved' and (coalesce(available, true) or available_at is not null))
  or public.z_staff(array['partners', 'apply'])
  or partner_id in (select public.z_partner_ids()));

/* ── détection de contact dans un texte libre ─────────────────────── */
create or replace function public.z_has_contact(t text) returns boolean
language plpgsql immutable set search_path = public as $$
declare s text; q text;
begin
  if t is null or btrim(t) = '' then return false; end if;
  s := translate(lower(t), 'éèêëàâäîïôöùûüç', 'eeeeaaaiioouuuc');
  s := regexp_replace(s, 'zetwal\.org', '', 'g');
  q := regexp_replace(s, '[^a-z0-9]', '', 'g');
  if s ~ '@' or s ~ '\(\s*at\s*\)|\[\s*at\s*\]' then return true; end if;
  if s ~ '(https?:|www\.|[a-z0-9-]+\.(com|net|org|ht|me|io|app|co|info|fr|us|link|ly|gl|gg)([^a-z]|$))' then return true; end if;
  if q ~ '(whatsapp|whatsap|watsap|watsapp|telegram|instagram|facebook|tiktok|snapchat|messenger|viber|wechat|wame)' then return true; end if;
  if s ~ '(^|[^a-z])(insta|imo|signal|snap|fb|ig|wa)([^a-z]|$)' and s ~ '(contact|appel|ecri|joint|numero|nimewo|rele|kontakt|mesaj|message|dm|inbox)' then return true; end if;
  if s ~ '([0-9][ .\-()_/]*){8,}' then return true; end if;
  if s ~ '((zero|zewo|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|youn|twa|kat|senk|sis|set|uit|nef)[ ,.\-]*){7,}' then return true; end if;
  return false;
end $$;

create or replace function public.z_guard_contact() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text; v_new text; v_old text; j jsonb;
begin
  if public.z_any_staff() then return new; end if;
  j := to_jsonb(new);
  foreach col in array tg_argv loop
    v_new := j ->> col;
    v_old := case when tg_op = 'UPDATE' then to_jsonb(old) ->> col else null end;
    if v_new is distinct from v_old and public.z_has_contact(v_new) then
      raise exception 'Partage de contact interdit (téléphone, e-mail, lien ou réseau social). Utilise uniquement Zetwal.' using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists z_guard_contact_mo on public.move_orders;
create trigger z_guard_contact_mo before insert or update of notes on public.move_orders for each row execute function public.z_guard_contact('notes');
drop trigger if exists z_guard_contact_items on public.partner_items;
create trigger z_guard_contact_items before insert or update of name, description on public.partner_items for each row execute function public.z_guard_contact('name', 'description');
drop trigger if exists z_guard_contact_partners on public.partners;
create trigger z_guard_contact_partners before update of name, description on public.partners for each row execute function public.z_guard_contact('name', 'description');
drop trigger if exists z_guard_contact_rev on public.partner_reviews;
create trigger z_guard_contact_rev before insert or update of comment, reply on public.partner_reviews for each row execute function public.z_guard_contact('comment', 'reply');
drop trigger if exists z_guard_contact_pm on public.pending_messages;
create trigger z_guard_contact_pm before insert on public.pending_messages for each row execute function public.z_guard_contact('text_');

/* ── contrôle de chaque commande : horaires, créneau, disponibilité, règles acceptées ── */
create or replace function public.z_mo_hours() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p public.partners; st jsonb; s text; it jsonb; pi public.partner_items; items2 jsonb := '[]'::jsonb;
  svc_all boolean := true; any_svc boolean := false; n int := 0; av boolean; slot_ok boolean;
begin
  if public.z_any_staff() then return new; end if;
  if new.kind not in ('manje', 'pake', 'shop') then return new; end if;
  if new.terms_ack is null or coalesce(new.terms_ack ->> 'v', '') = '' then
    raise exception 'Il faut accepter les règles avant de commander. Recharge la page.' using errcode = '23514';
  end if;
  if jsonb_typeof(coalesce(new.items, '[]'::jsonb)) <> 'array' then raise exception 'Panier invalide' using errcode = '23514'; end if;

  /* disponibilité de chaque article + instantané enregistré dans la commande */
  for it in select * from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
    n := n + 1; pi := null;
    begin select * into pi from public.partner_items where id = (it ->> 'id')::uuid; exception when others then pi := null; end;
    if pi.id is not null then
      av := (pi.status = 'approved') and coalesce(pi.available, true);
      if not av and new.kind in ('manje', 'pake') then raise exception 'Article indisponible' using errcode = '23514'; end if;
      if pi.is_service then any_svc := true; else svc_all := false; end if;
      items2 := items2 || jsonb_build_array(it || jsonb_build_object('avail', av, 'avail_at', pi.available_at, 'svc', pi.is_service));
    else
      svc_all := false;
      items2 := items2 || jsonb_build_array(it || jsonb_build_object('avail', true));
    end if;
  end loop;
  if n > 0 then new.items := items2; end if;

  /* prestation de service : la date se règle entre le client et le prestataire (hors du site) */
  if any_svc and coalesce(new.terms_ack ->> 'svc', '') <> 'true' then
    raise exception 'Prestation de service : accepte que la date soit gérée entre toi et le prestataire.' using errcode = '23514';
  end if;
  if n > 0 and svc_all then return new; end if;

  /* état du magasin */
  if new.partner_id is not null then
    select * into p from public.partners where id = new.partner_id;
    if not found or p.active is not true then raise exception 'Ce partenaire n''est pas disponible' using errcode = '23514'; end if;
    st := public.z_open_state(p.open_from, p.open_to, p.is_open, now());
  else
    st := public.z_shop_state(now());
    p.open_from := (public.z_shop_hours() ->> 'from')::int; p.open_to := (public.z_shop_hours() ->> 'to')::int;
  end if;
  s := st ->> 'state';
  new.placed_state := s;

  if new.scheduled_for is not null then
    if new.scheduled_for < now() + interval '15 minutes' or new.scheduled_for > now() + interval '14 days' then
      raise exception 'Date de réception invalide (entre 15 minutes et 14 jours)' using errcode = '23514';
    end if;
    slot_ok := public.z_slot_ok(p.open_from, p.open_to, new.scheduled_for);
    if p.open_from is not null and not slot_ok then
      raise exception 'Choisis une heure pendant les heures d''ouverture, au moins une heure avant la fermeture' using errcode = '23514';
    end if;
    if s <> 'open' and st ->> 'next_open' is not null and new.scheduled_for < (st ->> 'next_open')::timestamptz then
      raise exception 'Le magasin est fermé : choisis une heure à partir de la prochaine ouverture' using errcode = '23514';
    end if;
  end if;
  if s <> 'open' then
    if new.scheduled_for is null then
      raise exception 'Magasin fermé ou bientôt fermé : choisis la date et l''heure de réception' using errcode = '23514';
    end if;
    if new.late_ack is not true then
      raise exception 'Magasin fermé ou bientôt fermé : accepte de recevoir ta commande à la date choisie' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists z_mo_hours on public.move_orders;
create trigger z_mo_hours before insert on public.move_orders for each row execute function public.z_mo_hours();

/* ── prévenir le client quand le magasin ouvre (commande passée magasin fermé / bientôt fermé) ── */
create or replace function public.z_notify_openings() returns int
language plpgsql security definer set search_path = public as $$
declare r record; st jsonb; n int := 0;
begin
  for r in select o.id, o.client_uid, o.client_email, o.client_phone, o.partner_id from public.move_orders o
            where o.open_notified_at is null and o.late_ack and o.status = 'requested'
              and o.placed_state in ('closed', 'closing') and o.created_at > now() - interval '15 days' limit 200 loop
    if r.partner_id is not null then
      select public.z_open_state(p.open_from, p.open_to, p.is_open, now()) into st from public.partners p where p.id = r.partner_id;
    else st := public.z_shop_state(now()); end if;
    if st ->> 'state' = 'open' then
      update public.move_orders set open_notified_at = now() where id = r.id;
      perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'shop_open', 'uid', r.client_uid, 'email', r.client_email,
        'phone', r.client_phone, 'dedup', 'shopopen:' || r.id));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

do $$ begin
  perform cron.unschedule('shop_open_notify');
exception when others then null; end $$;
select cron.schedule('shop_open_notify', '*/5 * * * *', $c$select public.z_notify_openings()$c$);

revoke execute on function public.z_notify_openings(), public.z_guard_contact(), public.z_mo_hours() from public, anon, authenticated;
revoke execute on function public.partner_set_open(uuid, boolean), public.partner_set_hours(uuid, int, int), public.partner_item_stock(uuid, boolean, int) from public, anon;
grant execute on function public.partner_set_open(uuid, boolean), public.partner_set_hours(uuid, int, int), public.partner_item_stock(uuid, boolean, int) to authenticated;
grant execute on function public.z_open_state(int, int, boolean, timestamptz), public.z_slot_ok(int, int, timestamptz), public.z_shop_state(timestamptz), public.z_shop_hours(), public.z_has_contact(text) to anon, authenticated;
