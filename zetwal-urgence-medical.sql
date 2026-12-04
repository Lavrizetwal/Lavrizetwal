-- ═══════════════════════════════════════════════════════════════════════
-- URGENCE + INFOS MÉDICALES
--  • emergency_info : fiche d'urgence PRIVÉE de n'importe quel utilisateur (client). Le chauffeur utilise driver_badge.
--  • sos_medical(alerte) : pendant une alerte, les deux personnes de la course voient la fiche de l'AUTRE
--    (seulement quand l'admin a ACTIVÉ l'urgence), les soignants alertés voient les deux fiches,
--    les admins voient les deux fiches dès l'ouverture. Chaque consultation est journalisée.
-- ═══════════════════════════════════════════════════════════════════════
create table if not exists public.emergency_info (
  uid         text primary key,
  blood_group text check (blood_group is null or blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  birth_date  date,
  allergies   text check (allergies is null or char_length(allergies) <= 300),
  conditions  text check (conditions is null or char_length(conditions) <= 300),
  em_name     text check (em_name is null or char_length(em_name) <= 80),
  em_phone    text check (em_phone is null or char_length(em_phone) <= 30),
  em_rel      text check (em_rel is null or char_length(em_rel) <= 40),
  updated_at  timestamptz not null default now()
);
alter table public.emergency_info enable row level security;
drop policy if exists zb_emerg_read on public.emergency_info;
create policy zb_emerg_read on public.emergency_info for select to authenticated using (z_authed() and uid = z_uid());
revoke all on public.emergency_info from anon, authenticated;
grant select on public.emergency_info to authenticated;

create or replace function public.emergency_save(
  p_blood text, p_birth date, p_allergies text, p_conditions text, p_name text, p_phone text, p_rel text
) returns public.emergency_info
language plpgsql security definer set search_path = public as $$
declare r public.emergency_info; u text := z_uid(); bg text := nullif(upper(trim(coalesce(p_blood,''))),'');
begin
  if not z_authed() or u is null then raise exception 'Konekte' using errcode = '42501'; end if;
  if p_birth is not null and (p_birth > current_date or p_birth < current_date - interval '120 years') then
    raise exception 'Dat nesans envalid' using errcode = '22023';
  end if;
  insert into public.emergency_info as e (uid, blood_group, birth_date, allergies, conditions, em_name, em_phone, em_rel, updated_at)
  values (u, bg, p_birth, nullif(trim(p_allergies),''), nullif(trim(p_conditions),''),
          nullif(trim(p_name),''), nullif(trim(p_phone),''), nullif(trim(p_rel),''), now())
  on conflict (uid) do update set blood_group = excluded.blood_group, birth_date = excluded.birth_date,
    allergies = excluded.allergies, conditions = excluded.conditions, em_name = excluded.em_name,
    em_phone = excluded.em_phone, em_rel = excluded.em_rel, updated_at = now()
  returning * into r;
  return r;
end $$;
revoke all on function public.emergency_save(text,date,text,text,text,text,text) from public, anon;
grant execute on function public.emergency_save(text,date,text,text,text,text,text) to authenticated;

-- journal des consultations (aucune policy : personne ne lit via l'API, seulement SQL admin)
create table if not exists public.sos_med_access (
  id bigserial primary key, alert_id uuid not null, uid text not null, role text not null, at timestamptz not null default now()
);
alter table public.sos_med_access enable row level security;
revoke all on public.sos_med_access from anon, authenticated;

-- Fiche d'une personne (rôle 'driver' → driver_badge, sinon emergency_info). Jamais la date de naissance : seulement l'âge.
create or replace function public.sos_med_pack(p_uid text, p_role text, p_name text, p_phone text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b record; e record; res jsonb;
begin
  if p_uid is null then return null; end if;
  res := jsonb_build_object('role', p_role, 'name', p_name, 'phone', p_phone, 'filled', false);
  if p_role = 'driver' then
    select db.* into b from public.driver_badge db join public.drivers d on d.id = db.driver_id where d.user_uid = p_uid limit 1;
    if found then
      res := res || jsonb_build_object('filled', true, 'blood', b.blood_group, 'allergies', b.allergies, 'conditions', b.conditions,
        'age', case when b.birth_date is not null then date_part('year', age(b.birth_date))::int end,
        'em_name', b.emergency_name, 'em_phone', b.emergency_phone, 'em_rel', b.emergency_rel);
    end if;
  else
    select * into e from public.emergency_info where uid = p_uid;
    if found then
      res := res || jsonb_build_object('filled', true, 'blood', e.blood_group, 'allergies', e.allergies, 'conditions', e.conditions,
        'age', case when e.birth_date is not null then date_part('year', age(e.birth_date))::int end,
        'em_name', e.em_name, 'em_phone', e.em_phone, 'em_rel', e.em_rel);
    end if;
  end if;
  return res;
end $$;
revoke all on function public.sos_med_pack(text,text,text,text) from public, anon, authenticated;

create or replace function public.sos_medical(p_alert uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.sos_alerts; r record; u text := z_uid(); me text; ok boolean := false;
begin
  if not z_authed() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into a from public.sos_alerts where id = p_alert;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  select client_uid, driver_uid, client_name, client_phone, driver_name, driver_phone into r from public.rides where id = a.ride_id;
  if sos_is_staff() and a.status in ('open','ack','active') then ok := true; me := 'staff';
  elsif a.status = 'active' and r.client_uid is not null and u = r.client_uid then ok := true; me := 'client';
  elsif a.status = 'active' and r.driver_uid is not null and u = r.driver_uid then ok := true; me := 'driver';
  elsif a.status = 'active' and exists (select 1 from public.sos_responders s join public.health_staff h on h.uid = s.staff_uid and h.active
                                         where s.alert_id = p_alert and s.staff_uid = u and s.status <> 'declined') then ok := true; me := 'health';
  end if;
  if not ok then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.sos_med_access where alert_id = p_alert and uid = u and at > now() - interval '10 minutes') then
    insert into public.sos_med_access(alert_id, uid, role) values (p_alert, u, me);
  end if;
  return jsonb_build_object('ok', true, 'me', me,
    'client', public.sos_med_pack(r.client_uid, 'client', r.client_name, r.client_phone),
    'driver', public.sos_med_pack(r.driver_uid, 'driver', r.driver_name, r.driver_phone));
end $$;
revoke all on function public.sos_medical(uuid) from public, anon;
grant execute on function public.sos_medical(uuid) to authenticated;
