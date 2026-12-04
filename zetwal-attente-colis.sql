/* ═══════════════════════════════════════════════════════════════════
   Zetwal — Attente du client + colis non récupéré (règles du 4 déc. 2026)
   · Minuteur d'attente côté serveur : 5 min gratuites après l'arrivée du chauffeur, puis
     10 G / min (1 G toutes les 6 s), plafond 10 min après l'arrivée (= 50 G max).
     Répartition : 3/10 chauffeur, 7/10 Zetwal. Mêmes règles pour les passagers de taxi.
   · Client absent (commande) : le chauffeur déclare « absent » après 10 min ; le colis reste 7 jours chez Zetwal.
       - il vient le chercher : il ne perd que le taxi déjà payé ;
       - il peut commander un autre taxi pour se faire livrer (parcel_redeliver) ;
       - passé 7 jours : le partenaire récupère son colis et gagne 2 % de son prix ;
         le client perd 5 % du prix affiché ; Zetwal garde le reste (ligne z_parcel_settle).
   · Le statut du colis est visible du client, du partenaire, du chauffeur et du staff.
   Les mouvements de points se font dans zpoints (hors dépôt) : ici on enregistre ce qui est dû.
   ═════════════════════════════════════════════════════════════════════ */

create table if not exists public.z_waits (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ride', 'order')),
  ref uuid not null,
  client_uid text,
  driver_uid text,
  partner_id uuid,
  arrived_at timestamptz not null,
  ended_at timestamptz not null default now(),
  sec int not null default 0,
  fee numeric not null default 0,
  driver_share numeric not null default 0,
  zetwal_share numeric not null default 0,
  end_reason text,
  charged boolean not null default false,
  charged_at timestamptz,
  charge_txn uuid,
  created_at timestamptz not null default now(),
  unique (kind, ref)
);
alter table public.z_waits enable row level security;
revoke all on public.z_waits from anon, authenticated;

create table if not exists public.z_parcels (
  order_id uuid primary key,
  client_uid text,
  partner_id uuid,
  driver_uid text,
  held_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  status text not null default 'held' check (status in ('held', 'collected', 'redelivery', 'expired')),
  redelivery_ride uuid,
  closed_at timestamptz,
  closed_by text
);
alter table public.z_parcels enable row level security;
revoke all on public.z_parcels from anon, authenticated;

create table if not exists public.z_parcel_settle (
  order_id uuid primary key,
  base numeric not null,
  shown numeric not null,
  client_loss numeric not null,
  client_refund numeric not null,
  partner_gain numeric not null,
  zetwal_gain numeric not null,
  status text not null default 'pending' check (status in ('pending', 'applied')),
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  applied_by text
);
alter table public.z_parcel_settle enable row level security;
revoke all on public.z_parcel_settle from anon, authenticated;

/* ── Calcul : 1 G toutes les 6 s après 5 min, plafond 10 min ── */
create or replace function public.z_wait_fee(p_sec numeric) returns numeric
language sql immutable as $$
  select floor(greatest(0, least(coalesce(p_sec, 0), 600) - 300) / 6)::numeric
$$;

/* ── L'heure d'arrivée est celle du serveur (le chauffeur ne peut pas la truquer) ── */
create or replace function public.z_wait_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'arrived' and old.status is distinct from 'arrived' then
    new.arrived_at := now();
  end if;
  return new;
end $$;

drop trigger if exists z_wait_stamp_t on public.rides;
create trigger z_wait_stamp_t before update of status on public.rides
  for each row execute function public.z_wait_stamp();
drop trigger if exists z_wait_stamp_t on public.move_orders;
create trigger z_wait_stamp_t before update of status on public.move_orders
  for each row execute function public.z_wait_stamp();

