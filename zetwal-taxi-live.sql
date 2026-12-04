-- ============ TAXI LIVE : dispatch aux plus proches, ETA, suivi en direct, vue admin ============
alter table public.rides add column if not exists eta_pickup_min int;
alter table public.rides add column if not exists eta_pickup_km numeric;
alter table public.rides add column if not exists eta_set_at timestamptz;

create table if not exists public.taxi_cfg(k text primary key, v text not null, updated_at timestamptz not null default now());
alter table public.taxi_cfg enable row level security;
insert into public.taxi_cfg(k,v) values
  ('speed_kmh','25'),('road_factor','1.35'),('client_margin_min','2'),
  ('wave_size','3'),('wave_secs','40'),('loc_fresh_secs','180'),('open_all_secs','240')
on conflict (k) do nothing;

create table if not exists public.driver_presence(
  driver_uid text primary key, lat double precision not null, lng double precision not null,
  online boolean not null default true, updated_at timestamptz not null default now());
alter table public.driver_presence enable row level security;

create table if not exists public.ride_offers(
  ride_id uuid not null references public.rides(id) on delete cascade,
  driver_uid text not null, rank int not null, dist_km numeric,
  visible_at timestamptz not null, notified_at timestamptz,
  primary key (ride_id, driver_uid));
create index if not exists ride_offers_drv_idx on public.ride_offers(driver_uid);
alter table public.ride_offers enable row level security;

create or replace function public.taxi_cfgn(p_k text, p_d numeric) returns numeric language sql stable security definer set search_path=public as $$
  select coalesce((select v::numeric from public.taxi_cfg where k = p_k), p_d) $$;

create or replace function public.z_hav_km(a1 double precision, o1 double precision, a2 double precision, o2 double precision) returns double precision
language sql immutable as $$
  select 12742 * asin(least(1, sqrt(power(sin(radians(a2 - a1) / 2), 2) + cos(radians(a1)) * cos(radians(a2)) * power(sin(radians(o2 - o1) / 2), 2)))) $$;

-- minutes réelles à partir d'une distance à vol d'oiseau
create or replace function public.taxi_real_min(p_km double precision) returns int language sql stable security definer set search_path=public as $$
  select greatest(1, ceil(p_km * public.taxi_cfgn('road_factor', 1.35) / greatest(public.taxi_cfgn('speed_kmh', 25), 5) * 60))::int $$;

