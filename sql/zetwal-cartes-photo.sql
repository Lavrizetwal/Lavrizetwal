-- Cartes : photo personnelle du client (supplément payant, validation admin)
alter table public.z_cards
  add column if not exists photo_status text not null default 'none',
  add column if not exists photo_path text,
  add column if not exists photo_paid boolean not null default false,
  add column if not exists photo_txn uuid,
  add column if not exists photo_price numeric,
  add column if not exists photo_note text,
  add column if not exists photo_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'z_cards_photo_status_chk') then
    alter table public.z_cards add constraint z_cards_photo_status_chk check (photo_status in ('none','pending','approved','rejected'));
  end if;
end $$;
create unique index if not exists z_cards_photo_txn_uq on public.z_cards(photo_txn) where photo_txn is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-photos', 'card-photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "zt kphoto depot" on storage.objects;
create policy "zt kphoto depot" on storage.objects for insert
  with check (bucket_id = 'card-photos' and public.z_authed() and (storage.foldername(name))[1] = public.z_uid());
drop policy if exists "zt kphoto lecture" on storage.objects;
create policy "zt kphoto lecture" on storage.objects for select
  using (bucket_id = 'card-photos' and (public.is_admin() or (public.z_authed() and (storage.foldername(name))[1] = public.z_uid())));
drop policy if exists "zt kphoto suppr" on storage.objects;
create policy "zt kphoto suppr" on storage.objects for delete
  using (bucket_id = 'card-photos' and (public.is_admin() or (public.z_authed() and (storage.foldername(name))[1] = public.z_uid())));

create or replace function public.card_photo_submit(p_txn uuid, p_path text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me text := public.z_uid(); c public.z_cards; v_price numeric; rate numeric; pts numeric; need boolean;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if p_path is null or length(p_path) > 200 or p_path not like me || '/%' or p_path like '%..%' then return jsonb_build_object('ok', false, 'error', 'path'); end if;
  select * into c from public.z_cards z where z.uid = me and z.status = 'active' and z.expires_at > now() order by z.created_at desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'nocard'); end if;
  if c.print_status in ('requested','ready') then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  v_price := public.z_cfg('card_photo_price', '500')::numeric;
  need := c.photo_status in ('none','approved');
  if need then
    if p_txn is not null and p_txn is not distinct from c.photo_txn then return jsonb_build_object('ok', false, 'error', 'duplicate'); end if;
    rate := coalesce(nullif(public.z_cfg('move_points_rate','1'),'')::numeric, 1); if rate <= 0 then rate := 1; end if;
    pts := round(v_price / rate, 2);
    if p_txn is null or not exists (select 1 from public.points_ops o where o.id = p_txn and o.uid = me and o.op = 'charge' and o.status = 'done'
                   and o.ref = 'carte-photo' and o.amount = pts and o.created_at > now() - interval '10 minutes') then
      return jsonb_build_object('ok', false, 'error', 'no_debit');
    end if;
  end if;
  begin
    update public.z_cards z set photo_status = 'pending', photo_path = p_path, photo_paid = true,
           photo_txn = case when need then p_txn else z.photo_txn end, photo_price = case when need then v_price else z.photo_price end,
           photo_note = null, photo_at = now(), updated_at = now() where z.id = c.id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'duplicate');
  end;
  return jsonb_build_object('ok', true, 'paid', need);
end $$;
grant execute on function public.card_photo_submit(uuid, text) to anon, authenticated;

create or replace function public.card_photo_remove()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me text := public.z_uid(); n int;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  update public.z_cards set photo_status = 'none', photo_path = null, photo_paid = false, photo_note = null, updated_at = now()
   where uid = me and status = 'active' and print_status not in ('requested','ready') and photo_status <> 'none';
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.card_photo_remove() to anon, authenticated;

create or replace function public.card_admin_photo(p_id uuid, p_ok boolean, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare cu text; ct text; nm text; note text := left(btrim(coalesce(p_note, '')), 200); n int;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'admin'); end if;
  if not p_ok and length(note) < 3 then return jsonb_build_object('ok', false, 'error', 'note'); end if;
  update public.z_cards set photo_status = case when p_ok then 'approved' else 'rejected' end, photo_note = case when p_ok then null else note end, updated_at = now()
   where id = p_id and photo_status = 'pending' returning uid, tier into cu, ct;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  nm := public.z_cfg('card_' || ct || '_name', initcap(ct));
  if p_ok then
    perform public.z_pts_notify(array[cu], 'Foto kat ou apwouve', 'Foto ou a apwouve. Kat ' || nm || ' ou a gen foto ou kounye a.', '/shop.html?kat=1');
  else
    perform public.z_pts_notify(array[cu], 'Foto kat ou pa apwouve', 'Foto a pa pase : ' || note || '. Ou ka voye yon lòt gratis.', '/shop.html?kat=1');
  end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.card_admin_photo(uuid, boolean, text) to anon, authenticated;

