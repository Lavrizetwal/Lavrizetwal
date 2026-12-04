/* ═══════════════════════════════════════════════════════════════════
   Zetwal — File d'approbation des mouvements de points (4 déc. 2026)
   Frais d'attente, remboursements et compensations de colis (et plus tard annulations partenaire) passent par
   cette file :
     · chaque action est créée « pending » ; l'admin est prévenu tout de suite puis plusieurs fois (≈ toutes les 5 h) ;
     · l'admin peut Autoriser (exécution immédiate), Bloquer (suspend l'exécution automatique) ou Refuser ;
     · sans décision pendant 24 h, l'action s'exécute automatiquement ;
     · les personnes concernées sont informées que remboursements et compensations arrivent sous 48 h
       (marge de 24 h au-delà du délai automatique) ;
     · l'exécution des points est faite par la fonction serveur zsettle (compte de service Firestore, transaction atomique).
   ═════════════════════════════════════════════════════════════════════ */

create table if not exists public.z_pts_queue (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  ref_kind text,
  ref uuid,
  title text not null,
  moves jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'hold', 'running', 'done', 'insufficient', 'rejected', 'error')),
  created_at timestamptz not null default now(),
  release_at timestamptz not null default now() + interval '24 hours',
  retry_at timestamptz,
  attempts int not null default 0,
  reminders int not null default 0,
  last_reminder_at timestamptz,
  decided_by text,
  decided_at timestamptz,
  executed_at timestamptz,
  result jsonb,
  unique (kind, ref_kind, ref)
);
alter table public.z_pts_queue enable row level security;
revoke all on public.z_pts_queue from anon, authenticated;

/* ── Message aux personnes concernées (push, texte libre court) ── */
create or replace function public.z_pts_notify(p_uids text[], p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare u text[];
begin
  select array_agg(distinct x) into u from unnest(p_uids) x where x is not null and x <> '';
  if u is null then return; end if;
  perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'user_note', 'uids', to_jsonb(u), 'title', p_title, 'body', p_body));
end $$;
revoke all on function public.z_pts_notify(text[], text, text) from public, anon, authenticated;

/* ── Exécution : appelle la fonction serveur zsettle ── */
create or replace function public.z_pts_run() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare tok text;
begin
  select v into tok from public.push_cfg where k = 'cron_token';
  if tok is null then return; end if;
  perform net.http_post(url := 'https://mzwibzvdcwapqrtbhxox.supabase.co/functions/v1/zsettle',
    body := '{"op":"run"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-zpush-token', tok), timeout_milliseconds := 50000);
exception when others then null;
end $$;
revoke all on function public.z_pts_run() from public, anon, authenticated;

/* ── Création d'une action (interne) ── */
create or replace function public.z_pts_enqueue(p_kind text, p_ref_kind text, p_ref uuid, p_title text, p_moves jsonb, p_tell jsonb default '[]'::jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid; t jsonb;
begin
  insert into public.z_pts_queue(kind, ref_kind, ref, title, moves, reminders, last_reminder_at)
  values (p_kind, p_ref_kind, p_ref, p_title, p_moves, 1, now())
  on conflict (kind, ref_kind, ref) do nothing returning id into id_;
  if id_ is null then return null; end if;
  perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Points à autoriser',
    'body', left(p_title, 110) || ' — sans réponse, exécution automatique dans 24 h.', 'url', '/admin'));
  for t in select * from jsonb_array_elements(coalesce(p_tell, '[]'::jsonb)) loop
    perform public.z_pts_notify(array[t ->> 'uid'], coalesce(t ->> 'title', 'Mouvman pwen'), coalesce(t ->> 'body', ''));
  end loop;
  return id_;
end $$;
revoke all on function public.z_pts_enqueue(text, text, uuid, text, jsonb, jsonb) from public, anon, authenticated;

/* ── Cron (5 min) : rappels à l'admin, relance de l'exécuteur, alerte si bloqué ── */
create or replace function public.z_pts_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare n int; soon timestamptz; due int;
begin
  select count(*), min(release_at) into n, soon from public.z_pts_queue
   where status in ('pending', 'hold', 'insufficient', 'error')
     and reminders < 5 and (last_reminder_at is null or last_reminder_at < now() - interval '5 hours');
  if n > 0 then
    select count(*), min(release_at) filter (where status in ('pending', 'hold')) into n, soon from public.z_pts_queue where status in ('pending', 'hold', 'insufficient', 'error');
    perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Points en attente de ton autorisation',
      'body', n || ' action(s) de points à vérifier' || case when soon is not null and soon > now()
        then ' — la prochaine s''exécute automatiquement dans ' || greatest(1, ceil(extract(epoch from (soon - now())) / 3600))::int || ' h.' else '.' end,
      'url', '/admin'));
    update public.z_pts_queue set reminders = reminders + 1, last_reminder_at = now()
     where status in ('pending', 'hold', 'insufficient', 'error') and reminders < 5 and (last_reminder_at is null or last_reminder_at < now() - interval '5 hours');
  end if;
  select count(*) into due from public.z_pts_queue
   where status = 'approved' or (status = 'pending' and release_at <= now()) or (status = 'insufficient' and retry_at <= now() and attempts < 4);
  if due > 0 then perform public.z_pts_run(); end if;
  return due;