/* ── Fin de l'attente : enregistrement automatique quand le statut quitte « arrived » ── */
create or replace function public.z_wait_close() returns trigger
language plpgsql security definer set search_path = public as $$
declare s int; f numeric; k text; pid uuid;
begin
  if old.status = 'arrived' and new.status is distinct from 'arrived' and old.arrived_at is not null then
    s := greatest(0, floor(extract(epoch from (now() - old.arrived_at)))::int);
    f := public.z_wait_fee(s);
    k := case when tg_table_name = 'rides' then 'ride' else 'order' end;
    pid := nullif(to_jsonb(old) ->> 'partner_id', '')::uuid;
    if f > 0 or new.status = 'absent' then
      insert into public.z_waits(kind, ref, client_uid, driver_uid, partner_id, arrived_at, sec, fee, driver_share, zetwal_share, end_reason)
      values (k, old.id, old.client_uid, old.driver_uid, pid, old.arrived_at, least(s, 600), f, round(f * 0.3, 2), f - round(f * 0.3, 2), new.status)
      on conflict (kind, ref) do nothing;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists z_wait_close_t on public.rides;
create trigger z_wait_close_t after update of status on public.rides
  for each row execute function public.z_wait_close();
drop trigger if exists z_wait_close_t on public.move_orders;
create trigger z_wait_close_t after update of status on public.move_orders
  for each row execute function public.z_wait_close();

/* ── État du minuteur (client, chauffeur, partenaire de la commande, staff) ── */
create or replace function public.wait_state(p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; w record; ended timestamptz; s int; sc int; ok boolean;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if p_kind = 'ride' then
    select client_uid, driver_uid, null::uuid as partner_id, status, arrived_at, started_at, done_at into r from public.rides where id = p_id;
  elsif p_kind = 'order' then
    select client_uid, driver_uid, partner_id, status, arrived_at, started_at, done_at into r from public.move_orders where id = p_id;
  else return jsonb_build_object('ok', false, 'error', 'kind'); end if;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  ok := public.z_uid() in (r.client_uid, r.driver_uid) or public.is_admin() or public.z_any_staff()
        or (r.partner_id is not null and r.partner_id in (select public.z_partner_ids()));
  if not ok then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if r.arrived_at is null then return jsonb_build_object('ok', true, 'started', false, 'now', now()); end if;
  select * into w from public.z_waits where kind = p_kind and ref = p_id;
  if r.status = 'arrived' then ended := now();
  elsif w.id is not null then ended := w.ended_at;
  else ended := coalesce(r.started_at, r.done_at, r.arrived_at + interval '600 seconds'); end if;
  s := greatest(0, floor(extract(epoch from (ended - r.arrived_at)))::int);
  sc := least(s, 600);
  return jsonb_build_object('ok', true, 'started', true, 'now', now(), 'arrived_at', r.arrived_at,
    'running', r.status = 'arrived', 'status', r.status,
    'elapsed_sec', sc, 'free_left', greatest(0, 300 - sc), 'cap_left', greatest(0, 600 - s),
    'fee', public.z_wait_fee(s), 'rate_per_min', 10, 'free_sec', 300, 'cap_sec', 600,
    'can_declare_absent', r.status = 'arrived' and s >= 600 and public.z_uid() = r.driver_uid,
    'wait_id', w.id, 'charged', coalesce(w.charged, false));
end $$;

/* ── Le chauffeur déclare le client absent (après 10 min) ── */
create or replace function public.wait_mark_absent(p_kind text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; s int; f numeric;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if p_kind = 'order' then
    select client_uid, driver_uid, partner_id, status, arrived_at into r from public.move_orders where id = p_id for update;
  elsif p_kind = 'ride' then
    select client_uid, driver_uid, null::uuid as partner_id, status, arrived_at into r from public.rides where id = p_id for update;
  else return jsonb_build_object('ok', false, 'error', 'kind'); end if;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if r.driver_uid is distinct from public.z_uid() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if r.status <> 'arrived' or r.arrived_at is null then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  s := floor(extract(epoch from (now() - r.arrived_at)))::int;
  if s < 600 then return jsonb_build_object('ok', false, 'error', 'too_early', 'wait_sec', 600 - s); end if;
  if p_kind = 'order' then
    update public.move_orders set status = 'absent', updated_at = now() where id = p_id;   /* le déclencheur enregistre l'attente */
    insert into public.z_parcels(order_id, client_uid, partner_id, driver_uid)
    values (p_id, r.client_uid, r.partner_id, r.driver_uid) on conflict (order_id) do nothing;
  else
    f := public.z_wait_fee(s);
    insert into public.z_waits(kind, ref, client_uid, driver_uid, arrived_at, sec, fee, driver_share, zetwal_share, end_reason)
    values ('ride', p_id, r.client_uid, r.driver_uid, r.arrived_at, 600, f, round(f * 0.3, 2), f - round(f * 0.3, 2), 'absent')
    on conflict (kind, ref) do nothing;
  end if;
  return jsonb_build_object('ok', true);
end $$;

/* ── Frais d'attente dus par le client, et marquage après débit ── */
create or replace function public.wait_mine_due() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'ref', ref, 'fee', fee, 'sec', sec, 'at', ended_at) order by ended_at), '[]'::jsonb)
  from public.z_waits where client_uid = public.z_uid() and fee > 0 and not charged
