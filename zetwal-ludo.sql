-- ═══ ZETWAL LUDO — source SQL (moteur + contre l'ordinateur) ═══
-- Les fonctions des parties en ligne (zl_match, zl_match_p, zl_pvp_*) et les fonctions publiques (zl_info, zl_start, zl_roll, zl_move, zl_forfeit, zl_resume, zl_pvp_create/join/start/state/roll/move/resign/cancel/list)
-- sont déployées dans la base : voir pg_get_functiondef. Droits : seules les 15 fonctions publiques sont exécutables par 'authenticated'; tout le reste est révoqué.

-- ═══ LUDO — moteur (ne dépend pas de l'authentification) ═══
-- positions : pos int[16], index slot*4+jeton+1 ; -1 = base, 0..50 = piste, 51..55 = couloir final, 56 = arrivé
-- cases absolues : (slot*13 + p) % 52 ; cases sûres : départs (13k) et étoiles (13k+8)

create or replace function public.zl_abs(s int, p int) returns int language sql immutable set search_path=public as $$ select case when p between 0 and 50 then (s*13+p)%52 else -1 end $$;
create or replace function public.zl_safe(a int) returns boolean language sql immutable set search_path=public as $$ select (a%13) in (0,8) $$;

create or replace function public.zl_att(pos int[], slot int, a int) returns int language plpgsql immutable set search_path=public as $$
declare s int; t int; p int; ao int; k int; n int := 0;
begin
  for s in 0..3 loop
    continue when s = slot;
    for t in 0..3 loop
      p := pos[s*4+t+1];
      if p between 0 and 50 then
        ao := (s*13+p)%52; k := ((a-ao)%52+52)%52;
        if k between 1 and 6 and p+k <= 50 then n := n+1; end if;
      end if;
    end loop;
  end loop;
  return n;
end $$;

create or replace function public.zl_apply(pos int[], slot int, t int, d int) returns int[] language plpgsql immutable set search_path=public as $$
declare np int; p int; a int; s int; t2 int; cap int := 0; fin int := 0; r int[] := pos; i int;
begin
  p := r[slot*4+t+1];
  if p = -1 then np := 0; else np := p + d; end if;
  r[slot*4+t+1] := np;
  if np = 56 then fin := 1; end if;
  if np between 0 and 50 then
    a := (slot*13+np)%52;
    if not ((a%13) in (0,8)) then
      for s in 0..3 loop
        continue when s = slot;
        for t2 in 0..3 loop
          i := s*4+t2+1;
          if r[i] between 0 and 50 and (s*13+r[i])%52 = a then r[i] := -1; cap := cap+1; end if;
        end loop;
      end loop;
    end if;
  end if;
  return r || array[cap, fin];
end $$;

create or replace function public.zl_legal(pos int[], slot int, d int) returns int[] language plpgsql immutable set search_path=public as $$
declare t int; p int; leg int[] := '{}';
begin
  for t in 0..3 loop
    p := pos[slot*4+t+1];
    if (p = -1 and d = 6) or (p >= 0 and p + d <= 56) then leg := leg || t; end if;
  end loop;
  return leg;
end $$;

create or replace function public.zl_choose(pos int[], slot int, d int, eps numeric, skill int) returns int language plpgsql volatile set search_path=public as $$
declare t int; k int; p int; p2 int; np int; a int; leg int[] := public.zl_legal(pos, slot, d); best int := -1; bs numeric := -1e9; sc numeric; ex numeric; r int[];
begin
  if cardinality(leg) = 0 then return -1; end if;
  if cardinality(leg) = 1 then return leg[1]; end if;
  if eps > 0 and random() < eps then return leg[1 + floor(random()*cardinality(leg))::int]; end if;
  foreach t in array leg loop
    p := pos[slot*4+t+1]; np := case when p = -1 then 0 else p + d end;
    r := public.zl_apply(pos, slot, t, d);
    sc := np/4.0 + random()*3;
    if np = 56 then sc := sc + 60; elsif np >= 51 then sc := sc + 22; end if;
    if p = -1 then sc := sc + 28; end if;
    if r[17] > 0 then sc := sc + 70 + 10*r[17]; end if;
    if skill >= 1 then
      a := public.zl_abs(slot, np);
      if a >= 0 then
        if public.zl_safe(a) then sc := sc + 12; else sc := sc - public.zl_att(r, slot, a)*(14 + np/3.0); end if;
      end if;
      if p >= 0 then
        a := public.zl_abs(slot, p);
        if a >= 0 and not public.zl_safe(a) then sc := sc + public.zl_att(pos, slot, a)*(10 + p/4.0); end if;
      end if;
    end if;
    if skill >= 2 then
      ex := 0;
      for k in 0..3 loop
        if k <> t then
          p2 := r[slot*4+k+1]; a := public.zl_abs(slot, p2);
          if a >= 0 and not public.zl_safe(a) then ex := ex + public.zl_att(r, slot, a)*(4 + p2/6.0); end if;
        end if;
      end loop;
      sc := sc - ex;
    end if;
    if sc > bs then bs := sc; best := t; end if;
  end loop;
  return best;
end $$;

-- dé : avec la probabilité p_prob, on garde le meilleur (p_high) ou le pire de p_k tirages
create or replace function public.zl_die(p_prob numeric, p_k int, p_high boolean) returns int language plpgsql volatile set search_path=public as $$
declare d int := 1 + floor(random()*6)::int; i int; e int;
begin
  if p_prob > 0 and random() < p_prob then
    for i in 2..greatest(p_k, 2) loop e := 1 + floor(random()*6)::int; d := case when p_high then greatest(d, e) else least(d, e) end; end loop;
  end if;
  return d;
end $$;

create or replace function public.zl_done(pos int[], slot int) returns boolean language sql immutable set search_path=public as $$
  select pos[slot*4+1] = 56 and pos[slot*4+2] = 56 and pos[slot*4+3] = 56 and pos[slot*4+4] = 56 $$;

-- jetons capturés entre deux positions (pour l'animation) : [[slot, jeton], ...]
create or replace function public.zl_caps(old int[], new int[], mover int) returns jsonb language plpgsql immutable set search_path=public as $$
declare i int; c jsonb := '[]'::jsonb;
begin
  for i in 1..16 loop
    if (i-1)/4 <> mover and old[i] between 0 and 50 and new[i] = -1 then c := c || jsonb_build_array(jsonb_build_array((i-1)/4, (i-1)%4)); end if;
  end loop;
  return c;
end $$;

-- tour complet de l'ordinateur (slot 2) : renvoie {pos, ev, won}
create or replace function public.zl_run_ai(p_pos int[], q numeric, k int, aeps numeric, askill int) returns jsonb language plpgsql volatile set search_path=public as $$
declare r int[] := p_pos; d int; sx int := 0; t int; x int[]; extra boolean; ev jsonb := '[]'::jsonb; f int; np int; guard int := 0;
begin
  loop
    guard := guard + 1; exit when guard > 40;
    d := public.zl_die(q, k, true);
    sx := case when d = 6 then sx + 1 else 0 end;
    if sx = 3 then ev := ev || jsonb_build_object('w', 1, 'd', d, 'void', true); exit; end if;
    t := public.zl_choose(r, 2, d, aeps, askill); extra := d = 6;
    if t >= 0 then
      f := r[2*4+t+1]; x := public.zl_apply(r, 2, t, d); np := x[2*4+t+1];
      ev := ev || jsonb_build_object('w', 1, 'd', d, 't', t, 'f', f, 'to', np, 'c', public.zl_caps(r, x[1:16], 2));
      r := x[1:16];
      if x[17] > 0 or x[18] = 1 then extra := true; end if;
      if public.zl_done(r, 2) then return jsonb_build_object('pos', to_jsonb(r), 'ev', ev, 'won', true); end if;
    else
      ev := ev || jsonb_build_object('w', 1, 'd', d, 't', -1);
    end if;
    exit when not extra;
  end loop;
  return jsonb_build_object('pos', to_jsonb(r), 'ev', ev, 'won', false);
end $$;

-- ═══ LUDO contre l'ordinateur ═══
create table if not exists public.zl_level (
  level int primary key, name text not null, entry int not null, pay int not null, p_target numeric not null,
  q numeric not null default 0, k int not null default 2, aeps numeric not null default 0, askill int not null default 1,
  hi boolean not null default false, daily_limit int
);
alter table public.zl_level enable row level security;
insert into public.zl_level(level, name, entry, pay, p_target, q, k, aeps, askill, hi, daily_limit) values
 (1, 'Facile',     5,    10,    50,   0,    2, 0.15, 1, false, null),
 (2, 'Moyen',      50,   100,   30,   0.10, 2, 0.05, 1, false, null),
 (3, 'Difficile',  500,  1000,  15,   0.22, 2, 0,    2, false, null),
 (4, 'Expert',     1000, 2000,  5,    0.40, 2, 0,    2, true,  null),
 (5, 'Légendaire', 5000, 10000, 0.5,  0.60, 3, 0,    2, true,  1)
on conflict (level) do update set name = excluded.name, entry = excluded.entry, pay = excluded.pay, p_target = excluded.p_target, q = excluded.q, k = excluded.k,
  aeps = excluded.aeps, askill = excluded.askill, hi = excluded.hi, daily_limit = excluded.daily_limit;

create or replace function public.zl_arr(j jsonb) returns int[] language sql immutable set search_path=public as $$
  select coalesce(array_agg(x::int order by o), '{}') from jsonb_array_elements_text(j) with ordinality t(x, o) $$;

-- charge utile d'une partie contre l'ordinateur
create or replace function public.zl_payload(s public.zj_session, p_ev jsonb default '[]'::jsonb) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare l public.zl_level; pos int[] := public.zl_arr(s.data->'pos'); d int := nullif(s.data->>'dice','')::int;
begin
  select * into l from public.zl_level where level = s.level;
  return jsonb_build_object('ok', true, 'over', false, 'sid', s.id, 'level', s.level, 'name', l.name, 'entry', s.entry, 'pay', l.pay, 'p', l.p_target,
    'pos', to_jsonb(pos), 'dice', d, 'legal', case when d is null then '[]'::jsonb else to_jsonb(public.zl_legal(pos, 0, d)) end,
    'need', case when d is null then 'roll' else 'move' end, 'ai_first', coalesce((s.data->>'ai_first')::boolean, false), 'ev', p_ev,
    'ms_left', greatest(0, (extract(epoch from (s.deadline - now())) * 1000)::int));
end $$;

create or replace function public.zl_settle_core(s public.zj_session, p_status text) returns jsonb language plpgsql security definer set search_path=public as $$
declare l public.zl_level; won boolean := p_status = 'won'; pay int := 0; bal int; net int; lostn int := 0;
begin
  select * into l from public.zl_level where level = s.level;
  if won then pay := l.pay; bal := public.zj_move(s.uid, pay, 'ludo_win', s.id::text, 'Ludo ' || l.name || ' : victoire');
  else bal := public.zj_balance(s.uid); lostn := s.entry; end if;
  net := case when won then pay - s.entry else -s.entry end;
  update public.zj_session set status = p_status, finished_at = now() where id = s.id;
  insert into public.zj_result(id, uid, pseudo, game, level, mode, status, won, flagged, entry, gain, lost, net, errors, duration_ms, score)
  values (s.id, s.uid, public.zj_pseudo_of(s.uid), 'ludo', s.level, 'ia', p_status, won, false, s.entry, pay, lostn, net, 0,
          least((extract(epoch from (now() - s.started_at)) * 1000)::bigint, 2000000000)::int, case when won then pay else 0 end);
  return jsonb_build_object('ok', true, 'over', true, 'status', p_status, 'won', won, 'entry', s.entry, 'gain', pay, 'net', net, 'balance', bal, 'level', s.level, 'name', l.name,
    'pos', s.data->'pos');
end $$;

-- délai d'inactivité dépassé : partie perdue
create or replace function public.zl_tick(s public.zj_session) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if s.status = 'open' and now() > s.deadline then return public.zl_settle_core(s, 'timeout'); end if;
  return null;
end $$;

create or replace function public.zl_start_core(p_uid text, p_level int, p_ex boolean) returns jsonb language plpgsql security definer set search_path=public as $$
declare l public.zl_level; sess public.zj_session; pos int[] := array_fill(-1, array[16]); aif boolean := random() < 0.5; ev jsonb := '[]'::jsonb; ai jsonb; bal int; d jsonb;
begin
  select * into l from public.zl_level where level = p_level;
  if not found then return jsonb_build_object('ok', false, 'error', 'niveau'); end if;
  bal := public.zj_balance(p_uid);
  if bal < l.entry then return jsonb_build_object('ok', false, 'error', 'solde', 'need', l.entry, 'balance', bal); end if;
  d := jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'sixes', 0, 'ai_first', aif, 'ex', p_ex);
  insert into public.zj_session(uid, game, level, mode, entry, deadline, data) values (p_uid, 'ludo', p_level, 'ia', l.entry, now() + interval '3 minutes', d) returning * into sess;
  bal := public.zj_move(p_uid, -l.entry, 'ludo_entry', sess.id::text, 'Ludo ' || l.name);
  if aif then
    ai := public.zl_run_ai(pos, l.q, l.k, l.aeps, l.askill);
    ev := ai->'ev'; pos := public.zl_arr(ai->'pos');
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos)) where id = sess.id returning * into sess;
    if (ai->>'won')::boolean then return public.zl_settle_core(sess, 'lost') || jsonb_build_object('ev', ev); end if;
  end if;
  return public.zl_payload(sess, ev) || jsonb_build_object('balance', bal);
