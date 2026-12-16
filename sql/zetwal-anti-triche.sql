-- Zetwal — garde-fous anti-triche (IA / robots) — 2026-12-16
-- Réglages (site_settings): zj_max_hour (25), zj_max_day (120), zj_min_think_ms etc.

create table if not exists public.zj_risk (
  id bigserial primary key,
  uid text not null,
  game text,
  kind text not null,
  detail jsonb,
  created_at timestamptz not null default now()
);
alter table public.zj_risk enable row level security;
revoke all on public.zj_risk from anon, authenticated;
create index if not exists zj_risk_uid_idx on public.zj_risk(uid, created_at desc);

create or replace function public.zj_flag(p_uid text, p_game text, p_kind text, p_detail jsonb default null)
returns void language sql security definer set search_path to 'public' as
$$ insert into public.zj_risk(uid, game, kind, detail) values (p_uid, p_game, p_kind, p_detail); $$;
revoke all on function public.zj_flag(text,text,text,jsonb) from public, anon, authenticated;

-- Cadence + plafond quotidien commun (Gomoku, Ludo) à chaque ouverture de partie
create or replace function public.zj_guard_session() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare h int; d int; mh int; md int; cap int; tn int;
begin
  mh := coalesce(nullif(public.zj_setting('zj_max_hour','25'),'')::int, 25);
  md := coalesce(nullif(public.zj_setting('zj_max_day','120'),'')::int, 120);
  select count(*) filter (where started_at > now() - interval '1 hour'),
         count(*) filter (where started_at > now() - interval '24 hours')
    into h, d from public.zj_session where uid = new.uid;
  if h >= mh or d >= md then
    perform public.zj_flag(new.uid, new.game, 'rate', jsonb_build_object('hour', h, 'day', d));
    raise exception 'trop_vite';
  end if;
  if new.game in ('gomoku','ludo') then
    cap := coalesce(nullif(public.zj_setting('zj_cap_day','300'),'')::int, 300);
    select coalesce(sum(net) filter (where net > 0), 0) into tn from public.zj_result
      where uid = new.uid and game <> 'salon' and (created_at at time zone 'America/Port-au-Prince')::date = public.zj_today();
    if tn >= cap and not (new.game = 'gomoku' and public.zg_exempt()) then raise exception 'plafond'; end if;
  end if;
  return new;
end $$;
drop trigger if exists zj_guard_session_t on public.zj_session;
create trigger zj_guard_session_t before insert on public.zj_session for each row execute function public.zj_guard_session();

-- Journal des résultats anormaux (taux de victoire)
create or replace function public.zj_result_watch() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare w int; t int;
begin
  if new.flagged then perform public.zj_flag(new.uid, new.game, 'flagged', jsonb_build_object('rid', new.id, 'ms', new.duration_ms)); end if;
  if new.game in ('gomoku','ludo','duel','sudoku') and new.level >= 3 then
    select count(*) filter (where won), count(*) into w, t from (select won from public.zj_result where uid = new.uid and game = new.game and level >= 3 order by created_at desc limit 15) x;
    if t >= 12 and w::numeric / t >= 0.95 then perform public.zj_flag(new.uid, new.game, 'winrate', jsonb_build_object('w', w, 't', t)); end if;
  end if;
  return new;
end $$;
drop trigger if exists zj_result_watch_t on public.zj_result;
create trigger zj_result_watch_t after insert on public.zj_result for each row execute function public.zj_result_watch();

