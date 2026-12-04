-- Zetwal — annulation d'une commande par le partenaire après acceptation (règle du 4 déc. 2026)
-- Le partenaire perd le prix de la course + 2 % de SON prix ; le client reçoit la course + 1 % du prix AFFICHÉ ; Zetwal garde le reste.
-- Le chauffeur est payé pour sa course quoi qu'il arrive (aucun mouvement le concernant ici).
-- Les mouvements passent par la file « points à autoriser » (exécution auto après 24 h, parties informées d'un délai de 48 h).
-- Pas de pénalité : refus avant acceptation, annulation par le client, annulation par le staff/admin.

create or replace function public.z_mo_partner_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
declare ow text; c numeric; base numeric; shown numeric; loss numeric; gain numeric; zet numeric; rate numeric; pname text;
begin
  if not (new.status = 'cancelled' and old.status in ('accepted', 'picked')) then return new; end if;
  if new.partner_id is null or new.client_uid is null then return new; end if;
  if public.z_any_staff() or public.is_admin() then return new; end if;
  if not (public.z_authed() and new.partner_id in (select public.z_partner_ids())) then return new; end if;   -- seulement le partenaire lui-même
  if public.z_uid() = new.client_uid then return new; end if;
  select owner_uid, name into ow, pname from public.partners where id = new.partner_id;
  if ow is null then return new; end if;
  begin rate := nullif(public.z_cfg('move_points_rate', '1'), '')::numeric; exception when others then rate := 1; end;
  if rate is null or rate <= 0 then rate := 1; end if;
  c := coalesce(new.delivery_fee, 0) / rate;
  shown := coalesce(new.subtotal, 0) / rate;
  base := coalesce(nullif((new.commission ->> 'base_total'), '')::numeric, new.subtotal, 0) / rate;
  loss := round(c + 0.02 * base, 2);
  gain := round(c + 0.01 * shown, 2);
  if loss <= 0 and gain <= 0 then return new; end if;
  zet := loss - gain;
  perform public.z_pts_enqueue('partner_cancel', 'order', new.id,
    'Annulation par le partenaire ' || coalesce(pname, '') || ' : le partenaire perd ' || loss || ' G, le client reçoit ' || gain || ' G, Zetwal ' || zet || ' G (le chauffeur garde sa course)',
    jsonb_build_array(
      jsonb_build_object('uid', ow, 'delta', -loss, 'kind', 'cancel_fee', 'reason', 'Anilasyon kòmand', 'note', 'Kòmand #' || left(new.id::text, 8) || ' : kous + 2 % pri ou a', 'cname', 'Zetwal'),
      jsonb_build_object('uid', new.client_uid, 'delta', gain, 'kind', 'cancel_comp', 'reason', 'Konpansasyon anilasyon', 'note', 'Kòmand #' || left(new.id::text, 8) || ' : kous + 1 % pri ou te wè a', 'cname', coalesce(pname, 'Zetwal'))),
    jsonb_build_array(
      jsonb_build_object('uid', ow, 'title', 'Anilasyon kòmand : ' || loss || ' G', 'body', 'Ou pèdi pri kous la + 2 % pri ou a. Retire nan kont ou nan 48 è maksimòm.'),
      jsonb_build_object('uid', new.client_uid, 'title', 'Kòmand ou anile pa patnè a', 'body', 'Ou pral resevwa ' || gain || ' G konpansasyon nan 48 è maksimòm (kous la + 1 %).')));
  return new;
end $$;
revoke all on function public.z_mo_partner_cancel() from public, anon, authenticated;

drop trigger if exists z_mo_partner_cancel on public.move_orders;
create trigger z_mo_partner_cancel after update of status on public.move_orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled') execute function public.z_mo_partner_cancel();
