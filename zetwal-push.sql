-- ══════════════════════════════════════════════════════════════
-- ZETWAL — Notifications push web (2026-12-03)
-- Tables privées (RLS sans politique) + RPC + déclencheurs d'événements + cron horaire
-- ══════════════════════════════════════════════════════════════
create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.push_subs(
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  uid text,
  lang text not null default 'ht',
  prefs jsonb not null default '{"enigme":true,"savais":true,"citation":true,"service":true,"msg":true}'::jsonb,
  ua text,
  fails int not null default 0,
  last_ok timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subs_uid_idx on public.push_subs(uid);
alter table public.push_subs enable row level security;

create table if not exists public.push_log(
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null,             -- manual | auto | event
  cat text,
  aud text,
  target text,
  title text,
  body text,
  url text,
  by_email text,
  sent int not null default 0,
  failed int not null default 0,
  dedup text unique
);
alter table public.push_log enable row level security;

create table if not exists public.push_cfg(k text primary key, v text not null, updated_at timestamptz not null default now());
alter table public.push_cfg enable row level security;
insert into public.push_cfg(k,v) values ('cron_token', replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''))
  on conflict (k) do nothing;

-- ── Outils ───────────────────────────────────────────────────
create or replace function public.z_phone8(t text) returns text language sql immutable set search_path=public as $$
  select case when length(regexp_replace(coalesce(t,''),'\D','','g')) >= 7 then right(regexp_replace(t,'\D','','g'),8) end $$;

create or replace function public.push_ep_ok(ep text) returns boolean language sql immutable set search_path=public as $$
  select ep is not null and length(ep) <= 700 and ep ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]*\.windows\.com)/' $$;

create or replace function public.push_clean_prefs(p jsonb) returns jsonb language sql immutable set search_path=public as $$
  select jsonb_build_object(
    'enigme',  coalesce((p->>'enigme')  <> 'false', true),
    'savais',  coalesce((p->>'savais')  <> 'false', true),
    'citation',coalesce((p->>'citation')<> 'false', true),
    'service', coalesce((p->>'service') <> 'false', true),
    'msg',     coalesce((p->>'msg')     <> 'false', true)) $$;

-- ── Clé publique (le client en a besoin pour s'abonner) ──────
create or replace function public.push_public_key() returns text language sql stable security definer set search_path=public as $$
  select v from public.push_cfg where k='vapid_public' $$;

-- ── Abonnement par l'utilisateur (connecté ou non) ───────────
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'ht', p_prefs jsonb default null, p_ua text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_uid text := case when public.z_verified() then public.z_uid() end; v_lang text := case when p_lang in ('ht','fr','en','ru') then p_lang else 'ht' end; r public.push_subs;
begin
  if not public.push_ep_ok(p_endpoint) or coalesce(length(p_p256dh),0) < 20 or coalesce(length(p_auth),0) < 8 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    return jsonb_build_object('ok', false, 'error', 'bad_subscription');
  end if;
  if (select count(*) from public.push_subs where created_at > now() - interval '1 minute') > 300 then
    return jsonb_build_object('ok', false, 'error', 'rate');
  end if;
  insert into public.push_subs(endpoint,p256dh,auth,uid,lang,prefs,ua)
    values (p_endpoint,p_p256dh,p_auth,v_uid,v_lang,public.push_clean_prefs(coalesce(p_prefs,'{}'::jsonb)),left(p_ua,200))
  on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth,
      uid = coalesce(excluded.uid, case when public.push_subs.uid is not null and v_uid is null then public.push_subs.uid end),
      lang=excluded.lang, prefs=case when p_prefs is null then public.push_subs.prefs else public.push_clean_prefs(p_prefs) end,
      ua=excluded.ua, fails=0, updated_at=now()
  returning * into r;
  if v_uid is not null then
    delete from public.push_subs where uid = v_uid and id in (select id from public.push_subs where uid = v_uid order by updated_at desc offset 8);
  end if;
  return jsonb_build_object('ok', true, 'prefs', r.prefs, 'lang', r.lang, 'linked', r.uid is not null);
end $$;

create or replace function public.push_unsubscribe(p_endpoint text) returns jsonb language plpgsql security definer set search_path=public as $$
begin delete from public.push_subs where endpoint = p_endpoint; return jsonb_build_object('ok', true); end $$;

create or replace function public.push_set_prefs(p_endpoint text, p_prefs jsonb, p_lang text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.push_subs;
begin
  update public.push_subs set prefs = public.push_clean_prefs(p_prefs), lang = case when p_lang in ('ht','fr','en','ru') then p_lang else lang end, updated_at = now()
   where endpoint = p_endpoint returning * into r;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'unknown'); end if;
  return jsonb_build_object('ok', true, 'prefs', r.prefs, 'lang', r.lang);
end $$;

create or replace function public.push_get(p_endpoint text) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_build_object('ok', true, 'prefs', prefs, 'lang', lang, 'linked', uid is not null) from public.push_subs where endpoint = p_endpoint),
                  jsonb_build_object('ok', false)) $$;