-- DUEL : temps plausibles + régularité de robot
create or replace function public.zj_fin_duel(s zj_session, p_status text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  qs jsonb := s.data->'qs'; an jsonb := coalesce(s.data->'ans','[]'::jsonb); n int := jsonb_array_length(s.data->'qs');
  i int; q jsonb; a jsonb; lv int; sum_lvl int := 0; pts int := 0; corr int := 0; wr int := 0; bonus int := 0; gross int; delta int; net int;
  flagged boolean := false; tms bigint := 0; cnt int := 0; bal int; st text := p_status; rev jsonb := '[]'::jsonb; c int; ok boolean; dur int; won boolean; gain int; lost int;
  fast int := 0; ms int; sq numeric := 0; mean numeric; cv numeric; why text;
begin
  for i in 0..n-1 loop
    q := qs->i; a := an->i; lv := (q->>'lvl')::int; sum_lvl := sum_lvl + lv;
    c := case when a is null then -1 else (a->>'c')::int end;
    ok := (c = (q->>'ans')::int);
    if ok then pts := pts + lv; corr := corr + 1; else pts := pts - lv; wr := wr + 1; end if;
    if a is not null and c >= 0 then ms := (a->>'ms')::int; tms := tms + ms; cnt := cnt + 1; if ms < 600 then fast := fast + 1; end if; end if;
    rev := rev || jsonb_build_array(jsonb_build_object('i', i, 'cat', (q->>'cat')::int, 'lvl', lv, 'q', q->>'q', 'show', q->>'show', 'opts', q->'opts', 'ans', (q->>'ans')::int, 'c', c, 'ok', ok, 'bid', q->'bid'));
  end loop;
  if p_status = 'done' and corr = n then bonus := floor(sum_lvl::numeric / n + 0.5)::int; end if;
  gross := pts + bonus;
  if p_status = 'done' and cnt >= 5 then
    mean := tms::numeric / cnt;
    for i in 0..n-1 loop a := an->i; if a is not null and (a->>'c')::int >= 0 then sq := sq + power((a->>'ms')::numeric - mean, 2); end if; end loop;
    cv := case when mean > 0 then sqrt(sq / cnt) / mean else 1 end;
    if corr >= 8 and mean < 1000 then why := 'moyenne'; end if;
    if fast >= 3 and corr >= 6 then why := coalesce(why,'') || ' rapides'; end if;
    if cnt >= 8 and corr >= 8 and cv < 0.12 then why := coalesce(why,'') || ' regulier'; end if;
    if why is not null then flagged := true; st := 'review'; perform public.zj_flag(s.uid, 'duel', 'duel_timing', jsonb_build_object('why', why, 'mean', round(mean), 'cv', round(cv,3), 'fast', fast, 'corr', corr, 'sid', s.id)); end if;
  end if;
  delta := case when flagged then least(gross, 0) else gross end;
  if delta <> 0 then bal := public.zj_move(s.uid, delta, 'duel_settle', s.id::text, 'Duel Mental'); else bal := public.zj_balance(s.uid); end if;
  net := delta - s.entry;
  gain := greatest(delta, 0); lost := s.entry + greatest(-delta, 0);
  won := (not flagged) and net > 0;
  dur := (extract(epoch from (now() - s.started_at)) * 1000)::int;
  update public.zj_session set status = st, finished_at = now() where id = s.id;
  insert into public.zj_result(id, uid, pseudo, game, level, cat, mode, status, won, flagged, entry, gain, lost, net, errors, correct, wrong, duration_ms, score)
  values (s.id, s.uid, public.zj_pseudo_of(s.uid), 'duel', s.level, s.cat, s.mode, st, won, flagged, s.entry, gain, lost, net, wr, corr, wr, dur, greatest(gross, 0));
  return jsonb_build_object('over', true, 'status', st, 'won', won, 'review_hold', flagged, 'points', pts, 'bonus', bonus, 'gross', gross,
    'entry', s.entry, 'net', net, 'correct', corr, 'wrong', wr, 'ms', dur, 'balance', bal, 'review', rev, 'mode', s.mode);
end $function$;

-- SUDOKU : horodatage de chaque bonne case + analyse du rythme
create or replace function public.zj_sudoku_move(p_sid uuid, p_cell integer, p_val integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_uid text := public.zj_ensure(); s public.zj_session; lv public.zj_level%rowtype; cur text; sol text; pz text; bal int; fin jsonb;
begin
  select * into s from public.zj_session where id = p_sid and uid = v_uid and game = 'sudoku' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee', 'status', s.status); end if;
  if now() > s.deadline + interval '2 seconds' then fin := public.zj_fin_sudoku(s, 'timeout'); return fin || jsonb_build_object('ok', true, 'right', false); end if;
  if p_cell is null or p_cell < 0 or p_cell > 80 or p_val is null or p_val < 1 or p_val > 9 then return jsonb_build_object('ok', false, 'error', 'valeur'); end if;
  pz := s.data->>'puzzle'; sol := s.data->>'solution'; cur := s.data->>'cur';
  if substr(pz, p_cell + 1, 1) <> '0' then return jsonb_build_object('ok', false, 'error', 'case'); end if;
  select * into lv from public.zj_level where game = 'sudoku' and level = s.level;
  if substr(sol, p_cell + 1, 1)::int = p_val then
    cur := substr(cur, 1, p_cell) || p_val::text || substr(cur, p_cell + 2);
    update public.zj_session set data = jsonb_set(jsonb_set(data, '{cur}', to_jsonb(cur)), '{mt}',
      coalesce(data->'mt', '[]'::jsonb) || to_jsonb((extract(epoch from (now() - s.started_at)) * 1000)::int)) where id = s.id returning * into s;
    if position('0' in cur) = 0 then
      fin := public.zj_fin_sudoku(s, 'won');
      return fin || jsonb_build_object('ok', true, 'right', true);
    end if;
    return jsonb_build_object('ok', true, 'right', true, 'blanks_left', length(cur) - length(replace(cur, '0', '')));
  end if;
  bal := public.zj_move(v_uid, -lv.err_cost, 'sudoku_error', s.id::text, 'Erreur Sudoku');
  update public.zj_session set errors = errors + 1 where id = s.id returning * into s;
  if s.errors >= coalesce((s.data->>'maxerr')::int, 3) then
    fin := public.zj_fin_sudoku(s, 'lost');
    return fin || jsonb_build_object('ok', true, 'right', false, 'cost', lv.err_cost);
  end if;
  return jsonb_build_object('ok', true, 'right', false, 'errors', s.errors, 'cost', lv.err_cost, 'balance', bal);
end $function$;

create or replace function public.zj_fin_sudoku(s zj_session, p_status text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare lv public.zj_level%rowtype; dur int; errc int; gain int := 0; flagged boolean := false; net int; lost int; score int := 0; bal int; blanks int; st text := p_status;
  g numeric[]; ng int; med numeric; low int; mean numeric; sq numeric := 0; cv numeric; why text; x numeric;
begin
  select * into lv from public.zj_level where game = 'sudoku' and level = s.level;
  dur := (extract(epoch from (now() - s.started_at)) * 1000)::int;
  errc := s.errors * lv.err_cost;
  blanks := coalesce((s.data->>'blanks')::int, lv.blanks);
  if p_status = 'won' then
    if dur < blanks * 1300 then why := 'duree'; end if;
    select array_agg(d order by o) into g from (select (v::numeric - coalesce(lag(v::numeric) over (order by o), 0)) d, o from jsonb_array_elements_text(coalesce(s.data->'mt','[]'::jsonb)) with ordinality t(v,o)) z;
    ng := coalesce(array_length(g,1),0);
    if ng >= 8 then
      select percentile_cont(0.5) within group (order by u) into med from unnest(g) u;
      select count(*) into low from unnest(g) u where u < 350;
      mean := (select avg(u) from unnest(g) u);
      foreach x in array g loop sq := sq + power(x - mean, 2); end loop;
      cv := case when mean > 0 then sqrt(sq / ng) / mean else 1 end;
      if med < 700 then why := coalesce(why,'') || ' mediane'; end if;
      if low >= 5 then why := coalesce(why,'') || ' rafale'; end if;
      if ng >= 12 and cv < 0.18 then why := coalesce(why,'') || ' regulier'; end if;
    end if;
    if why is not null then flagged := true; st := 'review'; perform public.zj_flag(s.uid, 'sudoku', 'sudoku_timing', jsonb_build_object('why', why, 'dur', dur, 'blanks', blanks, 'cv', round(coalesce(cv,0),3), 'sid', s.id)); else gain := lv.gain; end if;
    net := gain - lv.entry - errc;
    lost := lv.entry + errc;
    score := greatest(0, (array[100,250,500,1000,2500])[s.level] + (greatest(0, lv.time_s * 1000 - dur) / 1000) * s.level - 25 * s.errors);
  else
    net := -(lv.entry + errc);
    lost := lv.entry + errc;
  end if;
  if gain > 0 then bal := public.zj_move(s.uid, gain, 'sudoku_gain', s.id::text, 'Sudoku ' || lv.label);
  else bal := public.zj_balance(s.uid); end if;
  update public.zj_session set status = st, finished_at = now() where id = s.id;
  insert into public.zj_result(id, uid, pseudo, game, level, cat, mode, status, won, flagged, entry, gain, lost, net, errors, correct, wrong, duration_ms, score)
  values (s.id, s.uid, public.zj_pseudo_of(s.uid), 'sudoku', s.level, null, null, st, p_status = 'won' and not flagged, flagged, lv.entry, gain, lost, net, s.errors, null, null, dur, score);
  return jsonb_build_object('over', true, 'status', st, 'won', p_status = 'won' and not flagged, 'review', flagged, 'gain', gain, 'lost', lost, 'net', net, 'errors', s.errors, 'ms', dur, 'score', score, 'balance', bal);
end $function$;

-- GOMOKU : victoire trop rapide (niveau >= 3) → mise en vérification, gain retenu
create or replace function public.zg_settle(s zj_session, p_status text, p_last integer default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare lv public.zg_level; pay int := 0; hf int; carry int := 0; bal int; net int; ent int := s.entry; st text := p_status; won boolean := p_status = 'won'; lostn int := 0; blk boolean := false;
  hold boolean := false; pm int; dms bigint; holdpay int := 0;
begin
  select * into lv from public.zg_level where level = s.level;
  dms := least((extract(epoch from (now() - s.started_at)) * 1000)::bigint, 2000000000);
  pm := greatest(jsonb_array_length(coalesce(s.data->'moves','[]'::jsonb)) / 2, 1);
  if st = 'won' and lv.level >= 3 and pm >= 8 and (dms / pm) < 1000 and not public.zg_exempt() then
    hold := true; won := false; holdpay := lv.win_half / 2;
    perform public.zj_flag(s.uid, 'gomoku', 'gomoku_timing', jsonb_build_object('ms_per_move', dms / pm, 'moves', pm, 'level', s.level, 'sid', s.id));
  end if;
  if hold then
    st := 'review'; bal := public.zj_balance(s.uid);
  elsif st = 'won' then
    insert into public.zg_half(uid, half) values (s.uid, 0) on conflict do nothing;
    select h.half into carry from public.zg_half h where h.uid = s.uid for update;
    hf := coalesce(carry, 0) + lv.win_half; pay := hf / 2;
    update public.zg_half h set half = hf % 2 where h.uid = s.uid;
    bal := public.zj_move(s.uid, pay, 'gomoku_win', s.id::text, 'Gomoku ' || lv.name);
  elsif st = 'draw' then
    pay := ent; bal := public.zj_move(s.uid, ent, 'gomoku_refund', s.id::text, 'Gomoku ' || lv.name || ' : nulle, mise rendue');
  else
    bal := public.zj_balance(s.uid);
  end if;
  net := case when hold then -ent when st = 'won' then pay - ent when st = 'draw' then 0 else -ent end;
  lostn := case when hold then ent when st in ('lost', 'forfeit', 'timeout') then ent else 0 end;
  update public.zj_session set status = st, finished_at = now() where id = s.id;
  insert into public.zj_result(id, uid, pseudo, game, level, mode, status, won, flagged, entry, gain, lost, net, errors, duration_ms, score)
  values (s.id, s.uid, public.zj_pseudo_of(s.uid), 'gomoku', s.level, 'ia', st, won, hold, ent, case when won then pay else 0 end, lostn, net, 0,
          dms::int, case when won then pay when hold then holdpay else 0 end);
  if lostn > 0 and not hold and lv.level >= 6 and not public.zg_exempt() then
    if exists (select 1 from public.zj_result r where r.uid = s.uid and r.game = 'gomoku' and r.mode = 'ia' and r.level >= 6 and r.status in ('lost', 'forfeit', 'timeout')
               and (r.created_at at time zone 'America/Port-au-Prince')::date = public.zj_today() - 1) then
      insert into public.zg_block(uid, since, reason, lifted_at, lifted_by) values (s.uid, now(), 'Deux jours de suite perdus aux niveaux 6 et 7', null, null)
      on conflict (uid) do update set since = now(), reason = excluded.reason, lifted_at = null, lifted_by = null;
      blk := true;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'over', true, 'status', st, 'won', won, 'review', hold, 'entry', ent, 'gain', case when won then pay else 0 end, 'net', net, 'balance', bal,
    'level', s.level, 'last', p_last, 'blocked', blk, 'half', case when won then hf % 2 else null end);
end $function$;

-- ===== Détection de robots côté page + sanctions (migration anti_triche_bot_signal_2026_12_16) =====
-- Table zj_strike(uid, n, last_at, blocked_until) ; RPC zj_bot_signal(kind, detail) appelée par zshield.js.
-- Sanctions : 1 avertissement ; 2 partie perdue + 1 h ; 3-4 suspension 24 h ; 5+ suspension 7 jours (erreur 'suspendu' à l'ouverture d'une partie).
-- Lever une suspension : delete from zj_strike where uid = '...';
-- (définition complète de zj_bot_signal et du trigger zj_guard_session mis à jour : voir la migration appliquée)

-- ===== Admin : sanctions & bannissement (migration admin_sanctions_2026_12_16) =====
-- zj_strike += banned, reason, by_admin ; zj_can_play et zj_guard_session refusent banni/suspendu (admins exemptés).
-- RPC admin (is_admin) : zj_admin_sanction_get(email), zj_admin_sanction_set(email, 'lift'|'suspend'|'ban', days, reason),
--   zj_admin_sanction_list(), zj_admin_sanction_clear_all() (lève tout sauf les bannissements, et les blocages Gomoku).
-- UI : admin.html > onglet Jetons > carte « Sanctions et bannissement ».
