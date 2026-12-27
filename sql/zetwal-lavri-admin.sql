-- Lavri : l'admin enregistre une lessive depuis lavri.html et pilote chaque machine.
-- La fiche (wash_records) et la machine (wash_machines) restent synchronisées.

alter table public.wash_records  add column if not exists job_code   text;
alter table public.wash_records  add column if not exists machine_id uuid;
alter table public.wash_machines add column if not exists wash_id    uuid;
create index if not exists wash_records_job_idx on public.wash_records(job_code);

-- Le visiteur est-il un administrateur / employé autorisé à gérer lavages ET machines ?
create or replace function public.wash_can_manage() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.z_staff(array['wash','history']),false) and coalesce(public.z_staff(array['machines']),false)
$$;

-- Enregistre la fiche + charge la machine choisie, en une seule opération (tout ou rien).
create or replace function public.wash_lavri_register(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  v_mid uuid := nullif(p->>'machine','')::uuid;
  v_kg numeric := nullif(p->>'weight','')::numeric;
  v_name text := nullif(btrim(coalesce(p->>'name','')),'');
  v_show boolean := coalesce((p->>'show')::boolean,false);
  m public.wash_machines; r jsonb; v_id uuid; v_code text; v_now timestamptz := now(); v_free boolean;
  v_lc text := upper(nullif(btrim(coalesce(p->>'loyalty_code','')),'')); v_luid text; v_rw uuid; v_gift boolean := coalesce((p->>'free')::boolean,false);
begin
  if not public.wash_can_manage() then raise exception 'forbidden'; end if;
  if coalesce(v_kg,0) <= 0 or v_kg > 200 then raise exception 'Poids invalide'; end if;
  if v_lc is not null then
    select uid into v_luid from public.loyalty_codes where code = v_lc;
    if v_luid is null then raise exception 'Code fidélité introuvable'; end if;
  end if;
  if v_gift then
    if v_luid is null then raise exception 'Code fidélité requis pour une lessive gratuite'; end if;
    if v_kg > coalesce(nullif(public.z_cfg('loyalty_max_kg','15'),'')::numeric, 15) then raise exception 'La lessive gratuite est limitée à % kg', coalesce(nullif(public.z_cfg('loyalty_max_kg','15'),'')::numeric, 15); end if;
    select id into v_rw from public.loyalty_rewards where uid = v_luid and used_at is null and expires_at > v_now order by earned_at limit 1 for update;
    if v_rw is null then raise exception 'Aucune lessive gratuite disponible pour ce client'; end if;
    p := p || jsonb_build_object('amount', 0);
  end if;
  if v_mid is not null then
    select * into m from public.wash_machines where id = v_mid for update;
    if not found then raise exception 'Machine introuvable'; end if;
    if m.status = 'off' then raise exception 'Cette machine est en panne'; end if;
    v_free := m.status = 'available' or (m.status = 'busy' and (m.ends_at is null or (m.ends_at <= v_now and m.stage is null)));
    if not v_free then raise exception 'Cette machine est déjà occupée'; end if;
  end if;
  r := public.wash_record_add(p);
  v_id := (r->>'id')::uuid;
  v_code := 'LZ' || lpad(nextval('public.wash_job_seq')::text, 4, '0');
  update public.wash_records
     set job_code = v_code, machine_id = v_mid,
         client_uid = coalesce(v_luid, client_uid),
         customer_name = case when v_luid is not null and v_name is null then coalesce((select zc.name from public.z_contacts zc where zc.uid = v_luid order by zc.updated_at desc limit 1), customer_name) else customer_name end,
         details = coalesce(details,'{}'::jsonb) || jsonb_build_object('job_code', v_code, 'machine_id', v_mid, 'via', 'lavri')
               || case when v_luid is not null then jsonb_build_object('loyalty_code', v_lc) else '{}'::jsonb end
               || case when v_gift then jsonb_build_object('free_loyalty', true) else '{}'::jsonb end
               || case when jsonb_typeof(p->'sant')='object' then jsonb_build_object('sant', jsonb_build_object('boost', left(coalesce(p->'sant'->>'boost',''),60), 'soft', left(coalesce(p->'sant'->>'soft',''),60))) else '{}'::jsonb end
   where id = v_id;
  if v_gift then update public.loyalty_rewards set used_at = v_now, used_wash_id = v_id where id = v_rw; end if;
  if v_mid is not null then
    update public.wash_machines
       set status='busy', load_kg=v_kg, started_at=v_now, ends_at=v_now + interval '50 minutes',
           job_code=v_code, stage='prep', stage_at=v_now,
           client_name=v_name, client_show=(v_show and v_name is not null),
           picked_up_at=case when v_name is not null then v_now end, wash_id=v_id
     where id = v_mid;
  end if;
  return r || jsonb_build_object('job_code', v_code, 'machine', v_mid, 'uid', coalesce(v_luid, r->>'uid'), 'free', v_gift);
end $$;

-- Synchro automatique machine -> fiche (marche aussi depuis admin.html) :
--   étape « prêt »            -> fiche « Prêt » (notification client existante)
--   machine libérée après prêt -> fiche « Livré »
create or replace function public.wash_machine_sync() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if new.wash_id is not null and new.status = 'busy' then
      if new.stage = 'ready' and old.stage is distinct from 'ready' then
        update public.wash_records set status='ready', details = coalesce(details,'{}'::jsonb) || '{"status":"ready"}'::jsonb
         where id = new.wash_id and status = 'pending';
      elsif old.stage = 'ready' and new.stage is distinct from 'ready' then
        update public.wash_records set status='pending', details = coalesce(details,'{}'::jsonb) || '{"status":"pending"}'::jsonb
         where id = new.wash_id and status = 'ready';
      end if;
    end if;
    if old.wash_id is not null and new.status <> 'busy' then
      if old.stage = 'ready' then
        update public.wash_records set status='delivered', details = coalesce(details,'{}'::jsonb) || '{"status":"delivered"}'::jsonb
         where id = old.wash_id and status in ('pending','ready');
      end if;
      new.wash_id := null;
    end if;
  exception when others then
    raise warning 'wash_machine_sync: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists trg_wash_machine_sync on public.wash_machines;
create trigger trg_wash_machine_sync before update on public.wash_machines
  for each row execute function public.wash_machine_sync();
