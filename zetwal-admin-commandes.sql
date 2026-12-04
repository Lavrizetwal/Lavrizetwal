-- Zetwal — actions admin sur une commande (confirmer / certifier à la place d'un partenaire) — 4 déc. 2026
create or replace function public.admin_order_act(p_order uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o public.move_orders;
begin
  if not (public.is_admin() or public.z_any_staff()) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into o from public.move_orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if o.status in ('done', 'cancelled') then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if p_action = 'confirm' then
    if o.partner_ok_at is not null then return jsonb_build_object('ok', false, 'error', 'already'); end if;
    update public.move_orders set partner_ok_at = now(),
      status = case when order_mode = 'pickup' and status = 'requested' then 'accepted' else status end,
      accepted_at = case when order_mode = 'pickup' and status = 'requested' then now() else accepted_at end where id = p_order;
  elsif p_action = 'handover' then
    if o.pickup_partner_ok_at is not null then return jsonb_build_object('ok', false, 'error', 'already'); end if;
    update public.move_orders set pickup_partner_ok_at = now() where id = p_order;
  else
    return jsonb_build_object('ok', false, 'error', 'action');
  end if;
  insert into public.z_order_log(order_id, event, snapshot, by_uid)
  select p_order, 'admin_' || p_action, jsonb_build_object('note', left(coalesce(p_note, ''), 300), 'status', status, 'partner_ok_at', partner_ok_at, 'pickup_partner_ok_at', pickup_partner_ok_at, 'by', 'admin'), public.z_uid()
  from public.move_orders where id = p_order;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.admin_order_act(uuid, text, text) to authenticated;
revoke execute on function public.admin_order_act(uuid, text, text) from anon;
