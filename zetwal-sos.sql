-- ============ URGENCE / SOS : bouton en course, alerte admins (10 s), soignants validés ============
create table if not exists public.health_staff(
  uid text primary key, name text not null, phone text, email text, specialty text,
  active boolean not null default false,          -- validé par l'admin
  available boolean not null default false,       -- disponible maintenant (choisi par le soignant)
  lat double precision, lng double precision, pos_at timestamptz,
  created_at timestamptz not null default now());
alter table public.health_staff enable row level security;

create table if not exists public.sos_alerts(
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
  ride_id uuid references public.rides(id) on delete set null,
  trigger_uid text not null, trigger_role text not null check (trigger_role in ('client','driver')),
  name text, phone text, lat double precision, lng double precision, note text,
  status text not null default 'open' check (status in ('open','ack','active','resolved','false_alarm','expired')),
  ack_by text, ack_at timestamptz, activated_at timestamptz, resolved_at timestamptz, resolved_by text,
  last_push_at timestamptz, push_count int not null default 0);
create index if not exists sos_alerts_open_idx on public.sos_alerts(status) where status in ('open','ack','active');
alter table public.sos_alerts enable row level security;

create table if not exists public.sos_responders(
  alert_id uuid not null references public.sos_alerts(id) on delete cascade, staff_uid text not null,
  status text not null default 'notified' check (status in ('notified','coming','declined')),
  dist_km numeric, updated_at timestamptz not null default now(), primary key(alert_id, staff_uid));
alter table public.sos_responders enable row level security;

create or replace function public.sos_is_staff() returns boolean language sql stable security definer set search_path=public as $$
  select public.z_staff(array['move']) $$;

-- déclenchement : seulement le client ou le chauffeur d'une course en cours
create or replace function public.sos_trigger(p_ride uuid, p_lat double precision, p_lng double precision, p_note text default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rides; u text := public.z_uid(); who text; a public.sos_alerts; vlat double precision; vlng double precision;
begin
  if u is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  select * into r from public.rides where id = p_ride;
  if not found or r.status not in ('accepted','on_way','arrived','picked') then return jsonb_build_object('ok', false, 'error', 'no_ride'); end if;
  who := case when r.client_uid = u then 'client' when r.driver_uid = u then 'driver' end;
  if who is null then return jsonb_build_object('ok', false, 'error', 'not_yours'); end if;
  select * into a from public.sos_alerts where ride_id = p_ride and status in ('open','ack','active') limit 1;
  if found then return jsonb_build_object('ok', true, 'id', a.id, 'status', a.status, 'existing', true); end if;
  if (select count(*) from public.sos_alerts where trigger_uid = u and created_at > now() - interval '24 hours') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'limit'); end if;
  vlat := case when p_lat between -90 and 90 then p_lat end; vlng := case when p_lng between -180 and 180 then p_lng end;
  if vlat is null or vlng is null then vlat := coalesce(r.driver_lat, r.from_lat); vlng := coalesce(r.driver_lng, r.from_lng); end if;
  insert into public.sos_alerts(ride_id, trigger_uid, trigger_role, name, phone, lat, lng, note)
  values (p_ride, u, who, case when who = 'client' then r.client_name else r.driver_name end, case when who = 'client' then r.client_phone else r.driver_phone end,
          vlat, vlng, left(nullif(trim(coalesce(p_note, '')), ''), 200)) returning * into a;
  perform public.sos_push_admins(a.id);
  return jsonb_build_object('ok', true, 'id', a.id, 'status', a.status);
end $$;