end $$;
revoke all on function public.z_pts_tick() from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from cron.job where jobname = 'pts_tick') then
    perform cron.schedule('pts_tick', '*/5 * * * *', 'select public.z_pts_tick()');
  end if;
end $$;

/* ── Pour l'exécuteur (clé service uniquement) ── */
create or replace function public.z_pts_claim() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  with c as (
    select id from public.z_pts_queue
     where status = 'approved' or (status = 'pending' and release_at <= now()) or (status = 'insufficient' and retry_at <= now() and attempts < 4)
     order by created_at limit 20 for update skip locked),
  u as (
    update public.z_pts_queue q set status = 'running', attempts = attempts + 1,
      decided_by = coalesce(q.decided_by, case when q.status = 'pending' then 'auto' end), decided_at = coalesce(q.decided_at, now())
     from c where q.id = c.id returning q.id, q.kind, q.ref_kind, q.ref, q.title, q.moves)
  select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb) into r from u;
  return r;
end $$;

create or replace function public.z_pts_result(p_id uuid, p_status text, p_result jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare q record; st text := p_status;
begin
  select * into q from public.z_pts_queue where id = p_id for update;
  if not found then return; end if;
  if st = 'insufficient' and q.attempts >= 4 then st := 'error'; end if;
  update public.z_pts_queue set status = st, result = p_result,
    executed_at = case when st = 'done' then now() else executed_at end,
    retry_at = case when st = 'insufficient' then now() + interval '24 hours' else retry_at end
   where id = p_id;
  if st = 'done' and q.kind = 'wait_fee' and q.ref_kind = 'wait' then
    update public.z_waits set charged = true, charged_at = now() where id = q.ref;
  end if;
end $$;
revoke all on function public.z_pts_claim() from public, anon, authenticated;
revoke all on function public.z_pts_result(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.z_pts_claim() to service_role;
grant execute on function public.z_pts_result(uuid, text, jsonb) to service_role;

/* ── Admin ── */
create or replace function public.pts_queue_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.z_staff(array['cashpay'])) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'moves', moves, 'status', status, 'created_at', created_at,
      'release_at', release_at, 'hours_left', greatest(0, ceil(extract(epoch from (release_at - now())) / 3600))::int,
      'attempts', attempts, 'reminders', reminders, 'executed_at', executed_at, 'decided_by', decided_by, 'result', result) order by created_at desc)
    from (select * from public.z_pts_queue order by created_at desc limit 200) x), '[]'::jsonb));
end $$;

create or replace function public.pts_queue_decide(p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.is_admin() or public.z_staff(array['cashpay'])) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_action = 'approve' then
    update public.z_pts_queue set status = 'approved', decided_by = public.z_uid(), decided_at = now()
     where id = p_id and status in ('pending', 'hold', 'insufficient', 'error');
  elsif p_action = 'hold' then
    update public.z_pts_queue set status = 'hold', decided_by = public.z_uid(), decided_at = now() where id = p_id and status = 'pending';
  elsif p_action = 'reject' then
    update public.z_pts_queue set status = 'rejected', decided_by = public.z_uid(), decided_at = now() where id = p_id and status in ('pending', 'hold', 'insufficient', 'error');
  else return jsonb_build_object('ok', false, 'error', 'action'); end if;
  get diagnostics n = row_count;
  if n > 0 and p_action = 'approve' then perform public.z_pts_run(); end if;
  return jsonb_build_object('ok', n > 0);
end $$;
grant execute on function public.pts_queue_list(), public.pts_queue_decide(uuid, text) to authenticated;
revoke execute on function public.pts_queue_list(), public.pts_queue_decide(uuid, text) from anon;

/* ═══ Branchement : attente et colis passent par la file ═══ */