create or replace function public.card_info()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare t text; arr jsonb := '[]'::jsonb;
begin
  foreach t in array array['polaris','vega','sirius'] loop
    arr := arr || jsonb_build_array(jsonb_build_object(
      'id', t, 'name', public.z_cfg('card_' || t || '_name', initcap(t)),
      'price', public.z_cfg('card_' || t || '_price', '0')::numeric, 'pct', public.z_cfg('card_' || t || '_pct', '0')::numeric));
  end loop;
  return jsonb_build_object('open', public.z_cfg('card_open','0') = '1', 'cap', public.z_cfg('card_cap_pct','5')::numeric,
    'months', public.z_cfg('card_months','12')::int, 'print_price', public.z_cfg('card_print_price','750')::numeric,
    'print_replace_price', public.z_cfg('card_print_replace_price','300')::numeric,
    'photo_price', public.z_cfg('card_photo_price','500')::numeric,
    'rate', coalesce(nullif(public.z_cfg('move_points_rate','1'),'')::numeric, 1), 'tiers', arr);
end $$;

create or replace function public.card_mine()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me text := public.z_uid(); c public.z_cards; sav numeric := 0; n int := 0; sw numeric := 0; nm text;
begin
  if me is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  select * into c from public.z_cards where uid = me and status in ('active','suspended') and expires_at > now() order by created_at desc limit 1;
  select coalesce(sum(card_discount), 0), count(*), coalesce(sum(card_discount) filter (where created_at > now() - interval '7 days'), 0) into sav, n, sw
    from public.move_orders where client_uid = me and status <> 'cancelled' and card_discount > 0;
  if c.id is null then
    return jsonb_build_object('ok', true, 'card', null, 'savings', sav, 'orders', n, 'savings_week', sw);
  end if;
  nm := public.z_cfg('card_' || c.tier || '_name', initcap(c.tier));
  return jsonb_build_object('ok', true, 'savings', sav, 'orders', n, 'savings_week', sw, 'card', jsonb_build_object(
    'id', c.id, 'tier', c.tier, 'name', nm, 'design', c.design, 'color', c.color, 'number', c.number, 'holder', c.holder,
    'pct', c.pct, 'applied_pct', least(c.pct, coalesce(nullif(public.z_cfg('card_cap_pct','5'),'')::numeric, 5)),
    'status', c.status, 'starts_at', c.starts_at, 'expires_at', c.expires_at,
    'print_status', c.print_status, 'print_price', c.print_price,
    'photo_status', c.photo_status, 'photo_path', c.photo_path, 'photo_paid', c.photo_paid, 'photo_note', c.photo_note));
end $$;

create or replace function public.card_admin_stats()
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare sold jsonb; disc numeric; dn int; pend int; pph int; rows jsonb;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'admin'); end if;
  select coalesce(jsonb_object_agg(tier, jsonb_build_object('n', n, 'g', g)), '{}'::jsonb) into sold
    from (select tier, count(*) n, sum(price) g from public.z_cards group by tier) s;
  select coalesce(sum(card_discount), 0), count(*) into disc, dn from public.move_orders where status <> 'cancelled' and card_discount > 0;
  select count(*) into pend from public.z_cards where print_status in ('requested','ready');
  select count(*) into pph from public.z_cards where photo_status = 'pending';
  select coalesce(jsonb_agg(to_jsonb(x) order by (x.photo_status = 'pending') desc, x.created_at desc), '[]'::jsonb) into rows from (
    select id, email, holder, tier, design, color, number, pct, price, status, expires_at, print_status, print_price, print_name, print_phone, print_where, print_requested_at, created_at,
           photo_status, photo_path, photo_price, photo_note, photo_at
      from public.z_cards order by created_at desc limit 200) x;
  return jsonb_build_object('ok', true, 'sold', sold, 'discount_total', disc, 'discount_orders', dn, 'print_pending', pend, 'photo_pending', pph, 'rows', rows);
end $$;