-- ── Résolution des destinataires (réservé au serveur) ────────
create or replace function public.push_user_uids(p_uid text, p_email text, p_phone text) returns setof text language sql stable security definer set search_path=public as $$
  select p_uid where p_uid is not null
  union select c.uid from public.z_contacts c where p_email is not null and lower(c.email) = lower(p_email)
  union select c.uid from public.z_contacts c where public.z_phone8(p_phone) is not null and public.z_phone8(c.phone) = public.z_phone8(p_phone) $$;

create or replace function public.push_targets(p_aud text, p_uid text default null, p_email text default null, p_phone text default null, p_cat text default 'msg', p_partner uuid default null)
returns setof public.push_subs language plpgsql stable security definer set search_path=public as $$
begin
  return query
  select s.* from public.push_subs s
   where s.fails < 5
     and coalesce(s.prefs ->> p_cat, 'true') <> 'false'
     and case p_aud
       when 'all' then true
       when 'users' then s.uid is not null
       when 'drivers' then s.uid in (select d.user_uid from public.drivers d where d.active and d.user_uid is not null
                                      union select c.uid from public.drivers d join public.z_contacts c on lower(c.email) = lower(d.email) where d.active)
       when 'partners' then s.uid in (select p.owner_uid from public.partners p where p.active and p.owner_uid is not null
                                      union select c.uid from public.partners p join public.z_contacts c on lower(c.email) = lower(p.owner_email) where p.active)
       when 'partner' then s.uid in (select p.owner_uid from public.partners p where p.id = p_partner and p.owner_uid is not null
                                      union select c.uid from public.partners p join public.z_contacts c on lower(c.email) = lower(p.owner_email) where p.id = p_partner)
       when 'admins' then s.uid in (select c.uid from public.admin_emails a join public.z_contacts c on lower(c.email) = lower(a.email))
       when 'user' then s.uid in (select public.push_user_uids(p_uid, p_email, p_phone))
       else false end;
end $$;

create or replace function public.push_cron_ok(p_token text) returns boolean language sql stable security definer set search_path=public as $$
  select p_token is not null and exists (select 1 from public.push_cfg where k='cron_token' and v = p_token) $$;

-- ── Réservé à l'administrateur ───────────────────────────────
create or replace function public.push_admin_counts() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'all',      (select count(*) from public.push_targets('all',  null,null,null,'msg')),
    'users',    (select count(*) from public.push_targets('users', null,null,null,'msg')),
    'drivers',  (select count(*) from public.push_targets('drivers',null,null,null,'msg')),
    'partners', (select count(*) from public.push_targets('partners',null,null,null,'msg')),
    'admins',   (select count(*) from public.push_targets('admins',null,null,null,'msg')),
    'devices',  (select count(*) from public.push_subs)) into r;
  return r;
end $$;