-- position du chauffeur (en ligne) ---------------------------------------------------------------
create or replace function public.taxi_presence(p_online boolean, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  if not public.z_is_driver() then return jsonb_build_object('ok', false, 'error', 'not_driver'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'error', 'bad_pos'); end if;
  insert into public.driver_presence(driver_uid, lat, lng, online, updated_at) values (public.z_uid(), p_lat, p_lng, coalesce(p_online, true), now())
  on conflict (driver_uid) do update set lat = excluded.lat, lng = excluded.lng, online = excluded.online, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.taxi_offline() returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.z_is_driver() then return jsonb_build_object('ok', false); end if;
  update public.driver_presence set online = false, updated_at = now() where driver_uid = public.z_uid();
  return jsonb_build_object('ok', true);
end $$;

-- position pendant une course (toutes les quelques secondes) ----------------------------------------
create or replace function public.taxi_ping(p_ride uuid, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rides;
begin
  if not public.z_is_driver() then return jsonb_build_object('ok', false, 'error', 'not_driver'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'error', 'bad_pos'); end if;
  select * into r from public.rides where id = p_ride and driver_uid = public.z_uid() and status in ('accepted','on_way','arrived','picked');
  if not found then return jsonb_build_object('ok', false, 'error', 'no_ride'); end if;
  if r.driver_updated_at is not null and r.driver_updated_at > now() - interval '2 seconds' then return jsonb_build_object('ok', true, 'skipped', true); end if;
  update public.rides set driver_lat = p_lat, driver_lng = p_lng, driver_updated_at = now() where id = p_ride;
  insert into public.driver_presence(driver_uid, lat, lng, online, updated_at) values (public.z_uid(), p_lat, p_lng, true, now())
  on conflict (driver_uid) do update set lat = excluded.lat, lng = excluded.lng, online = true, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- offres : qui voit la demande, et à quel moment (les plus proches d'abord) ------------------------
create or replace function public.taxi_make_offers() returns trigger language plpgsql security definer set search_path=public as $$
declare w int := public.taxi_cfgn('wave_size', 3)::int; ws int := public.taxi_cfgn('wave_secs', 40)::int;
        fresh int := public.taxi_cfgn('loc_fresh_secs', 180)::int; late int := public.taxi_cfgn('open_all_secs', 240)::int;
begin
  if NEW.status <> 'requested' then return NEW; end if;
  with c as (
    select x.uid,
           case when p.driver_uid is not null and NEW.from_lat is not null then public.z_hav_km(p.lat, p.lng, NEW.from_lat, NEW.from_lng) end as dist,
           (p.driver_uid is not null and NEW.from_lat is not null) as has
      from (select distinct coalesce(d.user_uid, (select c2.uid from public.z_contacts c2 where lower(c2.email) = lower(d.email) limit 1)) as uid
              from public.drivers d where d.active) x
      left join public.driver_presence p on p.driver_uid = x.uid and p.online and p.updated_at > now() - make_interval(secs => fresh)
     where x.uid is not null and not coalesce(public.taxi_banned(x.uid, 'driver'), false)),
  r as (
    select uid, dist, has, row_number() over (order by has desc, dist nulls last, uid) as rk, count(*) filter (where has) over () as nf from c)
  insert into public.ride_offers(ride_id, driver_uid, rank, dist_km, visible_at)
  select NEW.id, uid, rk, round(dist::numeric, 2),
         case when nf = 0 then NEW.created_at
              when has then NEW.created_at + make_interval(secs => (((rk - 1) / w) * ws)::double precision)
              else NEW.created_at + make_interval(secs => late::double precision) end
    from r
  on conflict do nothing;
  perform public.taxi_notify_offers(NEW.id);
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_taxi_offers on public.rides;
create trigger z_taxi_offers after insert on public.rides for each row execute function public.taxi_make_offers();

create or replace function public.taxi_notify_offers(p_ride uuid) returns void language plpgsql security definer set search_path=public as $$
declare u text[];
begin
  select array_agg(driver_uid) into u from public.ride_offers where ride_id = p_ride and notified_at is null and visible_at <= now();
  if u is null then return; end if;
  update public.ride_offers set notified_at = now() where ride_id = p_ride and driver_uid = any(u) and notified_at is null;
  perform public.z_push_fire(jsonb_build_object('op','event','ev','ride_new','uids', to_jsonb(u), 'dedup', 'ride_new:' || p_ride || ':' || extract(epoch from clock_timestamp())::bigint));
exception when others then null; end $$;

create or replace function public.taxi_dispatch_tick() returns void language plpgsql security definer set search_path=public as $$
declare r record;
begin
  for r in select distinct o.ride_id from public.ride_offers o join public.rides x on x.id = o.ride_id
            where x.status = 'requested' and x.driver_uid is null and x.created_at > now() - interval '15 minutes'
              and o.notified_at is null and o.visible_at <= now() loop
    perform public.taxi_notify_offers(r.ride_id);
  end loop;
end $$;

-- la demande n'est plus envoyée à tous les chauffeurs d'un coup : les offres s'en chargent
create or replace function public.z_push_t_rides() returns trigger language plpgsql security definer set search_path=public as $$
declare e text;
begin
  if TG_OP = 'INSERT' then return NEW; end if;
  if NEW.status is distinct from OLD.status then
    e := case NEW.status when 'accepted' then 'ride_accepted' when 'arrived' then 'ride_arrived' when 'done' then 'ride_done' when 'cancelled' then 'ride_cancelled' end;
    if e is not null then
      perform public.z_push_fire(jsonb_build_object('op','event','ev',e,'uid', case when e = 'ride_cancelled' then NEW.driver_uid else NEW.client_uid end,
        'email', case when e = 'ride_cancelled' then null else NEW.client_email end,'dedup','ride:'||NEW.id||':'||NEW.status));
    end if;
  end if;
  return NEW;
exception when others then return NEW; end $$;

-- visibilité : un chauffeur voit une demande quand son tour est venu ---------------------------------
create or replace function public.ride_open_to_me(p_ride uuid, p_created timestamptz) returns boolean
language sql stable security definer set search_path=public as $$
  select public.z_is_driver() and (
    not exists (select 1 from public.ride_offers o where o.ride_id = p_ride)
    or exists (select 1 from public.ride_offers o where o.ride_id = p_ride and o.driver_uid = public.z_uid() and o.visible_at <= now())
    or p_created < now() - make_interval(secs => public.taxi_cfgn('open_all_secs', 240)::int + 60)
  ) $$;

drop policy if exists zs_rides_read on public.rides;
create policy zs_rides_read on public.rides for select using (
  z_staff(array['move','analytics'])
  or (z_authed() and (client_uid = z_uid() or lower(client_email) = z_email()))
  or (z_is_driver() and (driver_uid = z_uid() or (status = 'requested' and driver_uid is null and ride_open_to_me(id, created_at)))));
drop policy if exists zs_rides_upd on public.rides;
create policy zs_rides_upd on public.rides for update using (
  z_staff(array['move'])
  or (z_authed() and (client_uid = z_uid() or lower(client_email) = z_email()))
  or (z_is_driver() and (driver_uid = z_uid() or (status = 'requested' and driver_uid is null and ride_open_to_me(id, created_at)))))
  with check (true);

-- ETA réelle à l'acceptation (la marge client n'est jamais stockée) ------------------------------------
create or replace function public.taxi_eta_on_accept() returns trigger language plpgsql security definer set search_path=public as $$
declare dl double precision; dg double precision; km double precision;
begin
  if NEW.status = 'accepted' and OLD.status = 'requested' and NEW.driver_uid is not null and NEW.from_lat is not null then
    select lat, lng into dl, dg from public.driver_presence where driver_uid = NEW.driver_uid and updated_at > now() - interval '10 minutes';
    if dl is not null then
      km := public.z_hav_km(dl, dg, NEW.from_lat, NEW.from_lng);
      NEW.eta_pickup_km := round((km * public.taxi_cfgn('road_factor', 1.35))::numeric, 1);
      NEW.eta_pickup_min := public.taxi_real_min(km);
      NEW.eta_set_at := now();
      if NEW.driver_lat is null then NEW.driver_lat := dl; NEW.driver_lng := dg; NEW.driver_updated_at := now(); end if;
    end if;
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_taxi_eta on public.rides;
create trigger z_taxi_eta before update on public.rides for each row execute function public.taxi_eta_on_accept();

-- vue en direct d'une course, selon le rôle ---------------------------------------------------------------
create or replace function public.taxi_live(p_ride uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r public.rides; who text; km double precision; rmin int; marg int := public.taxi_cfgn('client_margin_min', 2)::int; phase text; tlat double precision; tlng double precision;
begin
  select * into r from public.rides where id = p_ride;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if public.z_staff(array['move','analytics']) then who := 'admin';
  elsif public.z_authed() and r.driver_uid = public.z_uid() then who := 'driver';
  elsif public.z_authed() and (r.client_uid = public.z_uid() or lower(r.client_email) = public.z_email()) then who := 'client';
  else return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  phase := case when r.status in ('accepted','on_way') then 'pickup' when r.status = 'arrived' then 'wait' when r.status = 'picked' then 'trip' else 'none' end;
  if phase = 'pickup' then tlat := r.from_lat; tlng := r.from_lng; elsif phase = 'trip' then tlat := r.to_lat; tlng := r.to_lng; end if;
  if phase in ('pickup','trip') and r.driver_lat is not null and tlat is not null then
    km := public.z_hav_km(r.driver_lat, r.driver_lng, tlat, tlng); rmin := public.taxi_real_min(km);
  elsif phase = 'pickup' and r.eta_pickup_min is not null then rmin := r.eta_pickup_min; end if;
  return jsonb_build_object('ok', true, 'role', who, 'status', r.status, 'phase', phase,
    'driver', case when r.driver_lat is null then null else jsonb_build_object('lat', r.driver_lat, 'lng', r.driver_lng, 'age_s', extract(epoch from (now() - r.driver_updated_at))::int) end,
    'from', jsonb_build_object('lat', r.from_lat, 'lng', r.from_lng), 'to', jsonb_build_object('lat', r.to_lat, 'lng', r.to_lng),
    'km_left', case when km is null then null else round((km * public.taxi_cfgn('road_factor', 1.35))::numeric, 1) end,
    'eta_min', case when rmin is null then null when who = 'client' then rmin + marg else rmin end,
    'eta_real_min', case when who = 'admin' then rmin end,
    'eta_client_min', case when who = 'admin' and rmin is not null then rmin + marg end);
end $$;

-- vue admin -----------------------------------------------------------------------------------------------
create or replace function public.taxi_admin_live() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare marg int := public.taxi_cfgn('client_margin_min', 2)::int;
begin
  if not public.z_staff(array['move','analytics']) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'rides', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.status, r.created_at, r.client_name, r.client_phone, r.driver_name, r.driver_phone, r.driver_uid, r.from_addr, r.to_addr, r.from_lat, r.from_lng, r.to_lat, r.to_lng,
               r.driver_lat, r.driver_lng, extract(epoch from (now() - r.driver_updated_at))::int as age_s, r.price_estimated, r.vehicle_plate,
               (select count(*) from public.ride_offers o where o.ride_id = r.id) as offers, (select count(*) from public.ride_offers o where o.ride_id = r.id and o.visible_at <= now()) as offers_open,
               case when r.status in ('accepted','on_way') and r.driver_lat is not null and r.from_lat is not null then public.taxi_real_min(public.z_hav_km(r.driver_lat, r.driver_lng, r.from_lat, r.from_lng))
                    when r.status = 'picked' and r.driver_lat is not null and r.to_lat is not null then public.taxi_real_min(public.z_hav_km(r.driver_lat, r.driver_lng, r.to_lat, r.to_lng))
                    when r.status in ('accepted','on_way') then r.eta_pickup_min end as eta_real
          from public.rides r where (r.status in ('accepted','on_way','arrived','picked') or (r.status = 'requested' and r.created_at > now() - interval '3 hours'))) x), '[]'::jsonb),
    'drivers', coalesce((select jsonb_agg(y) from (
        select d.name, d.phone, d.vehicle_plate, p.driver_uid, p.lat, p.lng, extract(epoch from (now() - p.updated_at))::int as age_s,
               exists (select 1 from public.rides r where r.driver_uid = p.driver_uid and r.status in ('accepted','on_way','arrived','picked')) as busy
          from public.driver_presence p join public.drivers d on d.active and (d.user_uid = p.driver_uid or lower(d.email) in (select lower(c.email) from public.z_contacts c where c.uid = p.driver_uid))
         where p.online and p.updated_at > now() - interval '5 minutes') y), '[]'::jsonb),
    'margin', marg);
