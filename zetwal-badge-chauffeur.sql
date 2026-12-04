-- ═══════════════════════════════════════════════════════════════════════
-- BADJ CHOFÈ — badge chauffeur
--  • driver_badge : fiche PRIVÉE du chauffeur (groupe sanguin, allergies, contact d'urgence…).
--    Lisible seulement par le chauffeur lui-même et par le staff (admin / chauffeurs). Jamais par un client.
--  • driver_badge_save()  : le chauffeur remplit sa propre fiche (aucune écriture directe sur la table).
--  • taxi_driver_card()   : ce que le CLIENT voit pendant sa course (nom, photo, plaque, expérience). Rien de médical.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.driver_badge (
  driver_id        uuid primary key references public.drivers(id) on delete cascade,
  photo_url        text,
  experience_years int check (experience_years is null or experience_years between 0 and 60),
  blood_group      text check (blood_group is null or blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  birth_date       date,
  allergies        text check (allergies is null or char_length(allergies) <= 300),
  conditions       text check (conditions is null or char_length(conditions) <= 300),
  emergency_name   text check (emergency_name is null or char_length(emergency_name) <= 80),
  emergency_phone  text check (emergency_phone is null or char_length(emergency_phone) <= 30),
  emergency_rel    text check (emergency_rel is null or char_length(emergency_rel) <= 40),
  updated_at       timestamptz not null default now()
);

alter table public.driver_badge enable row level security;

-- Le chauffeur de la ligne (même règle que la table drivers) ou le staff peut LIRE. Personne n'écrit en direct.
drop policy if exists zb_badge_read on public.driver_badge;
create policy zb_badge_read on public.driver_badge for select to authenticated
using (
  z_staff(array['drivers','apply'])
  or exists (
    select 1 from public.drivers d
    where d.id = driver_badge.driver_id
      and z_authed()
      and ((d.user_uid is not null and d.user_uid = z_uid())
        or (d.email is not null and lower(d.email) = z_email()))
  )
);

revoke all on public.driver_badge from anon, authenticated;
grant select on public.driver_badge to authenticated;

-- Quel est mon enregistrement chauffeur actif ?
create or replace function public.z_my_driver_id() returns uuid
language sql stable security definer set search_path = public as $$
  select d.id from public.drivers d
  where d.active
    and z_authed()
    and ((d.user_uid is not null and d.user_uid = z_uid())
      or (d.email is not null and lower(d.email) = z_email()))
  order by d.created_at limit 1
$$;
revoke all on function public.z_my_driver_id() from public, anon;
grant execute on function public.z_my_driver_id() to authenticated;

-- Le chauffeur enregistre sa fiche. Une valeur vide efface le champ.
create or replace function public.driver_badge_save(
  p_photo_url text, p_experience int, p_blood text, p_birth date,
  p_allergies text, p_conditions text,
  p_em_name text, p_em_phone text, p_em_rel text
) returns public.driver_badge
language plpgsql security definer set search_path = public as $$
declare did uuid := z_my_driver_id(); r public.driver_badge; bg text := nullif(upper(trim(coalesce(p_blood,''))),'');
begin
  if did is null then raise exception 'Pa chofè' using errcode = '42501'; end if;
  if p_photo_url is not null and p_photo_url <> '' and p_photo_url !~ '^https://' then
    raise exception 'Foto envalid' using errcode = '22023';
  end if;
  if p_birth is not null and (p_birth > current_date - interval '16 years' or p_birth < current_date - interval '90 years') then
    raise exception 'Dat nesans envalid' using errcode = '22023';
  end if;
  insert into public.driver_badge as b
    (driver_id, photo_url, experience_years, blood_group, birth_date, allergies, conditions,
     emergency_name, emergency_phone, emergency_rel, updated_at)
  values
    (did, nullif(trim(p_photo_url),''), p_experience, bg, p_birth,
     nullif(trim(p_allergies),''), nullif(trim(p_conditions),''),
     nullif(trim(p_em_name),''), nullif(trim(p_em_phone),''), nullif(trim(p_em_rel),''), now())
  on conflict (driver_id) do update set
    photo_url = excluded.photo_url, experience_years = excluded.experience_years,
    blood_group = excluded.blood_group, birth_date = excluded.birth_date,
    allergies = excluded.allergies, conditions = excluded.conditions,
    emergency_name = excluded.emergency_name, emergency_phone = excluded.emergency_phone,
    emergency_rel = excluded.emergency_rel, updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.driver_badge_save(text,int,text,date,text,text,text,text,text) from public, anon;
grant execute on function public.driver_badge_save(text,int,text,date,text,text,text,text,text) to authenticated;

-- Carte chauffeur pour le client d'une course (ou le chauffeur lui-même / un admin). AUCUNE donnée médicale.
create or replace function public.taxi_driver_card(p_ride uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rd record; d record; b record;
begin
  select client_uid, driver_uid, status into rd from public.rides where id = p_ride;
  if not found or rd.driver_uid is null then return null; end if;
  if not (is_admin() or z_uid() = rd.client_uid or z_uid() = rd.driver_uid) then return null; end if;
  select * into d from public.drivers where user_uid = rd.driver_uid and active order by created_at limit 1;
  if not found then return null; end if;
  select * into b from public.driver_badge where driver_id = d.id;
  return jsonb_build_object(
    'name', d.name,
    'photo_url', coalesce(b.photo_url, d.driver_photo_url),
    'plate', d.vehicle_plate,
    'vehicle', nullif(trim(coalesce(d.vehicle_color,'') || ' ' || coalesce(d.vehicle_make,'')), ''),
    'experience_years', b.experience_years,
    'certified', d.certified_at is not null,
    'badge_no', 'ZT-' || upper(left(replace(d.id::text,'-',''), 6))
  );
end $$;
revoke all on function public.taxi_driver_card(uuid) from public, anon;
grant execute on function public.taxi_driver_card(uuid) to authenticated;