/* attente terminée → débit du client + part du chauffeur */
create or replace function public.z_wait_enqueue(p_wait uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w record;
begin
  select * into w from public.z_waits where id = p_wait;
  if not found or w.fee <= 0 or w.client_uid is null then return; end if;
  perform public.z_pts_enqueue('wait_fee', 'wait', w.id,
    'Frais d''attente ' || w.fee || ' G (client → chauffeur ' || w.driver_share || ' G, Zetwal ' || w.zetwal_share || ' G)',
    jsonb_build_array(
      jsonb_build_object('uid', w.client_uid, 'delta', -w.fee, 'kind', 'wait_fee', 'reason', 'Frè datant', 'note', 'Datant ' || (w.sec / 60) || ' min ' || (w.sec % 60) || ' s', 'cname', 'Zetwal'),
      jsonb_build_object('uid', w.driver_uid, 'delta', w.driver_share, 'kind', 'wait_share', 'reason', 'Pati chofè nan datant', 'note', 'Datant kliyan an', 'cname', 'Zetwal')),
    jsonb_build_array(
      jsonb_build_object('uid', w.client_uid, 'title', 'Frè datant ' || w.fee || ' G', 'body', 'Pwen yo ap retire nan kont ou nan 48 è maksimòm.'),
      jsonb_build_object('uid', w.driver_uid, 'title', 'Pati w nan datant lan', 'body', 'Ou pral resevwa ' || w.driver_share || ' G nan 48 è maksimòm.')));
end $$;
revoke all on function public.z_wait_enqueue(uuid) from public, anon, authenticated;

create or replace function public.z_wait_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.fee > 0 then perform public.z_wait_enqueue(new.id); end if;
  return null;
end $$;
drop trigger if exists z_wait_after_t on public.z_waits;
create trigger z_wait_after_t after insert on public.z_waits for each row execute function public.z_wait_after();

/* règlement d'un colis expiré → remboursement client / gain partenaire */
create or replace function public.z_parcel_expire() returns integer
language plpgsql security definer set search_path = public as $$
declare p record; o record; b numeric; sh numeric; cl numeric; n int := 0; rate numeric; pu text; mv jsonb; tell jsonb; gain numeric; refund numeric;
begin
  select coalesce(nullif(value, '')::numeric, 1) into rate from public.site_settings where key = 'move_points_rate';
  if rate is null or rate <= 0 then rate := 1; end if;
  for p in select * from public.z_parcels where status in ('held', 'redelivery') and expires_at <= now() for update skip locked loop
    select subtotal, commission, paid_with, points_used, partner_name into o from public.move_orders where id = p.order_id;
    b := coalesce((o.commission ->> 'base_total')::numeric, o.subtotal, 0);
    sh := coalesce(b + (o.commission ->> 'markup_total')::numeric, o.subtotal, 0);
    cl := round(sh * 0.05, 2);
    insert into public.z_parcel_settle(order_id, base, shown, client_loss, client_refund, partner_gain, zetwal_gain)
    values (p.order_id, b, sh, cl, sh - cl, round(b * 0.02, 2), cl - round(b * 0.02, 2)) on conflict do nothing;
    update public.z_parcels set status = 'expired', closed_at = now(), closed_by = 'auto' where order_id = p.order_id;
    select owner_uid into pu from public.partners where id = p.partner_id;
    gain := round(round(b * 0.02, 2) / rate, 2);
    mv := '[]'::jsonb; tell := '[]'::jsonb;
    if o.paid_with = 'pwen' and coalesce(o.points_used, 0) > 0 then
      refund := round((sh - cl) / rate, 2);
      mv := mv || jsonb_build_object('uid', p.client_uid, 'delta', refund, 'kind', 'parcel_refund', 'reason', 'Ranbousman kolis pa ranmase', 'note', 'Pri atik la mwens 5 %', 'cname', 'Zetwal');
      tell := tell || jsonb_build_object('uid', p.client_uid, 'title', 'Kolis ou pa t ranmase', 'body', 'Ou pral resevwa ' || refund || ' G tounen (pri atik la mwens 5 %) nan 48 è maksimòm.');
    else
      mv := mv || jsonb_build_object('uid', p.client_uid, 'delta', -round(cl / rate, 2), 'kind', 'parcel_penalty', 'reason', 'Penalite kolis pa ranmase', 'note', '5 % pri atik la', 'cname', 'Zetwal');
      tell := tell || jsonb_build_object('uid', p.client_uid, 'title', 'Kolis ou pa t ranmase', 'body', 'Penalite 5 % (' || round(cl / rate, 2) || ' G) ap retire nan kont ou nan 48 è maksimòm.');
    end if;
    if pu is not null and gain > 0 then
      mv := mv || jsonb_build_object('uid', pu, 'delta', gain, 'kind', 'parcel_gain', 'reason', 'Kliyan pa t ranmase kolis la', 'note', '2 % pri ou a', 'cname', 'Zetwal');
      tell := tell || jsonb_build_object('uid', pu, 'title', 'Kolis kliyan an retounen', 'body', 'Ou reprann pwodui a epi ou pral resevwa ' || gain || ' G (2 %) nan 48 è maksimòm.');
    end if;
    perform public.z_pts_enqueue('parcel_settle', 'order', p.order_id, 'Colis non récupéré : client ' || case when o.paid_with = 'pwen' then '+' || round((sh - cl) / rate, 2) || ' G (remboursement)' else '−' || round(cl / rate, 2) || ' G (pénalité)' end || ', partenaire ' || coalesce(o.partner_name, '') || ' +' || gain || ' G', mv, tell);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.z_parcel_expire() from public, anon, authenticated;
