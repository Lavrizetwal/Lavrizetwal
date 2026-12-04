-- ============ Position de secours via le téléphone du client (course en cours) ============
alter table public.rides add column if not exists driver_pos_src text;

create or replace function public.taxi_ping(p_ride uuid, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rides;
begin
  if not public.z_is_driver() then return jsonb_build_object('ok', false, 'error', 'not_driver'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'error', 'bad_pos'); end if;
  select * into r from public.rides where id = p_ride and driver_uid = public.z_uid() and status in ('accepted','on_way','arrived','picked');
  if not found then return jsonb_build_object('ok', false, 'error', 'no_ride'); end if;
  if r.driver_updated_at is not null and r.driver_updated_at > now() - interval '2 seconds' then return jsonb_build_object('ok', true, 'skipped', true); end if;
  update public.rides set driver_lat = p_lat, driver_lng = p_lng, driver_updated_at = now(), driver_pos_src = 'driver' where id = p_ride;
  insert into public.driver_presence(driver_uid, lat, lng, online, updated_at) values (public.z_uid(), p_lat, p_lng, true, now())
  on conflict (driver_uid) do update set lat = excluded.lat, lng = excluded.lng, online = true, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- le client est dans la voiture seulement quand la course est commencée (statut « picked ») ;
-- son téléphone ne remplace la position du chauffeur que si celle-ci n'a pas bougé depuis 20 s
create or replace function public.taxi_client_ping(p_ride uuid, p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path=public as $$
declare r public.rides;
begin
  if public.z_uid() is null then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then return jsonb_build_object('ok', false, 'error', 'bad_pos'); end if;
  select * into r from public.rides where id = p_ride and client_uid = public.z_uid() and status = 'picked' and driver_uid is not null;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_ride'); end if;
  if r.driver_updated_at is not null and r.driver_updated_at > now() - interval '20 seconds' then return jsonb_build_object('ok', true, 'skipped', 'driver_live'); end if;
  if r.driver_lat is not null and r.driver_updated_at > now() - interval '10 minutes' and public.z_hav_km(r.driver_lat, r.driver_lng, p_lat, p_lng) > 5 then return jsonb_build_object('ok', false, 'error', 'too_far'); end if;
  update public.rides set driver_lat = p_lat, driver_lng = p_lng, driver_updated_at = now(), driver_pos_src = 'client' where id = p_ride;
  insert into public.driver_presence(driver_uid, lat, lng, online, updated_at) values (r.driver_uid, p_lat, p_lng, true, now())
  on conflict (driver_uid) do update set lat = excluded.lat, lng = excluded.lng, online = true, updated_at = now();
  return jsonb_build_object('ok', true, 'src', 'client');
end $$;

revoke all on function public.taxi_client_ping(uuid, double precision, double precision) from public, anon;
grant execute on function public.taxi_client_ping(uuid, double precision, double precision) to authenticated;
