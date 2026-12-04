-- Zetwal — procédure IA → admin → sanction à 3 niveaux (approuvée par Mike le 4 déc. 2026)
-- 1. Alerte IA : revue admin sous 24 h, retrait PROVISOIRE de l'article (déjà « pending »), pas du compte.
-- 2. Indice sérieux : suspension du compte, message au partenaire, 48 h pour s'expliquer, paiements gelés (pas confisqués).
-- 3. Confirmé : résiliation + dossier pour signalement aux autorités par Zetwal ; le partenaire est informé.
-- Réintégration si l'explication est acceptée (sans exiger de police).

create table if not exists public.z_partner_cases (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  level int not null check (level in (1, 2, 3)),
  status text not null default 'open' check (status in ('open', 'cleared', 'terminated')),
  reason text not null, item_id uuid,
  explain_by timestamptz, partner_reply text, replied_at timestamptz,
  reported_at timestamptz, history jsonb not null default '[]'::jsonb,
  created_by text, created_at timestamptz not null default now(), closed_at timestamptz, last_remind_day date
);
alter table public.z_partner_cases enable row level security;
revoke all on public.z_partner_cases from anon, authenticated;
create index if not exists z_partner_cases_open on public.z_partner_cases(partner_id) where status = 'open';

create or replace function public.z_case_ok() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.z_staff(array['partners']) $$;

create or replace function public.z_partner_uid(p_pid uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(p.owner_uid, (select c.uid from public.z_contacts c where lower(c.email) = lower(p.owner_email) limit 1)) from public.partners p where p.id = p_pid $$;
revoke all on function public.z_partner_uid(uuid) from public, anon, authenticated;

/* paiements gelés tant qu'un dossier de niveau 2/3 est ouvert (ou résilié) */
create or replace function public.z_partner_frozen(p_pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.z_partner_cases where partner_id = p_pid and ((status = 'open' and level >= 2) or status = 'terminated')) $$;
revoke all on function public.z_partner_frozen(uuid) from public, anon, authenticated;

create or replace function public.case_open(p_partner uuid, p_level int, p_reason text, p_item uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare id_ uuid; u text; r text := left(btrim(coalesce(p_reason, '')), 600);
begin
  if not public.z_case_ok() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_level not in (1, 2) or length(r) < 5 then return jsonb_build_object('ok', false, 'error', 'params'); end if;
  if exists (select 1 from public.z_partner_cases where partner_id = p_partner and status = 'open' and level >= p_level) then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  update public.z_partner_cases set status = 'cleared', closed_at = now(), history = history || jsonb_build_object('at', now(), 'by', public.z_uid(), 'what', 'remplacé par un niveau supérieur')
   where partner_id = p_partner and status = 'open' and level < p_level;
  insert into public.z_partner_cases(partner_id, level, reason, item_id, explain_by, created_by, history)
  values (p_partner, p_level, r, p_item, case when p_level = 2 then now() + interval '48 hours' end, public.z_uid(),
          jsonb_build_array(jsonb_build_object('at', now(), 'by', public.z_uid(), 'what', 'ouverture niveau ' || p_level, 'reason', r))) returning id into id_;
  if p_level = 1 and p_item is not null then
    update public.partner_items set available = false where id = p_item and partner_id = p_partner;   -- retrait provisoire de l'article seulement
  elsif p_level = 2 then
    update public.partners set active = false where id = p_partner;                                      -- suspension du compte
    update public.partner_items set available = false where partner_id = p_partner;
    u := public.z_partner_uid(p_partner);
    if u is not null then
      perform public.z_pts_notify(array[u], 'Kont patnè ou sispann pou kounye a', 'Zetwal bezwen eksplikasyon ou. Ou gen 48 è pou reponn (prèv : fakti, founisè, foto). Peman yo jele, yo pa konfiske.', '/taxi');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', id_);
end $$;

create or replace function public.case_decide(p_id uuid, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.z_partner_cases; u text; n text := left(btrim(coalesce(p_note, '')), 600);
begin
  if not public.z_case_ok() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into c from public.z_partner_cases where id = p_id for update;
  if not found or c.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'state'); end if;
  u := public.z_partner_uid(c.partner_id);
  if p_action = 'clear' then
    update public.z_partner_cases set status = 'cleared', closed_at = now(), history = history || jsonb_build_object('at', now(), 'by', public.z_uid(), 'what', 'explication acceptée', 'note', n) where id = p_id;
    update public.partners set active = true where id = c.partner_id;
    update public.partner_items set available = true where partner_id = c.partner_id and status = 'approved' and (c.level = 2 or id = c.item_id);
    if u is not null then perform public.z_pts_notify(array[u], 'Kont patnè ou reaktive', 'Zetwal aksepte eksplikasyon ou. Kont ou ak peman ou yo disponib ankò.', '/taxi'); end if;
  elsif p_action = 'terminate' then
    update public.z_partner_cases set level = 3, status = 'terminated', closed_at = now(), history = history || jsonb_build_object('at', now(), 'by', public.z_uid(), 'what', 'résiliation (confirmé)', 'note', n) where id = p_id;
    update public.partners set active = false where id = c.partner_id;
    update public.partner_items set available = false where partner_id = c.partner_id;
    if u is not null then perform public.z_pts_notify(array[u], 'Kontra patnè ou fini', 'Zetwal fini kontra ou a apre konfimasyon yon pwoblèm grav. Zetwal ka siyale dosye a bay otorite yo.', '/taxi'); end if;
  else return jsonb_build_object('ok', false, 'error', 'action'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.case_mark_reported(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_case_ok() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  update public.z_partner_cases set reported_at = now(), history = history || jsonb_build_object('at', now(), 'by', public.z_uid(), 'what', 'signalé aux autorités') where id = p_id and status = 'terminated' and reported_at is null;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.case_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_case_ok() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true,
    'partners', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active) order by name) from public.partners), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'partner_id', c.partner_id, 'partner', p.name, 'level', c.level, 'status', c.status, 'reason', c.reason,
        'explain_by', c.explain_by, 'hours_left', case when c.explain_by is not null then greatest(0, ceil(extract(epoch from (c.explain_by - now())) / 3600))::int end,
        'partner_reply', c.partner_reply, 'replied_at', c.replied_at, 'reported_at', c.reported_at, 'created_at', c.created_at, 'history', c.history) order by c.created_at desc)
      from public.z_partner_cases c join public.partners p on p.id = c.partner_id), '[]'::jsonb));