end $$;

-- le joueur lance le dé
create or replace function public.zl_roll_core(p_uid text, p_sid uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare s public.zj_session; l public.zl_level; pos int[]; d int; sx int; leg int[]; ev jsonb := '[]'::jsonb; ai jsonb; r jsonb; extra boolean;
begin
  select * into s from public.zj_session where id = p_sid and uid = p_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  if nullif(s.data->>'dice', '') is not null then return public.zl_payload(s); end if;
  select * into l from public.zl_level where level = s.level;
  pos := public.zl_arr(s.data->'pos');
  d := public.zl_die(l.q, l.k, false);
  sx := case when d = 6 then coalesce((s.data->>'sixes')::int, 0) + 1 else 0 end;
  if sx = 3 then
    ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', d, 'void', true)); extra := false; sx := 0;
  else
    leg := public.zl_legal(pos, 0, d);
    if cardinality(leg) > 0 then
      update public.zj_session set data = data || jsonb_build_object('dice', d, 'sixes', sx), deadline = now() + interval '3 minutes' where id = s.id returning * into s;
      return public.zl_payload(s, jsonb_build_array(jsonb_build_object('w', 0, 'd', d, 'roll', true)));
    end if;
    ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', d, 't', -1)); extra := d = 6; if not extra then sx := 0; end if;
  end if;
  if extra then
    update public.zj_session set data = data || jsonb_build_object('dice', null, 'sixes', sx), deadline = now() + interval '3 minutes' where id = s.id returning * into s;
    return public.zl_payload(s, ev);
  end if;
  ai := public.zl_run_ai(pos, l.q, l.k, l.aeps, l.askill);
  ev := ev || (ai->'ev'); pos := public.zl_arr(ai->'pos');
  update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'sixes', 0), deadline = now() + interval '3 minutes' where id = s.id returning * into s;
  if (ai->>'won')::boolean then return public.zl_settle_core(s, 'lost') || jsonb_build_object('ev', ev); end if;
  return public.zl_payload(s, ev);