$$;

create or replace function public.wait_charged(p_wait uuid, p_txn uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into w from public.z_waits where id = p_wait and client_uid = public.z_uid() for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if w.charged then return jsonb_build_object('ok', true, 'already', true); end if;
  if not exists (select 1 from public.points_ops o
                  where o.id = p_txn and o.uid = public.z_uid() and o.op = 'charge' and o.status = 'done'
                    and o.ref = 'attente' and o.amount = w.fee and o.created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'no_debit');
  end if;
  update public.z_waits set charged = true, charged_at = now(), charge_txn = p_txn where id = p_wait;
  return jsonb_build_object('ok', true);
end $$;

/* ── Statut du colis : client, partenaire, chauffeur, staff ── */
create or replace function public.parcel_status(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record; ok boolean; o record;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into p from public.z_parcels where order_id = p_order;
  if not found then return jsonb_build_object('ok', true, 'held', false); end if;
  ok := public.z_uid() in (p.client_uid, p.driver_uid) or public.is_admin() or public.z_any_staff()
        or (p.partner_id is not null and p.partner_id in (select public.z_partner_ids()));
  if not ok then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'held', p.status in ('held', 'redelivery'), 'status', p.status,
    'held_at', p.held_at, 'expires_at', p.expires_at,
    'days_left', greatest(0, ceil(extract(epoch from (p.expires_at - now())) / 86400))::int,
    'redelivery_ride', p.redelivery_ride);
end $$;

/* ── Colis du client connecté (écran « Kolis mwen » et rapport du soir) ── */
create or replace function public.parcel_mine() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('order_id', p.order_id, 'status', p.status, 'held_at', p.held_at,
           'expires_at', p.expires_at, 'days_left', greatest(0, ceil(extract(epoch from (p.expires_at - now())) / 86400))::int,
           'partner_name', o.partner_name, 'total', o.total) order by p.expires_at), '[]'::jsonb)
  from public.z_parcels p join public.move_orders o on o.id = p.order_id
  where p.client_uid = public.z_uid() and p.status in ('held', 'redelivery')
$$;

