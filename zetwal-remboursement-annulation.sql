-- Zetwal — remboursement des points d'une commande annulée (4 déc. 2026)
-- Avant : une commande payée en points puis annulée (refus ou annulation du partenaire, annulation admin) ne rendait AUCUN point au client
-- (le remboursement automatique n'existait que pour l'échec d'enregistrement de la commande).
-- Maintenant : le client récupère ses points via la file « Points à autoriser » (exécution auto après 24 h, parties informées d'un délai de 48 h).
-- Le chauffeur déjà assigné garde sa course (points payés − prix des articles) ; sans chauffeur, tout est rendu au client.
-- La compensation du partenaire (course + 1 %) reste un mouvement séparé (zetwal-annulation-partenaire.sql).

create or replace function public.z_mo_refund_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
declare rate numeric; pts numeric; items_part numeric; course numeric := 0; refund numeric; mv jsonb; tell jsonb; pname text;
begin
  if new.status <> 'cancelled' or old.status in ('cancelled', 'done') then return new; end if;
  if new.paid_with is distinct from 'pwen' or coalesce(new.points_used, 0) <= 0 or new.client_uid is null then return new; end if;
  begin rate := nullif(public.z_cfg('move_points_rate', '1'), '')::numeric; exception when others then rate := 1; end;
  if rate is null or rate <= 0 then rate := 1; end if;
  pts := round(new.points_used, 2);
  if new.driver_uid is not null then
    items_part := least(pts, round(coalesce(new.subtotal, 0) / rate, 2));
    course := greatest(0, round(pts - items_part, 2));
  end if;
  refund := round(pts - course, 2);
  if refund <= 0 then return new; end if;
  pname := coalesce(new.partner_name, '');
  mv := jsonb_build_array(jsonb_build_object('uid', new.client_uid, 'delta', refund, 'kind', 'order_refund', 'reason', 'Ranbousman kòmand anile', 'note', 'Kòmand #' || left(new.id::text, 8), 'cname', coalesce(nullif(pname, ''), 'Zetwal')));
  tell := jsonb_build_array(jsonb_build_object('uid', new.client_uid, 'title', 'Kòmand ou anile', 'body', 'Ou pral resevwa ' || refund || ' G tounen nan 48 è maksimòm.'));
  if course > 0 then
    mv := mv || jsonb_build_object('uid', new.driver_uid, 'delta', course, 'kind', 'order_course', 'reason', 'Kous kòmand anile', 'note', 'Kòmand #' || left(new.id::text, 8) || ' : chofè a kenbe kous la', 'cname', 'Zetwal');
    tell := tell || jsonb_build_object('uid', new.driver_uid, 'title', 'Kòmand anile : ou kenbe kous la', 'body', 'Ou pral resevwa ' || course || ' G nan 48 è maksimòm.');
  end if;
  perform public.z_pts_enqueue('order_refund', 'order', new.id,
    'Commande annulée (' || pname || ') : client +' || refund || ' G' || case when course > 0 then ', chauffeur +' || course || ' G (course gardée)' else '' end, mv, tell);
  return new;
end $$;
revoke all on function public.z_mo_refund_cancel() from public, anon, authenticated;

drop trigger if exists z_mo_refund_cancel on public.move_orders;
create trigger z_mo_refund_cancel after update of status on public.move_orders
  for each row when (new.status = 'cancelled' and old.status is distinct from 'cancelled') execute function public.z_mo_refund_cancel();