end $$;

create or replace function public.taxi_admin_open_all(p_ride uuid) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.z_staff(array['move']) then raise exception 'forbidden'; end if;
  update public.ride_offers set visible_at = now() where ride_id = p_ride and visible_at > now();
  perform public.taxi_notify_offers(p_ride);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.taxi_admin_cfg_get() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_object_agg(k, v) from public.taxi_cfg), '{}'::jsonb);
end $$;
create or replace function public.taxi_admin_cfg_set(p_k text, p_v numeric) returns jsonb language plpgsql security definer set search_path=public as $$
declare lo numeric; hi numeric;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select a, b into lo, hi from (values ('speed_kmh',8,80),('road_factor',1,3),('client_margin_min',0,10),('wave_size',1,10),('wave_secs',10,300),('loc_fresh_secs',60,900),('open_all_secs',30,900)) t(k,a,b) where k = p_k;
  if lo is null or p_v is null or p_v < lo or p_v > hi then raise exception 'bad_value'; end if;
  update public.taxi_cfg set v = p_v::text, updated_at = now() where k = p_k;
  return jsonb_build_object('ok', true);
end $$;

-- pour les notifications ciblées sur une liste de chauffeurs
create or replace function public.push_targets_uids(p_uids text[], p_cat text default 'service') returns setof public.push_subs
language sql stable security definer set search_path=public as $$
  select s.* from public.push_subs s where s.fails < 5 and s.uid = any(p_uids) and coalesce(s.prefs ->> p_cat, 'true') <> 'false' $$;

