-- Zetwal — le pourcentage partenaire (partner_pct) est prélevé sur le paiement du partenaire (4 déc. 2026)
-- Le taux est figé dans la commande à l'insertion (commission.partner_pct) : une commande garde le taux de son jour. Plafond de sécurité 50 %.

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
  new.commission := jsonb_build_object('on', on_, 'pct', public.z_pct('markup_pct', 10), 'partner_pct', public.z_pct('partner_pct', 0), 'base_total', round(btot, 2), 'markup_total', round(mtot, 2), 'lines', arr);
  return new;
end $$;

create or replace function public.z_partner_claim(p_uid text, p_email text, p_partner uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; tot numeric := 0; keys jsonb := '[]'::jsonb; pts numeric; rate numeric := public.z_partner_rate();
begin
  for r in
    select o.id as oid, p.id as pid, (l ->> 'base')::numeric as base, coalesce(nullif(o.commission ->> 'partner_pct', '')::numeric, 0) as ppct
      from public.move_orders o
      cross join lateral jsonb_array_elements(coalesce(o.commission -> 'lines', '[]'::jsonb)) l
      join public.partners p on p.id = (l ->> 'partner_id')::uuid
     where (o.commission ->> 'on') = 'true' and o.status = 'done' and o.paid_with = 'pwen'
       and (p.owner_uid = p_uid or (p_email is not null and p_email <> '' and lower(p.owner_email) = lower(p_email)))
       and (p_partner is null or p.id = p_partner)
       and not exists (select 1 from public.partner_payouts x where x.order_id = o.id and x.partner_id = p.id)
  loop
    pts := round(r.base * (1 - least(greatest(r.ppct, 0), 50) / 100) / rate, 2);
    insert into public.partner_payouts(order_id, partner_id, base, points, status, claimed_by) values (r.oid, r.pid, r.base, pts, 'claimed', p_uid)
      on conflict do nothing;
    if found then tot := tot + pts; keys := keys || to_jsonb(r.oid::text || ':' || r.pid::text); end if;
  end loop;
  return jsonb_build_object('total', round(tot, 2), 'keys', keys);
end $$;

create or replace function public.partner_due() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rate numeric := public.z_partner_rate(); tot numeric := 0; n int := 0; paid numeric := 0;
begin
  if not public.z_authed() then return jsonb_build_object('points', 0, 'orders', 0, 'paid', 0); end if;
  select coalesce(sum(round((l ->> 'base')::numeric * (1 - least(greatest(coalesce(nullif(o.commission ->> 'partner_pct', '')::numeric, 0), 0), 50) / 100) / rate, 2)), 0), count(*) into tot, n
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