end $$;

-- le joueur déplace un jeton
create or replace function public.zl_move_core(p_uid text, p_sid uuid, p_tok int) returns jsonb language plpgsql security definer set search_path=public as $$
declare s public.zj_session; l public.zl_level; pos int[]; d int; sx int; x int[]; f int; np int; ev jsonb; ai jsonb; r jsonb; extra boolean;
begin
  select * into s from public.zj_session where id = p_sid and uid = p_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  d := nullif(s.data->>'dice', '')::int;
  if d is null then return jsonb_build_object('ok', false, 'error', 'pas_de_de'); end if;
  pos := public.zl_arr(s.data->'pos');
  if p_tok is null or not (p_tok = any (public.zl_legal(pos, 0, d))) then return jsonb_build_object('ok', false, 'error', 'coup'); end if;
  select * into l from public.zl_level where level = s.level;
  sx := coalesce((s.data->>'sixes')::int, 0);
  f := pos[p_tok+1]; x := public.zl_apply(pos, 0, p_tok, d); np := x[p_tok+1];
  ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', d, 't', p_tok, 'f', f, 'to', np, 'c', public.zl_caps(pos, x[1:16], 0)));
  pos := x[1:16];
  if public.zl_done(pos, 0) then
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null) where id = s.id returning * into s;
    return public.zl_settle_core(s, 'won') || jsonb_build_object('ev', ev);
  end if;
  extra := d = 6 or x[17] > 0 or x[18] = 1;
  if extra then
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'sixes', sx), deadline = now() + interval '3 minutes' where id = s.id returning * into s;
    return public.zl_payload(s, ev);
  end if;
  ai := public.zl_run_ai(pos, l.q, l.k, l.aeps, l.askill);
  ev := ev || (ai->'ev'); pos := public.zl_arr(ai->'pos');
  update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'sixes', 0), deadline = now() + interval '3 minutes' where id = s.id returning * into s;
  if (ai->>'won')::boolean then return public.zl_settle_core(s, 'lost') || jsonb_build_object('ev', ev); end if;
  return public.zl_payload(s, ev);
end $$;