-- droits ------------------------------------------------------------------------------------------------
revoke all on public.taxi_cfg, public.driver_presence, public.ride_offers from anon, authenticated, public;
revoke execute on function public.taxi_make_offers(), public.taxi_notify_offers(uuid), public.taxi_dispatch_tick(), public.taxi_eta_on_accept(),
  public.push_targets_uids(text[], text), public.taxi_cfgn(text, numeric), public.taxi_real_min(double precision), public.z_push_t_rides() from public, anon, authenticated;
revoke execute on function public.taxi_presence(boolean, double precision, double precision), public.taxi_offline(), public.taxi_ping(uuid, double precision, double precision),
  public.taxi_live(uuid), public.taxi_admin_live(), public.taxi_admin_open_all(uuid), public.taxi_admin_cfg_get(), public.taxi_admin_cfg_set(text, numeric) from public, anon;
grant execute on function public.taxi_presence(boolean, double precision, double precision), public.taxi_offline(), public.taxi_ping(uuid, double precision, double precision),
  public.taxi_live(uuid), public.taxi_admin_live(), public.taxi_admin_open_all(uuid), public.taxi_admin_cfg_get(), public.taxi_admin_cfg_set(text, numeric) to authenticated;
grant execute on function public.ride_open_to_me(uuid, timestamptz), public.z_hav_km(double precision, double precision, double precision, double precision) to anon, authenticated;

do $$ begin perform cron.unschedule('taxi_dispatch'); exception when others then null; end $$;
select cron.schedule('taxi_dispatch', '30 seconds', $c$select public.taxi_dispatch_tick()$c$);