create or replace function public.sos_push_admins(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare a public.sos_alerts;
begin
  update public.sos_alerts set last_push_at = now(), push_count = push_count + 1 where id = p_id and status = 'open' returning * into a;
  if not found then return; end if;
  perform public.z_push_fire(jsonb_build_object('op','event','ev','sos_admin','dedup','sos:' || p_id || ':' || a.push_count,
    'tag','zp-sos-' || p_id || '-' || a.push_count, 'name', coalesce(a.name, '')));
exception when others then null; end $$;

-- toutes les 10 s : relance les admins tant que personne n'a pris l'alerte (20 min max)
create or replace function public.sos_tick() returns void language plpgsql security definer set search_path=public as $$
declare r record;
begin
  update public.sos_alerts set status = 'expired', resolved_at = now() where status = 'open' and created_at < now() - interval '20 minutes';
  for r in select id from public.sos_alerts where status = 'open' and (last_push_at is null or last_push_at <= now() - interval '9 seconds') loop
    perform public.sos_push_admins(r.id);
  end loop;
end $$;

-- ce que voit la personne qui a déclenché
create or replace function public.sos_mine(p_ride uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare a public.sos_alerts;
begin
  select * into a from public.sos_alerts where ride_id = p_ride and trigger_uid = public.z_uid() order by created_at desc limit 1;
  if not found then return jsonb_build_object('ok', true, 'alert', null); end if;
  return jsonb_build_object('ok', true, 'alert', jsonb_build_object('id', a.id, 'status', a.status, 'age_s', extract(epoch from now() - a.created_at)::int,
    'helpers', (select count(*) from public.sos_responders where alert_id = a.id and status = 'coming')));
end $$;

-- admin
create or replace function public.sos_admin_list() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'alerts', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select a.id, a.created_at, a.status, a.trigger_role, a.name, a.phone, a.note, a.ack_by, a.push_count,
             coalesce(r.driver_lat, a.lat) as lat, coalesce(r.driver_lng, a.lng) as lng, a.lat as lat0, a.lng as lng0,
             extract(epoch from now() - r.driver_updated_at)::int as pos_age_s,
             r.id as ride_id, r.client_name, r.client_phone, r.driver_name, r.driver_phone, r.vehicle_plate, r.from_addr, r.to_addr, r.status as ride_status,
             (select coalesce(jsonb_agg(jsonb_build_object('uid', h.uid, 'name', h.name, 'phone', h.phone, 'status', s.status, 'dist_km', s.dist_km)), '[]'::jsonb)
                from public.sos_responders s join public.health_staff h on h.uid = s.staff_uid where s.alert_id = a.id) as responders
        from public.sos_alerts a left join public.rides r on r.id = a.ride_id
       where a.status in ('open','ack','active') or a.created_at > now() - interval '24 hours') x), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('uid', h.uid, 'name', h.name, 'phone', h.phone, 'specialty', h.specialty, 'active', h.active, 'available', h.available,
        'pos_age_s', extract(epoch from now() - h.pos_at)::int) order by h.active desc, h.name) from public.health_staff h), '[]'::jsonb));
end $$;

create or replace function public.sos_admin_ack(p_id uuid) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  update public.sos_alerts set status = 'ack', ack_by = public.z_email(), ack_at = now() where id = p_id and status = 'open';
  return jsonb_build_object('ok', found);
end $$;

-- l'admin active le système : les soignants disponibles et validés les plus proches sont alertés
create or replace function public.sos_admin_activate(p_id uuid, p_n int default 3) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.sos_alerts; u text[]; n int := greatest(1, least(coalesce(p_n, 3), 10)); vlat double precision; vlng double precision;
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  select * into a from public.sos_alerts where id = p_id and status in ('open','ack','active');
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select coalesce(r.driver_lat, a.lat), coalesce(r.driver_lng, a.lng) into vlat, vlng from public.sos_alerts x left join public.rides r on r.id = x.ride_id where x.id = p_id;
  with c as (
    select h.uid, case when h.lat is not null and h.pos_at > now() - interval '15 minutes' and vlat is not null then public.z_hav_km(vlat, vlng, h.lat, h.lng) end as d
      from public.health_staff h where h.active and h.available
       and not exists (select 1 from public.sos_responders s where s.alert_id = p_id and s.staff_uid = h.uid)
     order by 2 nulls last limit n),
  ins as (insert into public.sos_responders(alert_id, staff_uid, dist_km) select p_id, uid, round(d::numeric, 1) from c returning staff_uid)
  select array_agg(staff_uid) into u from ins;
  update public.sos_alerts set status = 'active', activated_at = coalesce(activated_at, now()), ack_by = coalesce(ack_by, public.z_email()), ack_at = coalesce(ack_at, now()) where id = p_id;
  if u is not null then
    perform public.z_push_fire(jsonb_build_object('op','event','ev','sos_health','uids', to_jsonb(u),'dedup','soshealth:' || p_id || ':' || extract(epoch from clock_timestamp())::bigint,'tag','zp-soshealth-' || p_id));
  end if;
  return jsonb_build_object('ok', true, 'notified', coalesce(array_length(u, 1), 0));
