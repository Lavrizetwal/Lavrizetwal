-- Ofri jou a : le partenaire met UN article de son magasin à la une pendant 24 h (aucun changement de prix)
alter table public.partner_items add column if not exists spot_until timestamptz;

create or replace function public.partner_item_spot(p_item uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pid uuid; st text; av boolean;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select partner_id, status, available into pid, st, av from public.partner_items where id = p_item;
  if pid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not (public.z_staff(array['partners']) or pid in (select public.z_partner_ids())) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if coalesce(p_on, true) then
    if st is distinct from 'approved' or av is not true then
      return jsonb_build_object('ok', false, 'error', 'not_public');
    end if;
    update public.partner_items set spot_until = null where partner_id = pid and id <> p_item and spot_until is not null;
    update public.partner_items set spot_until = now() + interval '24 hours' where id = p_item;
    return jsonb_build_object('ok', true, 'until', now() + interval '24 hours');
  else
    update public.partner_items set spot_until = null where id = p_item;
    return jsonb_build_object('ok', true);
  end if;
end $$;
revoke all on function public.partner_item_spot(uuid, boolean) from public, anon;
grant execute on function public.partner_item_spot(uuid, boolean) to authenticated;
