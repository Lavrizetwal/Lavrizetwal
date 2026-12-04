-- ============ Excès de vitesse des chauffeurs : une seule alerte par excès, avec heure et distance exacte ============
insert into public.taxi_cfg(k,v) values ('speed_limit_kmh','80'),('speed_min_m','300') on conflict (k) do nothing;

create table if not exists public.driver_speed(
  driver_uid text primary key, alert_id uuid, started_at timestamptz, start_lat double precision, start_lng double precision,
  dist_m double precision not null default 0, max_kmh double precision not null default 0, last_over_at timestamptz);
alter table public.driver_speed enable row level security;

create table if not exists public.speed_alerts(
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  driver_uid text not null, driver_name text, vehicle_plate text, ride_id uuid references public.rides(id) on delete set null, with_client boolean not null default false,
  started_at timestamptz not null, ended_at timestamptz, start_lat double precision, start_lng double precision, end_lat double precision, end_lng double precision,
  dist_m int not null, max_kmh int not null, limit_kmh int not null, ack_by text, ack_at timestamptz);
create index if not exists speed_alerts_time_idx on public.speed_alerts(created_at desc);
alter table public.speed_alerts enable row level security;

create or replace function public.taxi_speed_track() returns trigger language plpgsql security definer set search_path=public as $$
declare dt double precision; d double precision; v double precision; lim numeric := public.taxi_cfgn('speed_limit_kmh', 80); minm numeric := public.taxi_cfgn('speed_min_m', 300);
        st public.driver_speed; ride uuid; nm text; plate text; aid uuid; hhmm text;
begin
  if TG_OP <> 'UPDATE' or not NEW.online or not OLD.online then return NEW; end if;
  dt := extract(epoch from (NEW.updated_at - OLD.updated_at));
  if dt < 2 or dt > 45 then return NEW; end if;
  d := public.z_hav_km(OLD.lat, OLD.lng, NEW.lat, NEW.lng) * 1000;
  v := d / dt * 3.6;
  if v <= lim or v > 220 then return NEW; end if;          -- sous la limite, ou saut GPS irréaliste
  select * into st from public.driver_speed where driver_uid = NEW.driver_uid;
  if not found or st.last_over_at is null or st.last_over_at < now() - interval '60 seconds' then
    insert into public.driver_speed(driver_uid, alert_id, started_at, start_lat, start_lng, dist_m, max_kmh, last_over_at)
    values (NEW.driver_uid, null, OLD.updated_at, OLD.lat, OLD.lng, d, v, now())
    on conflict (driver_uid) do update set alert_id = null, started_at = excluded.started_at, start_lat = excluded.start_lat, start_lng = excluded.start_lng, dist_m = excluded.dist_m, max_kmh = excluded.max_kmh, last_over_at = now()
    returning * into st;
  else
    update public.driver_speed set dist_m = dist_m + d, max_kmh = greatest(max_kmh, v), last_over_at = now() where driver_uid = NEW.driver_uid returning * into st;
  end if;
  if st.alert_id is not null then
    update public.speed_alerts set dist_m = round(st.dist_m), max_kmh = round(st.max_kmh), end_lat = NEW.lat, end_lng = NEW.lng, ended_at = NEW.updated_at where id = st.alert_id;
  elsif st.dist_m >= minm then
    select r.id into ride from public.rides r where r.driver_uid = NEW.driver_uid and r.status in ('accepted','on_way','arrived','picked') order by r.created_at desc limit 1;
    select dr.name, dr.vehicle_plate into nm, plate from public.drivers dr
     where dr.active and (dr.user_uid = NEW.driver_uid or lower(dr.email) in (select lower(c.email) from public.z_contacts c where c.uid = NEW.driver_uid)) limit 1;
    insert into public.speed_alerts(driver_uid, driver_name, vehicle_plate, ride_id, with_client, started_at, ended_at, start_lat, start_lng, end_lat, end_lng, dist_m, max_kmh, limit_kmh)
    values (NEW.driver_uid, nm, plate, ride, ride is not null, st.started_at, NEW.updated_at, st.start_lat, st.start_lng, NEW.lat, NEW.lng, round(st.dist_m), round(st.max_kmh), lim::int) returning id into aid;
    update public.driver_speed set alert_id = aid where driver_uid = NEW.driver_uid;
    hhmm := to_char(st.started_at at time zone 'America/Port-au-Prince', 'HH24:MI');
    perform public.z_push_fire(jsonb_build_object('op','event','ev','admin_note','dedup','speed:' || aid,
      'title', 'Excès de vitesse — ' || coalesce(nm, 'chauffeur'),
      'body', coalesce(plate || ' · ', '') || round(st.max_kmh) || ' km/h (limite ' || lim::int || ') sur ' || round(st.dist_m) || ' m à ' || hhmm || case when ride is not null then ' · avec client' else ' · sans client' end));
  end if;
  return NEW;
exception when others then return NEW; end $$;

drop trigger if exists z_taxi_speed on public.driver_presence;
create trigger z_taxi_speed after update on public.driver_presence for each row execute function public.taxi_speed_track();

create or replace function public.taxi_admin_speed(p_hours int default 72) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.z_staff(array['move','analytics']) then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at desc) from (
    select id, driver_name, vehicle_plate, with_client, started_at, ended_at, start_lat, start_lng, end_lat, end_lng, dist_m, max_kmh, limit_kmh, ack_by,
           (select client_name from public.rides r where r.id = a.ride_id) as client_name
      from public.speed_alerts a where created_at > now() - make_interval(hours => greatest(1, least(coalesce(p_hours, 72), 720))) order by started_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.taxi_admin_speed_ack(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.z_staff(array['move']) then raise exception 'forbidden'; end if;
  update public.speed_alerts set ack_by = public.z_email(), ack_at = now() where id = p_id and ack_at is null;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.taxi_admin_cfg_set(p_k text, p_v numeric) returns jsonb language plpgsql security definer set search_path=public as $$
declare lo numeric; hi numeric;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select a, b into lo, hi from (values ('speed_kmh',8,80),('road_factor',1,3),('client_margin_min',0,10),('wave_size',1,10),('wave_secs',10,300),('loc_fresh_secs',60,900),('open_all_secs',30,900),('speed_limit_kmh',30,160),('speed_min_m',100,2000)) t(k,a,b) where k = p_k;
  if lo is null or p_v is null or p_v < lo or p_v > hi then raise exception 'bad_value'; end if;
  update public.taxi_cfg set v = p_v::text, updated_at = now() where k = p_k;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.taxi_speed_track() from public, anon, authenticated;
revoke all on function public.taxi_admin_speed(int), public.taxi_admin_speed_ack(uuid), public.taxi_admin_cfg_set(text, numeric) from public, anon;
grant execute on function public.taxi_admin_speed(int), public.taxi_admin_speed_ack(uuid), public.taxi_admin_cfg_set(text, numeric) to authenticated;