end $$;

create or replace function public.sos_admin_resolve(p_id uuid, p_false boolean default false) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  update public.sos_alerts set status = case when p_false then 'false_alarm' else 'resolved' end, resolved_at = now(), resolved_by = public.z_email() where id = p_id and status in ('open','ack','active');
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.sos_admin_staff_set(p_uid text, p_active boolean) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.health_staff set active = p_active, available = case when p_active then available else false end where uid = p_uid;
  return jsonb_build_object('ok', found);
end $$;

-- soignant
create or replace function public.sos_health_apply(p_name text, p_phone text, p_specialty text) returns jsonb language plpgsql security definer set search_path=public as $$
declare u text := public.z_uid();
begin
  if u is null or not public.z_verified() then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if length(trim(coalesce(p_name, ''))) < 3 or length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 8 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  insert into public.health_staff(uid, name, phone, email, specialty) values (u, left(trim(p_name), 80), left(trim(p_phone), 30), public.z_email(), left(trim(coalesce(p_specialty, '')), 80))
  on conflict (uid) do update set name = excluded.name, phone = excluded.phone, specialty = excluded.specialty;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.sos_health_me() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare h public.health_staff;
begin
  select * into h from public.health_staff where uid = public.z_uid();
  if not found then return jsonb_build_object('ok', true, 'staff', null); end if;
  return jsonb_build_object('ok', true, 'staff', jsonb_build_object('name', h.name, 'active', h.active, 'available', h.available),
    'alerts', case when h.active then coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'status', s.status, 'dist_km', s.dist_km, 'age_s', extract(epoch from now() - a.created_at)::int,
        'name', a.name, 'phone', a.phone, 'note', a.note, 'lat', coalesce(r.driver_lat, a.lat), 'lng', coalesce(r.driver_lng, a.lng)) order by a.created_at desc)
        from public.sos_responders s join public.sos_alerts a on a.id = s.alert_id left join public.rides r on r.id = a.ride_id
       where s.staff_uid = h.uid and a.status in ('active') and s.status <> 'declined'), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.sos_health_set(p_available boolean, p_lat double precision default null, p_lng double precision default null) returns jsonb
language plpgsql security definer set search_path=public as $$
begin
  update public.health_staff set available = case when active then coalesce(p_available, available) else false end,
    lat = case when p_lat between -90 and 90 and p_lng between -180 and 180 then p_lat else lat end,
    lng = case when p_lat between -90 and 90 and p_lng between -180 and 180 then p_lng else lng end,
    pos_at = case when p_lat between -90 and 90 and p_lng between -180 and 180 then now() else pos_at end
   where uid = public.z_uid();
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.sos_health_respond(p_id uuid, p_coming boolean) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  update public.sos_responders set status = case when p_coming then 'coming' else 'declined' end, updated_at = now()
   where alert_id = p_id and staff_uid = public.z_uid() and exists (select 1 from public.health_staff h where h.uid = public.z_uid() and h.active);
  return jsonb_build_object('ok', found);
end $$;

revoke all on function public.sos_push_admins(uuid), public.sos_tick(), public.sos_is_staff() from public, anon, authenticated;
revoke all on function public.sos_trigger(uuid,double precision,double precision,text), public.sos_mine(uuid), public.sos_admin_list(), public.sos_admin_ack(uuid),
  public.sos_admin_activate(uuid,int), public.sos_admin_resolve(uuid,boolean), public.sos_admin_staff_set(text,boolean), public.sos_health_apply(text,text,text),
  public.sos_health_me(), public.sos_health_set(boolean,double precision,double precision), public.sos_health_respond(uuid,boolean) from public, anon;