end $$;

/* dossier à transmettre aux autorités (résumé exportable) */
create or replace function public.case_dossier(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.z_partner_cases;
begin
  if not public.z_case_ok() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into c from public.z_partner_cases where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  return jsonb_build_object('ok', true, 'case', to_jsonb(c),
    'partner', (select jsonb_build_object('id', id, 'name', name, 'address', address, 'phone', phone, 'owner_email', owner_email) from public.partners where id = c.partner_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'price', i.price, 'status', i.status, 'admin_note', i.admin_note)) from public.partner_items i where i.partner_id = c.partner_id), '[]'::jsonb),
    'orders_count', (select count(*) from public.move_orders where partner_id = c.partner_id));
end $$;

/* côté partenaire : voir son dossier ouvert et répondre */
create or replace function public.partner_case_mine() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('id', c.id, 'level', c.level, 'status', c.status, 'reason', c.reason, 'explain_by', c.explain_by,
            'hours_left', case when c.explain_by is not null then greatest(0, ceil(extract(epoch from (c.explain_by - now())) / 3600))::int end, 'partner_reply', c.partner_reply)
          from public.z_partner_cases c where c.partner_id in (select public.z_partner_ids()) and c.status in ('open', 'terminated') order by c.created_at desc limit 1), 'null'::jsonb)
$$;

create or replace function public.partner_case_reply(p_reply text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r text := left(btrim(coalesce(p_reply, '')), 2000); n int;
begin
  if not public.z_authed() or length(r) < 5 then return jsonb_build_object('ok', false, 'error', 'params'); end if;
  update public.z_partner_cases set partner_reply = r, replied_at = now(), history = history || jsonb_build_object('at', now(), 'what', 'explication du partenaire')
   where partner_id in (select public.z_partner_ids()) and status = 'open' and level = 2;
  get diagnostics n = row_count;
  if n > 0 then perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Explication d''un partenaire', 'body', 'Un partenaire suspendu a répondu : à examiner dans Admin > Sanctions.', 'url', '/admin')); end if;
  return jsonb_build_object('ok', n > 0);
end $$;

/* rappels : revue IA > 24 h, délai de 48 h dépassé sans décision (1 push admin par jour) */
create or replace function public.z_case_tick() returns text
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Port-au-Prince')::date; k text := 'cases:' || d; npend int; nover int;
begin
  insert into public.z_runs(key) values (k) on conflict do nothing;
  if not found then return 'dejafait'; end if;
  select count(*) into npend from public.partner_items where status = 'pending' and created_at < now() - interval '24 hours';
  select count(*) into nover from public.z_partner_cases where status = 'open' and level = 2 and explain_by < now();
  if npend > 0 then perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Revue IA en retard', 'body', npend || ' article(s) en attente depuis plus de 24 h (retrait provisoire).', 'url', '/admin#shopmod')); end if;
  if nover > 0 then perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Sanction à trancher', 'body', nover || ' dossier(s) partenaire : les 48 h d''explication sont écoulées.', 'url', '/admin')); end if;
  return npend || '/' || nover;
end $$;
revoke all on function public.z_case_tick() from public, anon, authenticated;

grant execute on function public.case_open(uuid, int, text, uuid), public.case_decide(uuid, text, text), public.case_mark_reported(uuid), public.case_list(), public.case_dossier(uuid), public.partner_case_mine(), public.partner_case_reply(text) to authenticated;
revoke execute on function public.case_open(uuid, int, text, uuid), public.case_decide(uuid, text, text), public.case_mark_reported(uuid), public.case_list(), public.case_dossier(uuid), public.partner_case_mine(), public.partner_case_reply(text) from anon;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('case_tick', '11 15 * * *', 'select public.z_case_tick()'); end if;
end $$;

/* gel des paiements : withdrawal_pay refuse tant que le partenaire est gelé */
do $$
declare d text;
begin
  select pg_get_functiondef('public.withdrawal_pay'::regproc) into d;
  if d not like '%z_partner_frozen%' then
    d := replace(d, 'if now() < w.pay_after then', 'if w.partner_id is not null and public.z_partner_frozen(w.partner_id) then return jsonb_build_object(''ok'', false, ''error'', ''frozen''); end if;' || E'\n  ' || 'if now() < w.pay_after then');
    execute d;
  end if;
end $$;
