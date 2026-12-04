-- Zetwal — nouveau parcours de commande (4 déc. 2026)
-- 1) Le partenaire accepte la commande : automatiquement (si ses produits sont en « acceptation automatique » ou si le partenaire est géré par Zetwal) ou manuellement.
-- 2) Seulement ensuite, un chauffeur peut la prendre ; 3) le chauffeur ET le partenaire/Zetwal certifient la prise de la commande → « en route ».
alter table public.move_orders
  add column if not exists partner_ok_at timestamptz,
  add column if not exists confirm_mode text check (confirm_mode in ('auto', 'manual')),
  add column if not exists pickup_driver_ok_at timestamptz,
  add column if not exists pickup_partner_ok_at timestamptz;
alter table public.partner_items add column if not exists auto_accept boolean not null default false;

/* À l'insertion : mode de confirmation */
create or replace function public.z_mo_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
declare owned boolean; allauto boolean;
begin
  if new.partner_id is null then return new; end if;
  select (owner_uid is not null or owner_email is not null) into owned from public.partners where id = new.partner_id;
  select coalesce(bool_and(coalesce(i.auto_accept, false)), false) into allauto
    from jsonb_array_elements(case when jsonb_typeof(coalesce(new.items, '[]'::jsonb)) = 'array' then new.items else '[]'::jsonb end) it
    join public.partner_items i on (it ->> 'id') ~ '^[0-9a-f-]{36}$' and i.id = (it ->> 'id')::uuid;
  new.partner_ok_at := null; new.pickup_driver_ok_at := null; new.pickup_partner_ok_at := null;
  if coalesce(owned, false) = false or allauto then
    new.confirm_mode := 'auto'; new.partner_ok_at := now();
    if new.order_mode = 'pickup' then new.status := 'accepted'; new.accepted_at := now(); end if;
  else
    new.confirm_mode := 'manual';
  end if;
  return new;
end $$;
drop trigger if exists z_mo_confirm on public.move_orders;
create trigger z_mo_confirm before insert on public.move_orders for each row execute function public.z_mo_confirm();

/* À la mise à jour : dates non falsifiables, chauffeur seulement après confirmation, « en route » quand les deux ont certifié */
create or replace function public.z_zz_mo_flow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.partner_id is null then return new; end if;
  if new.partner_ok_at is distinct from old.partner_ok_at and new.partner_ok_at is not null then new.partner_ok_at := coalesce(old.partner_ok_at, now()); end if;
  if new.pickup_driver_ok_at is distinct from old.pickup_driver_ok_at and new.pickup_driver_ok_at is not null then new.pickup_driver_ok_at := coalesce(old.pickup_driver_ok_at, now()); end if;
  if new.pickup_partner_ok_at is distinct from old.pickup_partner_ok_at and new.pickup_partner_ok_at is not null then new.pickup_partner_ok_at := coalesce(old.pickup_partner_ok_at, now()); end if;
  if new.driver_uid is not null and old.driver_uid is null and new.order_mode is distinct from 'pickup' and new.partner_ok_at is null then
    raise exception 'En attente de la confirmation du partenaire' using errcode = '42501';
  end if;
  if new.status = 'accepted' and new.order_mode is distinct from 'pickup' and new.pickup_driver_ok_at is not null and new.pickup_partner_ok_at is not null then
    new.status := 'on_way';
  end if;
  return new;
end $$;
drop trigger if exists z_zz_mo_flow on public.move_orders;
create trigger z_zz_mo_flow before update on public.move_orders for each row execute function public.z_zz_mo_flow();

/* Colonnes autorisées : le partenaire confirme et certifie, le chauffeur certifie */
do $$
declare d text;
begin
  select pg_get_functiondef('public.z_guard_orders'::regproc) into d;
  if d not like '%pickup_partner_ok_at%' then
    d := replace(d, 'allowed := allowed || array[''status'',''admin_note'',''updated_at''];', 'allowed := allowed || array[''status'',''admin_note'',''updated_at'',''partner_ok_at'',''pickup_partner_ok_at'',''accepted_at''];');
    d := replace(d, '''driver_updated_at'',''arrived_at'',''accepted_at''', '''driver_updated_at'',''arrived_at'',''accepted_at'',''pickup_driver_ok_at''');
    execute d;
  end if;
end $$;

/* Notifications du parcours */
create or replace function public.z_push_t_flow() returns trigger
language plpgsql security definer set search_path = public as $$
declare pu text;
begin
  if new.partner_id is null then return new; end if;
  if new.partner_ok_at is not null and (tg_op = 'INSERT' or old.partner_ok_at is null) then
    if new.client_uid is not null then
      perform public.z_pts_notify(array[new.client_uid], coalesce(new.partner_name, 'Magazen') || ' aksepte kòmand ou', case when new.order_mode = 'pickup' then 'Ou ka vin chèche l lè l pare.' else 'N ap chèche yon chofè pou pote l.' end, '/taxi');
    end if;
    if new.order_mode is distinct from 'pickup' then
      perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'ride_new', 'dedup', 'mo_drv:' || new.id));
    end if;
  end if;
  if tg_op = 'UPDATE' and new.driver_uid is not null and old.driver_uid is null then
    if new.client_uid is not null then perform public.z_pts_notify(array[new.client_uid], 'Yon chofè pran kòmand ou', 'Li ap al nan ' || coalesce(new.partner_name, 'magazen an') || '.', '/taxi'); end if;
    pu := public.z_partner_uid(new.partner_id);
    if pu is not null then perform public.z_pts_notify(array[pu], 'Chofè ap vini pran kòmand lan', coalesce(new.driver_name, 'Yon chofè') || ' ap vin pran kòmand lan.', '/taxi'); end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'on_way' and old.status = 'accepted' and new.client_uid is not null then
    perform public.z_pts_notify(array[new.client_uid], 'Kòmand ou nan men chofè a', 'Chofè a pran kòmand lan epi l ap vin jwenn ou. Swiv li sou kat la.', '/taxi');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists z_push_flow on public.move_orders;
create trigger z_push_flow after insert or update on public.move_orders for each row execute function public.z_push_t_flow();

/* « Patnè a pran demann ou » seulement pour les commandes à ramasser (pour livraison, 'accepted' = chauffeur) */
do $$
declare d text;
begin
  select pg_get_functiondef('public.z_push_t_mo'::regproc) into d;
  if d not like '%pickup%' then
    d := replace(d, 'when ''accepted'' then ''mo_accepted''', 'when ''accepted'' then case when NEW.order_mode = ''pickup'' then ''mo_accepted'' end');
    execute d;
  end if;
end $$;