grant execute on function public.sos_trigger(uuid,double precision,double precision,text), public.sos_mine(uuid), public.sos_admin_list(), public.sos_admin_ack(uuid),
  public.sos_admin_activate(uuid,int), public.sos_admin_resolve(uuid,boolean), public.sos_admin_staff_set(text,boolean), public.sos_health_apply(text,text,text),
  public.sos_health_me(), public.sos_health_set(boolean,double precision,double precision), public.sos_health_respond(uuid,boolean) to authenticated;

do $$ begin perform cron.unschedule('sos_tick'); exception when others then null; end $$;
select cron.schedule('sos_tick', '10 seconds', $c$select public.sos_tick()$c$);

-- ============ v1.1 : relance des soignants toutes les 10 s jusqu'à leur réponse ============
alter table public.sos_responders add column if not exists last_push_at timestamptz;
alter table public.sos_responders add column if not exists push_count int not null default 0;

create or replace function public.sos_push_health(p_id uuid) returns int language plpgsql security definer set search_path=public as $$
declare u text[]; n int;
begin
  with up as (
    update public.sos_responders s set last_push_at = now(), push_count = s.push_count + 1
     where s.alert_id = p_id and s.status = 'notified' and (s.last_push_at is null or s.last_push_at <= now() - interval '9 seconds')
       and exists (select 1 from public.sos_alerts a where a.id = p_id and a.status = 'active' and a.activated_at > now() - interval '20 minutes')
    returning s.staff_uid, s.push_count)
  select array_agg(staff_uid), coalesce(max(push_count), 0) into u, n from up;
  if u is null then return 0; end if;
  perform public.z_push_fire(jsonb_build_object('op','event','ev','sos_health','uids', to_jsonb(u),'dedup','soshealth:' || p_id || ':' || n || ':' || extract(epoch from clock_timestamp())::bigint,'tag','zp-soshealth-' || p_id || '-' || n));
  return array_length(u, 1);
exception when others then return 0; end $$;

create or replace function public.sos_tick() returns void language plpgsql security definer set search_path=public as $$
declare r record;
begin
  update public.sos_alerts set status = 'expired', resolved_at = now() where status = 'open' and created_at < now() - interval '20 minutes';
  for r in select id from public.sos_alerts where status = 'open' and (last_push_at is null or last_push_at <= now() - interval '9 seconds') loop
    perform public.sos_push_admins(r.id);
  end loop;
  for r in select distinct s.alert_id from public.sos_responders s join public.sos_alerts a on a.id = s.alert_id
            where a.status = 'active' and s.status = 'notified' and a.activated_at > now() - interval '20 minutes' loop
    perform public.sos_push_health(r.alert_id);
  end loop;
end $$;

-- l'activation marque le premier envoi (la relance prend le relais 10 s plus tard)
create or replace function public.sos_admin_activate(p_id uuid, p_n int default 3) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.sos_alerts; u text[]; n int := greatest(1, least(coalesce(p_n, 3), 10)); vlat double precision; vlng double precision; reach int;
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  select * into a from public.sos_alerts where id = p_id and status in ('open','ack','active');
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select coalesce(r.driver_lat, a.lat), coalesce(r.driver_lng, a.lng) into vlat, vlng from public.sos_alerts x left join public.rides r on r.id = x.ride_id where x.id = p_id;
  with c as (
    select h.uid, case when h.lat is not null and h.pos_at > now() - interval '15 minutes' and vlat is not null then public.z_hav_km(vlat, vlng, h.lat, h.lng) end as d
      from public.health_staff h where h.active and h.available
       and not exists (select 1 from public.sos_responders s where s.alert_id = p_id and s.staff_uid = h.uid)
     order by 2 nulls last limit n),
  ins as (insert into public.sos_responders(alert_id, staff_uid, dist_km) select p_id, uid, round(d::numeric, 1) from c returning staff_uid)
  select array_agg(staff_uid) into u from ins;
  update public.sos_alerts set status = 'active', activated_at = coalesce(activated_at, now()), ack_by = coalesce(ack_by, public.z_email()), ack_at = coalesce(ack_at, now()) where id = p_id;
  perform public.sos_push_health(p_id);
  select count(distinct s.staff_uid) into reach from public.sos_responders s join public.push_subs p on p.uid = s.staff_uid and p.fails < 5 where s.alert_id = p_id;
  return jsonb_build_object('ok', true, 'notified', coalesce(array_length(u, 1), 0), 'reachable', reach);
