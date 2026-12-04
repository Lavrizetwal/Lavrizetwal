/* ═══════════════════════════════════════════════════════════════════
   Zetwal — Rapports de 22 h (heure d'Haïti), rappels de colis (9 h et 17 h)
   · Chaque client actif reçoit son rapport (points, historique du jour, commandes, courses, colis à récupérer,
     mouvements de points en attente). Un partenaire reçoit ses rapports en tant qu'utilisateur ET en tant que partenaire.
   · Un partenaire ne voit jamais les rapports des clients. L'admin voit tous les rapports.
   · « Actif » = mouvement de points, commande ou course du jour ou en cours, colis gardé, action de points en attente.
   ═════════════════════════════════════════════════════════════════════ */

create table if not exists public.z_reports (
  id uuid primary key default gen_random_uuid(),
  uid text not null,
  role text not null check (role in ('user', 'partner')),
  partner_id uuid,
  day date not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create unique index if not exists z_reports_uk on public.z_reports (uid, role, day, coalesce(partner_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists z_reports_day on public.z_reports (day);
alter table public.z_reports enable row level security;
revoke all on public.z_reports from anon, authenticated;

create table if not exists public.z_runs (key text primary key, at timestamptz not null default now());
alter table public.z_runs enable row level security;
revoke all on public.z_runs from anon, authenticated;

/* nouvelle signature avec lien */
drop function if exists public.z_pts_notify(text[], text, text);
create or replace function public.z_pts_notify(p_uids text[], p_title text, p_body text, p_url text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u text[];
begin
  select array_agg(distinct x) into u from unnest(p_uids) x where x is not null and x <> '';
  if u is null then return; end if;
  perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'user_note', 'uids', to_jsonb(u), 'title', p_title, 'body', p_body, 'url', p_url));
end $$;
revoke all on function public.z_pts_notify(text[], text, text, text) from public, anon, authenticated;

/* ── Rapport « utilisateur » ── */
create or replace function public.z_report_user(p_uid text, p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := (p_day::timestamp at time zone 'America/Port-au-Prince'); t1 timestamptz := ((p_day + 1)::timestamp at time zone 'America/Port-au-Prince');
  bal numeric; din numeric; dout numeric; lines jsonb; ords jsonb; rds jsonb; pcs jsonb; pend jsonb; wts jsonb;
begin
  select balance_after into bal from public.z_points_ledger where uid = p_uid and balance_after is not null order by created_at desc limit 1;
  select coalesce(sum(delta) filter (where delta > 0), 0), coalesce(-sum(delta) filter (where delta < 0), 0) into din, dout
    from public.z_points_ledger where uid = p_uid and created_at >= t0 and created_at < t1 and coalesce(status, 'done') = 'done';
  select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'kind', kind, 'delta', delta, 'after', balance_after, 'reason', reason, 'note', note, 'with', counter_name) order by created_at), '[]'::jsonb)
    into lines from public.z_points_ledger where uid = p_uid and created_at >= t0 and created_at < t1 and coalesce(status, 'done') = 'done';
  select coalesce(jsonb_agg(jsonb_build_object('id', left(id::text, 8), 'partner', partner_name, 'total', total, 'status', status, 'at', created_at, 'paid_with', paid_with) order by created_at), '[]'::jsonb)
    into ords from public.move_orders where client_uid = p_uid and ((created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled'));
  select coalesce(jsonb_agg(jsonb_build_object('id', left(id::text, 8), 'from', split_part(coalesce(from_addr, ''), ',', 1), 'to', split_part(coalesce(to_addr, ''), ',', 1),
      'price', coalesce(price_final, price_estimated), 'status', status, 'at', created_at) order by created_at), '[]'::jsonb)
    into rds from public.rides where client_uid = p_uid and ((created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled'));
  select coalesce(jsonb_agg(jsonb_build_object('order', left(p.order_id::text, 8), 'partner', o.partner_name, 'days_left', greatest(0, ceil(extract(epoch from (p.expires_at - now())) / 86400))::int, 'expires_at', p.expires_at, 'status', p.status) order by p.expires_at), '[]'::jsonb)
    into pcs from public.z_parcels p join public.move_orders o on o.id = p.order_id where p.client_uid = p_uid and p.status in ('held', 'redelivery');
  select coalesce(jsonb_agg(jsonb_build_object('title', q.title, 'status', q.status, 'release_at', q.release_at,
      'delta', (select sum((m ->> 'delta')::numeric) from jsonb_array_elements(q.moves) m where m ->> 'uid' = p_uid)) order by q.created_at), '[]'::jsonb)
    into pend from public.z_pts_queue q
   where q.status in ('pending', 'approved', 'hold', 'running', 'insufficient') and exists (select 1 from jsonb_array_elements(q.moves) m where m ->> 'uid' = p_uid);
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'fee', fee, 'sec', sec, 'at', created_at, 'charged', charged) order by created_at), '[]'::jsonb)
    into wts from public.z_waits where client_uid = p_uid and created_at >= t0 and created_at < t1;
  return jsonb_build_object('day', p_day, 'balance', bal, 'in', din, 'out', dout, 'lines', lines, 'orders', ords, 'rides', rds, 'parcels', pcs, 'pending', pend, 'waits', wts);
end $$;
revoke all on function public.z_report_user(text, date) from public, anon, authenticated;

/* ── Rapport « partenaire » ── */
create or replace function public.z_report_partner(p_pid uuid, p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := (p_day::timestamp at time zone 'America/Port-au-Prince'); t1 timestamptz := ((p_day + 1)::timestamp at time zone 'America/Port-au-Prince');
  pn text; ords jsonb; sold numeric; cnt int; opn int; pcs jsonb; wds jsonb; items jsonb; ow text;
begin
  select name, owner_uid into pn, ow from public.partners where id = p_pid;
  select coalesce(jsonb_agg(jsonb_build_object('id', left(id::text, 8), 'client', split_part(coalesce(client_name, ''), ' ', 1), 'total', total, 'status', status, 'at', created_at) order by created_at), '[]'::jsonb)
    into ords from public.move_orders where partner_id = p_pid and ((created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled'));
  select count(*) filter (where created_at >= t0 and created_at < t1), count(*) filter (where status not in ('done', 'cancelled'))
    into cnt, opn from public.move_orders where partner_id = p_pid;
  select coalesce(sum(coalesce((commission ->> 'base_total')::numeric, subtotal)), 0) into sold
    from public.move_orders where partner_id = p_pid and status = 'done' and done_at >= t0 and done_at < t1;
  select coalesce(jsonb_agg(jsonb_build_object('order', left(p.order_id::text, 8), 'days_left', greatest(0, ceil(extract(epoch from (p.expires_at - now())) / 86400))::int, 'expires_at', p.expires_at) order by p.expires_at), '[]'::jsonb)
    into pcs from public.z_parcels p where p.partner_id = p_pid and p.status in ('held', 'redelivery');
  select coalesce(jsonb_agg(jsonb_build_object('amount', amount, 'method', method, 'status', status, 'pay_after', pay_after) order by requested_at), '[]'::jsonb)
    into wds from public.partner_withdrawals where partner_id = p_pid and (status = 'requested' or paid_at >= t0 and paid_at < t1);
  select jsonb_build_object('total', count(*), 'unavailable', count(*) filter (where available_at is not null and available_at > now())) into items
    from public.partner_items where partner_id = p_pid;
  return jsonb_build_object('day', p_day, 'partner', jsonb_build_object('id', p_pid, 'name', pn), 'received_today', cnt, 'open_orders', opn, 'sold_today', sold,
    'orders', ords, 'parcels', pcs, 'withdrawals', wds, 'items', items, 'rate_notice', public.z_rate_current(),
    'pending', coalesce((select jsonb_agg(jsonb_build_object('title', q.title, 'status', q.status, 'release_at', q.release_at,
        'delta', (select sum((m ->> 'delta')::numeric) from jsonb_array_elements(q.moves) m where m ->> 'uid' = ow)) order by q.created_at)
      from public.z_pts_queue q where q.status in ('pending', 'approved', 'hold', 'running', 'insufficient')
       and exists (select 1 from jsonb_array_elements(q.moves) m where m ->> 'uid' = ow)), '[]'::jsonb));
end $$;
revoke all on function public.z_report_partner(uuid, date) from public, anon, authenticated;

/* ── Génération du jour ── */
create or replace function public.z_reports_make(p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t0 timestamptz := (p_day::timestamp at time zone 'America/Port-au-Prince'); t1 timestamptz := ((p_day + 1)::timestamp at time zone 'America/Port-au-Prince');
  u text; pid uuid; nu int := 0; np int := 0; uids text[] := '{}'; po text[] := '{}';
begin
  for u in
    select distinct x from (
      select uid x from public.z_points_ledger where created_at >= t0 and created_at < t1
      union select client_uid from public.move_orders where (created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled')
      union select client_uid from public.rides where (created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled')
      union select client_uid from public.z_parcels where status in ('held', 'redelivery')
      union select m ->> 'uid' from public.z_pts_queue q, jsonb_array_elements(q.moves) m where q.status in ('pending', 'approved', 'hold', 'running', 'insufficient')
    ) s where x is not null and length(x) > 5
  loop
    insert into public.z_reports(uid, role, day, data) values (u, 'user', p_day, public.z_report_user(u, p_day)) on conflict do nothing;
    if found then nu := nu + 1; uids := uids || u; end if;
  end loop;
  for pid in
    select distinct x from (
      select partner_id x from public.move_orders where (created_at >= t0 and created_at < t1) or status not in ('done', 'cancelled')
      union select partner_id from public.z_parcels where status in ('held', 'redelivery')
      union select partner_id from public.partner_withdrawals where status = 'requested' or (paid_at >= t0 and paid_at < t1)
    ) s where x is not null
  loop
    begin
      select owner_uid into ow from public.partners where id = pid;
      if ow is null then continue; end if;
      insert into public.z_reports(uid, role, partner_id, day, data) values (ow, 'partner', pid, p_day, public.z_report_partner(pid, p_day)) on conflict do nothing;
      if found then np := np + 1; po := po || ow; end if;
    end;
  end loop;
  return jsonb_build_object('users', nu, 'partners', np, 'notify', to_jsonb(array(select distinct x from unnest(uids || po) x)));
end $$;
revoke all on function public.z_reports_make(date) from public, anon, authenticated;

/* ── Cron (toutes les heures à :02) : rapports à 22 h, rappels de colis à 9 h et 17 h (heure d'Haïti) ── */
create or replace function public.z_daily_tick() returns text
language plpgsql security definer set search_path = public as $$
declare loc timestamp := now() at time zone 'America/Port-au-Prince'; h int := extract(hour from loc); d date := loc::date; r jsonb; arr text[]; i int; out text := '';
  p record; k text;
begin
  if h >= 22 then
    k := 'report:' || d;
    insert into public.z_runs(key) values (k) on conflict do nothing;
    if found then
      r := public.z_reports_make(d);
      select array_agg(x) into arr from jsonb_array_elements_text(r -> 'notify') x;
      for i in 1..coalesce(array_length(arr, 1), 0) by 50 loop
        perform public.z_pts_notify(arr[i:i + 49], 'Rapò jou a pare', 'Gade rapò Zetwal ou pou jodi a : pwen, kòmand, kolis.', '/?zp=rapport');
      end loop;
      perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Rapports de 22 h prêts',
        'body', (r ->> 'users') || ' rapport(s) client et ' || (r ->> 'partners') || ' rapport(s) partenaire sont disponibles dans l''admin.', 'url', '/admin'));
      out := out || 'reports ';
    end if;
  end if;
  if h in (9, 17) then
    k := 'parcel:' || d || ':' || h;
    insert into public.z_runs(key) values (k) on conflict do nothing;
    if found then
      for p in select client_uid, count(*) n, min(expires_at) soon from public.z_parcels where status in ('held', 'redelivery') and expires_at > now() group by client_uid loop
        perform public.z_pts_notify(array[p.client_uid], 'Kolis ou a ap tann nan Zetwal 📦',
          case when p.n > 1 then p.n || ' kolis ap tann.' else 'Kolis ou a ap tann.' end || ' Rete ' || greatest(0, ceil(extract(epoch from (p.soon - now())) / 86400))::int || ' jou pou vin pran li, oswa kòmande yon taksi pou livre l.', '/taxi');
      end loop;
      out := out || 'parcels ';
    end if;
  end if;
  delete from public.z_runs where at < now() - interval '40 days';
  return out;
end $$;
revoke all on function public.z_daily_tick() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'daily_tick') then
    perform cron.schedule('daily_tick', '2 * * * *', 'select public.z_daily_tick()');
  end if;
end $$;

/* ── Lecture ── */
create or replace function public.report_mine(p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date; days jsonb;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select coalesce(jsonb_agg(day order by day desc), '[]'::jsonb) into days from (select distinct day from public.z_reports where uid = public.z_uid() order by day desc limit 14) x;
  d := coalesce(p_day, (select max(day) from public.z_reports where uid = public.z_uid()));
  if d is null then return jsonb_build_object('ok', true, 'days', days, 'day', null); end if;
  update public.z_reports set read_at = now() where uid = public.z_uid() and day = d and read_at is null;
  return jsonb_build_object('ok', true, 'days', days, 'day', d,
    'user', (select data from public.z_reports where uid = public.z_uid() and day = d and role = 'user'),
    'partners', coalesce((select jsonb_agg(data order by created_at) from public.z_reports where uid = public.z_uid() and day = d and role = 'partner'), '[]'::jsonb));
end $$;

create or replace function public.report_admin(p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date;
begin
  if not (public.is_admin() or public.z_staff(array['cashpay'])) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  d := coalesce(p_day, (select max(day) from public.z_reports));
  if d is null then return jsonb_build_object('ok', true, 'day', null); end if;
  return jsonb_build_object('ok', true, 'day', d,
    'days', coalesce((select jsonb_agg(day order by day desc) from (select distinct day from public.z_reports order by day desc limit 30) x), '[]'::jsonb),
    'totals', (select jsonb_build_object('users', count(*) filter (where role = 'user'), 'partners', count(*) filter (where role = 'partner'),
        'points_in', coalesce(sum((data ->> 'in')::numeric) filter (where role = 'user'), 0), 'points_out', coalesce(sum((data ->> 'out')::numeric) filter (where role = 'user'), 0),
        'sold', coalesce(sum((data ->> 'sold_today')::numeric) filter (where role = 'partner'), 0))
      from public.z_reports where day = d),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'uid', r.uid, 'role', r.role, 'who', coalesce((r.data -> 'partner' ->> 'name'),
        (select client_name from public.move_orders where client_uid = r.uid order by created_at desc limit 1), (select client_name from public.rides where client_uid = r.uid order by created_at desc limit 1), r.uid),
        'in', r.data -> 'in', 'out', r.data -> 'out', 'balance', r.data -> 'balance', 'orders', jsonb_array_length(coalesce(r.data -> 'orders', '[]'::jsonb)),
        'parcels', jsonb_array_length(coalesce(r.data -> 'parcels', '[]'::jsonb)), 'sold', r.data -> 'sold_today', 'read', r.read_at is not null) order by r.role, r.created_at)
      from public.z_reports r where r.day = d), '[]'::jsonb));
end $$;

create or replace function public.report_admin_get(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not (public.is_admin() or public.z_staff(array['cashpay'])) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into r from public.z_reports where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  return jsonb_build_object('ok', true, 'role', r.role, 'day', r.day, 'data', r.data);
end $$;

grant execute on function public.report_mine(date), public.report_admin(date), public.report_admin_get(uuid) to authenticated;
revoke execute on function public.report_mine(date), public.report_admin(date), public.report_admin_get(uuid) from anon;