create or replace function public.push_admin_find(p_q text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare q text := lower(trim(coalesce(p_q,'')));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if length(q) < 3 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select c.uid, c.name, c.email, c.phone, (select count(*) from public.push_subs s where s.uid = c.uid and s.fails < 5) as devices
      from public.z_contacts c
     where lower(coalesce(c.email,'')) like '%'||q||'%' or lower(coalesce(c.name,'')) like '%'||q||'%'
        or public.z_phone8(c.phone) = public.z_phone8(q) or c.uid = p_q
     order by c.updated_at desc limit 8) x), '[]'::jsonb);
end $$;

create or replace function public.push_admin_log(p_limit int default 30) returns setof public.push_log language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select * from public.push_log order by id desc limit least(greatest(coalesce(p_limit,30),1),100);
end $$;

create or replace function public.push_admin_get_settings() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_object_agg(key, value) from public.site_settings where key in ('zp_on','zp_enigme','zp_savais','zp_citation','zp_events','zp_quiet_from','zp_quiet_to')), '{}'::jsonb);
end $$;

create or replace function public.push_admin_set_setting(p_key text, p_value text) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_key not in ('zp_on','zp_enigme','zp_savais','zp_citation','zp_events','zp_quiet_from','zp_quiet_to') then raise exception 'bad_key'; end if;
  if p_key in ('zp_quiet_from','zp_quiet_to') then
    if p_value !~ '^([0-9]|1[0-9]|2[0-3])$' then raise exception 'bad_value'; end if;
  elsif p_value not in ('0','1') then raise exception 'bad_value'; end if;
  insert into public.site_settings(key,value,updated_at) values (p_key,p_value,now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- ── Appel interne de la fonction zpush (déclencheurs et cron) ─
create or replace function public.z_push_fire(p jsonb) returns void language plpgsql security definer set search_path=public, extensions as $$
declare tok text;
begin
  select v into tok from public.push_cfg where k = 'cron_token';
  if tok is null then return; end if;
  perform net.http_post(url := 'https://mzwibzvdcwapqrtbhxox.supabase.co/functions/v1/zpush',
    body := p, headers := jsonb_build_object('Content-Type','application/json','x-zpush-token', tok), timeout_milliseconds := 8000);
exception when others then null;
end $$;

-- ── Déclencheurs d'événements (ne bloquent jamais l'opération d'origine) ──
create or replace function public.z_push_t_wash() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if NEW.status = 'ready' and OLD.status is distinct from 'ready' then
    perform public.z_push_fire(jsonb_build_object('op','event','ev','wash_ready','phone',coalesce(NEW.phone, NEW.details->>'phone'),'dedup','wash:'||NEW.id));
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_wash on public.wash_records;
create trigger z_push_wash after update of status on public.wash_records for each row execute function public.z_push_t_wash();

create or replace function public.z_push_t_orders() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if NEW.status is distinct from OLD.status and NEW.status in ('accepted','refused','rejected') then
    perform public.z_push_fire(jsonb_build_object('op','event','ev', case when NEW.status='accepted' then 'order_accepted' else 'order_refused' end,
      'email',NEW.client_email,'phone',NEW.client_phone,'dedup','order:'||NEW.id||':'||NEW.status));
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_orders on public.orders;
create trigger z_push_orders after update of status on public.orders for each row execute function public.z_push_t_orders();

create or replace function public.z_push_t_rides() returns trigger language plpgsql security definer set search_path=public as $$
declare e text;
begin
  if TG_OP = 'INSERT' then
    if NEW.status not in ('done','cancelled') then
      perform public.z_push_fire(jsonb_build_object('op','event','ev','ride_new','dedup','ride_new:'||NEW.id));
    end if;
    return NEW;
  end if;
  if NEW.status is distinct from OLD.status then
    e := case NEW.status when 'accepted' then 'ride_accepted' when 'arrived' then 'ride_arrived' when 'done' then 'ride_done' when 'cancelled' then 'ride_cancelled' end;
    if e is not null then
      perform public.z_push_fire(jsonb_build_object('op','event','ev',e,'uid', case when e = 'ride_cancelled' then coalesce(NEW.driver_uid, null) else NEW.client_uid end,
        'email', case when e = 'ride_cancelled' then null else NEW.client_email end,'dedup','ride:'||NEW.id||':'||NEW.status));
    end if;
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_rides on public.rides;
create trigger z_push_rides after insert or update of status on public.rides for each row execute function public.z_push_t_rides();

create or replace function public.z_push_t_mo() returns trigger language plpgsql security definer set search_path=public as $$
declare e text;
begin
  if TG_OP = 'INSERT' then
    if NEW.partner_id is not null then
      perform public.z_push_fire(jsonb_build_object('op','event','ev','mo_new','partner',NEW.partner_id,'dedup','mo_new:'||NEW.id));
    end if;
    return NEW;
  end if;
  if NEW.status is distinct from OLD.status then
    e := case NEW.status when 'accepted' then 'mo_accepted' when 'ready' then 'mo_ready' end;
    if e is not null then
      perform public.z_push_fire(jsonb_build_object('op','event','ev',e,'uid',NEW.client_uid,'email',NEW.client_email,'phone',NEW.client_phone,'dedup','mo:'||NEW.id||':'||NEW.status));
    end if;
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_mo on public.move_orders;
create trigger z_push_mo after insert or update of status on public.move_orders for each row execute function public.z_push_t_mo();

create or replace function public.z_push_t_apps() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if TG_OP = 'INSERT' then
    perform public.z_push_fire(jsonb_build_object('op','event','ev','app_new','dedup','app_new:'||NEW.id));
    return NEW;
  end if;
  if NEW.status is distinct from OLD.status and NEW.status in ('approved','rejected') then
    perform public.z_push_fire(jsonb_build_object('op','event','ev', case when NEW.status='approved' then 'app_approved' else 'app_rejected' end,
      'uid',NEW.user_uid,'email',NEW.email,'phone',NEW.phone,'dedup','app:'||NEW.id||':'||NEW.status));
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_apps on public.applications;
create trigger z_push_apps after insert or update of status on public.applications for each row execute function public.z_push_t_apps();

create or replace function public.z_push_t_notif() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if NEW.target = 'admin' then
    perform public.z_push_fire(jsonb_build_object('op','event','ev','admin_note','title',left(coalesce(NEW.title,'Zetwal'),80),'body',left(coalesce(NEW.message,''),140),'dedup','notif:'||NEW.id));
  end if;
  return NEW;
exception when others then return NEW; end $$;
drop trigger if exists z_push_notif on public.notifications;
create trigger z_push_notif after insert on public.notifications for each row execute function public.z_push_t_notif();

-- ── Droits ───────────────────────────────────────────────────
revoke all on public.push_subs, public.push_log, public.push_cfg from anon, authenticated, public;
revoke execute on function public.push_targets(text,text,text,text,text,uuid), public.push_user_uids(text,text,text),
  public.push_cron_ok(text), public.z_push_fire(jsonb),
  public.z_push_t_wash(), public.z_push_t_orders(), public.z_push_t_rides(), public.z_push_t_mo(), public.z_push_t_apps(), public.z_push_t_notif()
  from public, anon, authenticated;
revoke execute on function public.push_admin_counts(), public.push_admin_find(text), public.push_admin_log(int),
  public.push_admin_get_settings(), public.push_admin_set_setting(text,text) from public, anon;
grant execute on function public.push_admin_counts(), public.push_admin_find(text), public.push_admin_log(int),
  public.push_admin_get_settings(), public.push_admin_set_setting(text,text) to authenticated;
grant execute on function public.push_public_key(), public.push_subscribe(text,text,text,text,jsonb,text),
  public.push_unsubscribe(text), public.push_set_prefs(text,jsonb,text), public.push_get(text) to anon, authenticated;

-- ── Planification : une fois par heure, la fonction décide quoi envoyer (heure de Port-au-Prince) ──
do $$ begin
  perform cron.unschedule('zpush_hourly');
exception when others then null; end $$;
select cron.schedule('zpush_hourly', '0 * * * *', $c$select public.z_push_fire('{"op":"cron"}'::jsonb)$c$);