end $$;

-- l'admin voit si chaque soignant peut recevoir des push
create or replace function public.sos_admin_list() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.sos_is_staff() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'alerts', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select a.id, a.created_at, a.status, a.trigger_role, a.name, a.phone, a.note, a.ack_by, a.push_count,
             coalesce(r.driver_lat, a.lat) as lat, coalesce(r.driver_lng, a.lng) as lng, a.lat as lat0, a.lng as lng0,
             extract(epoch from now() - r.driver_updated_at)::int as pos_age_s,
             r.id as ride_id, r.client_name, r.client_phone, r.driver_name, r.driver_phone, r.vehicle_plate, r.from_addr, r.to_addr, r.status as ride_status,
             (select coalesce(jsonb_agg(jsonb_build_object('uid', h.uid, 'name', h.name, 'phone', h.phone, 'status', s.status, 'dist_km', s.dist_km, 'pushes', s.push_count)), '[]'::jsonb)
                from public.sos_responders s join public.health_staff h on h.uid = s.staff_uid where s.alert_id = a.id) as responders
        from public.sos_alerts a left join public.rides r on r.id = a.ride_id
       where a.status in ('open','ack','active') or a.created_at > now() - interval '24 hours') x), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('uid', h.uid, 'name', h.name, 'phone', h.phone, 'specialty', h.specialty, 'active', h.active, 'available', h.available,
        'push', (select count(*) from public.push_subs p where p.uid = h.uid and p.fails < 5),
        'pos_age_s', extract(epoch from now() - h.pos_at)::int) order by h.active desc, h.name) from public.health_staff h), '[]'::jsonb));
end $$;
revoke all on function public.sos_push_health(uuid) from public, anon, authenticated;
revoke all on function public.sos_admin_activate(uuid,int), public.sos_admin_list() from public, anon;
grant execute on function public.sos_admin_activate(uuid,int), public.sos_admin_list() to authenticated;

-- ============ v1.2 : questions préenregistrées (admin / soignant → personne en danger) ============
create table if not exists public.sos_qa(
  id bigserial primary key, alert_id uuid not null references public.sos_alerts(id) on delete cascade,
  asked_by_role text not null check (asked_by_role in ('admin','health')), asked_by text, asked_by_name text, code text not null,
  asked_at timestamptz not null default now(), answer text, answered_by text, answered_at timestamptz);
create index if not exists sos_qa_alert_idx on public.sos_qa(alert_id);
alter table public.sos_qa enable row level security;

create or replace function public.sos_qcat(p_code text) returns text[] language sql immutable as $$
  select case p_code
    when 'hurt_where' then array['head','neck','chest','belly','back','arm','leg','none']
    when 'injured'    then array['yes','no','unknown']
    when 'bleeding'   then array['bleed_lot','bleed_little','no']
    when 'breathing'  then array['yes','hard']
    when 'walk'       then array['yes','no']
    when 'others'     then array['n0','n1','n2','n3p']
    when 'safe'       then array['yes','no']
    when 'car_moves'  then array['yes','no']
  end $$;