/* ── Le client récupère son colis (validé par le staff) ── */
create or replace function public.parcel_collect(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not (public.is_admin() or public.z_any_staff()) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into p from public.z_parcels where order_id = p_order for update;
  if not found or p.status not in ('held', 'redelivery') then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  update public.z_parcels set status = 'collected', closed_at = now(), closed_by = public.z_uid() where order_id = p_order;
  return jsonb_build_object('ok', true);
end $$;

/* ── Le client commande un autre taxi pour recevoir son colis ── */
create or replace function public.parcel_redeliver(p_order uuid, p_ride uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into p from public.z_parcels where order_id = p_order and client_uid = public.z_uid() for update;
  if not found or p.status <> 'held' or p.expires_at <= now() then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  if not exists (select 1 from public.rides where id = p_ride and client_uid = public.z_uid() and created_at > now() - interval '30 minutes') then
    return jsonb_build_object('ok', false, 'error', 'ride');
  end if;
  update public.z_parcels set status = 'redelivery', redelivery_ride = p_ride where order_id = p_order;
  return jsonb_build_object('ok', true);
end $$;

/* livraison faite → colis récupéré */
create or replace function public.z_parcel_ride_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    update public.z_parcels set status = 'collected', closed_at = now(), closed_by = 'livraison'
     where redelivery_ride = new.id and status = 'redelivery';
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.z_parcels set status = 'held', redelivery_ride = null where redelivery_ride = new.id and status = 'redelivery';
  end if;
  return new;
end $$;
drop trigger if exists z_parcel_ride_done_t on public.rides;
create trigger z_parcel_ride_done_t after update of status on public.rides
  for each row execute function public.z_parcel_ride_done();

/* ── Expiration après 7 jours (cron horaire) ── */
create or replace function public.z_parcel_expire() returns integer
language plpgsql security definer set search_path = public as $$
declare p record; o record; b numeric; sh numeric; cl numeric; n int := 0;
begin
  for p in select * from public.z_parcels where status in ('held', 'redelivery') and expires_at <= now() for update skip locked loop
    select subtotal, commission into o from public.move_orders where id = p.order_id;
    b := coalesce((o.commission ->> 'base_total')::numeric, o.subtotal, 0);
    sh := coalesce(b + (o.commission ->> 'markup_total')::numeric, o.subtotal, 0);
    cl := round(sh * 0.05, 2);
    insert into public.z_parcel_settle(order_id, base, shown, client_loss, client_refund, partner_gain, zetwal_gain)
    values (p.order_id, b, sh, cl, sh - cl, round(b * 0.02, 2), cl - round(b * 0.02, 2)) on conflict do nothing;
    update public.z_parcels set status = 'expired', closed_at = now(), closed_by = 'auto' where order_id = p.order_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.z_parcel_expire() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'parcel_expire') then
    perform cron.schedule('parcel_expire', '7 * * * *', 'select public.z_parcel_expire()');
  end if;
end $$;

/* ── Admin : colis, attentes, règlements ── */
create or replace function public.parcel_admin_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.z_any_staff()) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true,
    'parcels', coalesce((select jsonb_agg(jsonb_build_object('order_id', p.order_id, 'status', p.status, 'held_at', p.held_at,
        'expires_at', p.expires_at, 'client_name', o.client_name, 'client_phone', o.client_phone, 'partner_name', o.partner_name,
        'total', o.total, 'driver_name', o.driver_name, 's_status', s.status, 'client_loss', s.client_loss, 'partner_gain', s.partner_gain, 'zetwal_gain', s.zetwal_gain, 'client_refund', s.client_refund)
        order by p.held_at desc)
      from public.z_parcels p join public.move_orders o on o.id = p.order_id left join public.z_parcel_settle s on s.order_id = p.order_id), '[]'::jsonb),
    'waits', coalesce((select jsonb_agg(to_jsonb(w) - 'charge_txn' order by w.created_at desc) from (select * from public.z_waits order by created_at desc limit 100) w), '[]'::jsonb));
end $$;

create or replace function public.parcel_settle_apply(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_admin() or public.z_staff(array['cashpay'])) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  update public.z_parcel_settle set status = 'applied', applied_at = now(), applied_by = public.z_uid() where order_id = p_order and status = 'pending';
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0);
end $$;

grant execute on function public.wait_state(text, uuid), public.wait_mark_absent(text, uuid), public.wait_mine_due(),
  public.wait_charged(uuid, uuid), public.parcel_status(uuid), public.parcel_mine(), public.parcel_collect(uuid),
  public.parcel_redeliver(uuid, uuid), public.parcel_admin_list(), public.parcel_settle_apply(uuid) to authenticated;
revoke execute on function public.wait_state(text, uuid), public.wait_mark_absent(text, uuid), public.wait_mine_due(),
  public.wait_charged(uuid, uuid), public.parcel_status(uuid), public.parcel_mine(), public.parcel_collect(uuid),
  public.parcel_redeliver(uuid, uuid), public.parcel_admin_list(), public.parcel_settle_apply(uuid) from anon;