create or replace function public.sos_ask(p_alert uuid, p_code text) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.sos_alerts; rl text; who text; nm text; h public.health_staff;
begin
  if public.sos_qcat(p_code) is null then return jsonb_build_object('ok', false, 'error', 'bad_code'); end if;
  select * into a from public.sos_alerts where id = p_alert and status in ('open','ack','active');
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if public.sos_is_staff() then rl := 'admin'; who := public.z_email(); nm := 'Admin Zetwal';
  else
    select * into h from public.health_staff where uid = public.z_uid() and active;
    if found and exists (select 1 from public.sos_responders s where s.alert_id = p_alert and s.staff_uid = h.uid and s.status <> 'declined') then rl := 'health'; who := h.uid; nm := h.name;
    else return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  end if;
  if exists (select 1 from public.sos_qa where alert_id = p_alert and code = p_code and answer is null) then return jsonb_build_object('ok', true, 'existing', true); end if;
  if (select count(*) from public.sos_qa where alert_id = p_alert) >= 20 then return jsonb_build_object('ok', false, 'error', 'limit'); end if;
  insert into public.sos_qa(alert_id, asked_by_role, asked_by, asked_by_name, code) values (p_alert, rl, who, left(nm, 60), p_code);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.sos_answer(p_qid bigint, p_answer text) returns jsonb language plpgsql security definer set search_path=public as $$
declare q public.sos_qa; a public.sos_alerts; u text := public.z_uid();
begin
  select * into q from public.sos_qa where id = p_qid;
  if not found then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  select * into a from public.sos_alerts where id = q.alert_id and status in ('open','ack','active');
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if u is null or not (a.trigger_uid = u or exists (select 1 from public.rides r where r.id = a.ride_id and (r.client_uid = u or r.driver_uid = u))) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if not (p_answer = any(public.sos_qcat(q.code))) then return jsonb_build_object('ok', false, 'error', 'bad_answer'); end if;
  update public.sos_qa set answer = p_answer, answered_by = u, answered_at = now() where id = p_qid and answer is null;
  return jsonb_build_object('ok', found);
end $$;

-- sos_mine : visible par le client ET le chauffeur de la course, avec les questions en attente
create or replace function public.sos_mine(p_ride uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare a public.sos_alerts; u text := public.z_uid();
begin
  select a2.* into a from public.sos_alerts a2 join public.rides r on r.id = a2.ride_id
   where a2.ride_id = p_ride and (a2.trigger_uid = u or r.client_uid = u or r.driver_uid = u) order by a2.created_at desc limit 1;
  if not found then return jsonb_build_object('ok', true, 'alert', null); end if;
  return jsonb_build_object('ok', true, 'alert', jsonb_build_object('id', a.id, 'status', a.status, 'age_s', extract(epoch from now() - a.created_at)::int, 'mine', a.trigger_uid = u,
    'helpers', (select count(*) from public.sos_responders where alert_id = a.id and status = 'coming'),
    'questions', case when a.status in ('open','ack','active') then coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'code', q.code, 'answers', to_jsonb(public.sos_qcat(q.code))) order by q.id)
        from public.sos_qa q where q.alert_id = a.id and q.answer is null), '[]'::jsonb) else '[]'::jsonb end));
end $$;

-- Q/R visibles de l'admin et du soignant
create or replace function public.sos_qa_json(p_alert uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'code', q.code, 'by', q.asked_by_name, 'answer', q.answer, 'age_s', extract(epoch from now() - q.asked_at)::int) order by q.id), '[]'::jsonb)
    from public.sos_qa q where q.alert_id = p_alert $$;

create or replace function public.sos_admin_qa(p_alert uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin if not public.sos_is_staff() then raise exception 'forbidden'; end if; return public.sos_qa_json(p_alert); end $$;

create or replace function public.sos_health_qa(p_alert uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not exists (select 1 from public.sos_responders s join public.health_staff h on h.uid = s.staff_uid and h.active where s.alert_id = p_alert and s.staff_uid = public.z_uid() and s.status <> 'declined') then raise exception 'forbidden'; end if;
  return public.sos_qa_json(p_alert);
end $$;

revoke all on function public.sos_qa_json(uuid), public.sos_qcat(text) from public, anon, authenticated;
revoke all on function public.sos_ask(uuid,text), public.sos_answer(bigint,text), public.sos_mine(uuid), public.sos_admin_qa(uuid), public.sos_health_qa(uuid) from public, anon;
grant execute on function public.sos_ask(uuid,text), public.sos_answer(bigint,text), public.sos_mine(uuid), public.sos_admin_qa(uuid), public.sos_health_qa(uuid) to authenticated;
