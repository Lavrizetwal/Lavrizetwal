-- Ludo v2 : deux dés, objets (avantages), bouclier, double lancer
create or replace function public.zl_item_price(p_level int, p_item text) returns int
language sql stable set search_path=public as $$
  select greatest(1, round(entry::numeric * case p_item when 'pick' then 0.6 when 'shield' then 0.3 when 'dbl' then 0.5 else 1 end)::int)
  from public.zl_level where level = p_level $$;

create or replace function public.zl_apply_p(pos int[], slot int, t int, d int, prot int) returns int[]
language plpgsql immutable set search_path=public as $$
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
        continue when s = slot or s = prot;
        for t2 in 0..3 loop
          i := s*4+t2+1;
          if r[i] between 0 and 50 and (s*13+r[i])%52 = a then r[i] := -1; cap := cap+1; end if;
        end loop;
      end loop;
    end if;
  end if;
  return r || array[cap, fin];
end $$;

drop function if exists public.zl_run_ai(int[], numeric, int, numeric, int);
create or replace function public.zl_run_ai(p_pos int[], q numeric, k int, aeps numeric, askill int, p_prot int default -1) returns jsonb
language plpgsql set search_path=public as $$
declare r int[] := p_pos; d int; sx int := 0; t int; x int[]; xu int[]; extra boolean; ev jsonb := '[]'::jsonb; f int; np int; guard int := 0; blk int := 0;
begin
  loop
    guard := guard + 1; exit when guard > 40;
    d := public.zl_die(q, k, true);
    sx := case when d = 6 then sx + 1 else 0 end;
    if sx = 3 then ev := ev || jsonb_build_object('w', 1, 'd', d, 'void', true); exit; end if;
    t := public.zl_choose(r, 2, d, aeps, askill); extra := d = 6;
    if t >= 0 then
      f := r[2*4+t+1]; x := public.zl_apply_p(r, 2, t, d, p_prot); np := x[2*4+t+1];
      if p_prot >= 0 then xu := public.zl_apply(r, 2, t, d); blk := blk + greatest(0, xu[17] - x[17]); end if;
      ev := ev || jsonb_build_object('w', 1, 'd', d, 't', t, 'f', f, 'to', np, 'c', public.zl_caps(r, x[1:16], 2));
      r := x[1:16];
      if x[17] > 0 or x[18] = 1 then extra := true; end if;
      if public.zl_done(r, 2) then return jsonb_build_object('pos', to_jsonb(r), 'ev', ev, 'won', true, 'blk', blk); end if;
    else
      ev := ev || jsonb_build_object('w', 1, 'd', d, 't', -1);
    end if;
    exit when not extra;
  end loop;
  return jsonb_build_object('pos', to_jsonb(r), 'ev', ev, 'won', false, 'blk', blk);
end $$;

create or replace function public.zl_payload(s public.zj_session, p_ev jsonb default '[]'::jsonb) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare l public.zl_level; pos int[] := public.zl_arr(s.data->'pos'); d int := nullif(s.data->>'dice','')::int;
  adv boolean := coalesce((s.data->>'adv')::boolean, false); inv jsonb := coalesce(s.data->'inv', '{}'::jsonb); bt jsonb := coalesce(s.data->'bt', '{}'::jsonb);
begin
  select * into l from public.zl_level where level = s.level;
  return jsonb_build_object('ok', true, 'over', false, 'sid', s.id, 'level', s.level, 'name', l.name, 'entry', s.entry, 'pay', l.pay, 'p', l.p_target,
    'pos', to_jsonb(pos), 'dice', d, 'legal', case when d is null then '[]'::jsonb else to_jsonb(public.zl_legal(pos, 0, d)) end,
    'need', case when d is null then 'roll' else 'move' end, 'ai_first', coalesce((s.data->>'ai_first')::boolean, false), 'ev', p_ev,
    'ms_left', greatest(0, (extract(epoch from (s.deadline - now())) * 1000)::int),
    'd2', coalesce((s.data->>'d2')::boolean, false), 'adv', adv, 'dq', coalesce(s.data->'dq', '[]'::jsonb),
    'shield', coalesce((s.data->>'shield')::boolean, false), 'dbl', coalesce((s.data->>'dbl')::boolean, false), 'blk', coalesce((s.data->>'blk')::int, 0),
    'items', case when adv then (select jsonb_agg(jsonb_build_object('id', i, 'price', public.zl_item_price(s.level, i), 'own', coalesce((inv->>i)::int, 0), 'left', 5 - coalesce((bt->>i)::int, 0)) order by o) from unnest(array['pick','shield','dbl']) with ordinality u(i, o)) else null end);
end $$;

-- Enchaînement après chaque dé : dé suivant, relance, ou tour de l'ordinateur
create or replace function public.zl_flow(p_s public.zj_session, p_pos int[], p_dq int[], p_ag boolean, p_ev jsonb, p_sq int, p_fresh boolean) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s public.zj_session := p_s; pos int[] := p_pos; dq int[] := coalesce(p_dq, '{}'); ag boolean := p_ag; ev jsonb := p_ev; d int; l public.zl_level; ai jsonb; leg int[]; ann boolean := p_fresh; sh boolean;
begin
  select * into l from public.zl_level where level = s.level;
  while cardinality(dq) > 0 loop
    d := dq[1]; dq := dq[2:cardinality(dq)];
    leg := public.zl_legal(pos, 0, d);
    if cardinality(leg) > 0 then
      if ann then ann := false; else ev := ev || jsonb_build_object('w', 0, 'd', d, 'roll', true, 'nx', true); end if;
      update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', d, 'dq', to_jsonb(dq), 'ag', ag, 'lev', ev, 'lseq', p_sq), deadline = public.zl_dl(jsonb_array_length(ev)) where id = s.id returning * into s;
      return public.zl_payload(s, ev);
    end if;
    ann := false;
    ev := ev || jsonb_build_object('w', 0, 'd', d, 't', -1, 'sk', true);
  end loop;
  if ag then
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'dq', '[]'::jsonb, 'ag', false, 'lev', ev, 'lseq', p_sq), deadline = public.zl_dl(jsonb_array_length(ev)) where id = s.id returning * into s;
    return public.zl_payload(s, ev);
  end if;
  sh := coalesce((s.data->>'shield')::boolean, false);
  ai := public.zl_run_ai(pos, l.q, l.k, l.aeps, l.askill, case when sh then 0 else -1 end);
  ev := ev || (ai->'ev'); pos := public.zl_arr(ai->'pos');
  update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'dq', '[]'::jsonb, 'ag', false, 'sixes', 0, 'shield', false, 'blk', coalesce((ai->>'blk')::int, 0), 'lev', ev, 'lseq', p_sq), deadline = public.zl_dl(jsonb_array_length(ev)) where id = s.id returning * into s;
  if (ai->>'won')::boolean then return public.zl_settle_core(s, 'lost') || jsonb_build_object('ev', ev); end if;
  return public.zl_payload(s, ev);
end $$;

drop function if exists public.zl_roll_core(text, uuid);
create or replace function public.zl_roll_core(p_uid text, p_sid uuid, p_vals int[] default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s public.zj_session; l public.zl_level; pos int[]; sx int; ev jsonb; r jsonb; sq int; d2 boolean; vals int[]; seq int[]; inv jsonb; dbl boolean; has6 boolean; ag boolean;
begin
  select * into s from public.zj_session where id = p_sid and uid = p_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  if nullif(s.data->>'dice', '') is not null then return public.zl_payload(s); end if;
  select * into l from public.zl_level where level = s.level;
  pos := public.zl_arr(s.data->'pos');
  sq := coalesce((s.data->>'lseq')::int, 0) + 1;
  d2 := coalesce((s.data->>'d2')::boolean, false);
  inv := coalesce(s.data->'inv', '{}'::jsonb);
  if p_vals is not null then
    if not coalesce((s.data->>'adv')::boolean, false) then return jsonb_build_object('ok', false, 'error', 'objet'); end if;
    if cardinality(p_vals) <> (case when d2 then 2 else 1 end) or exists (select 1 from unnest(p_vals) v where v < 1 or v > 6) then return jsonb_build_object('ok', false, 'error', 'valeur'); end if;
    if coalesce((inv->>'pick')::int, 0) < 1 then return jsonb_build_object('ok', false, 'error', 'objet_manquant'); end if;
    vals := p_vals; inv := jsonb_set(inv, '{pick}', to_jsonb(coalesce((inv->>'pick')::int, 0) - 1));
  else
    vals := array[public.zl_die(l.q, l.k, false)];
    if d2 then vals := vals || public.zl_die(l.q, l.k, false); end if;
  end if;
  dbl := coalesce((s.data->>'dbl')::boolean, false);
  has6 := 6 = any (vals);
  sx := case when has6 then coalesce((s.data->>'sixes')::int, 0) + 1 else 0 end;
  if sx = 3 then
    ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', vals[1], 'void', true, 'ds', to_jsonb(vals)));
    seq := '{}'; ag := false; sx := 0;
  else
    ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', vals[1], 'roll', true, 'ds', to_jsonb(vals), 'dbl', dbl, 'pk', p_vals is not null));
    seq := case when dbl then vals || vals else vals end; ag := has6;
  end if;
  update public.zj_session set data = data || jsonb_build_object('inv', inv, 'dbl', false, 'sixes', sx) where id = s.id returning * into s;
  return public.zl_flow(s, pos, seq, ag, ev, sq, true);
end $$;

create or replace function public.zl_move_core(p_uid text, p_sid uuid, p_tok integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s public.zj_session; pos int[]; d int; x int[]; f int; np int; ev jsonb; r jsonb; sq int; dq int[]; ag boolean;
begin
  select * into s from public.zj_session where id = p_sid and uid = p_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  d := nullif(s.data->>'dice', '')::int;
  if d is null then return jsonb_build_object('ok', false, 'error', 'pas_de_de'); end if;
  pos := public.zl_arr(s.data->'pos');
  if p_tok is null or not (p_tok = any (public.zl_legal(pos, 0, d))) then return jsonb_build_object('ok', false, 'error', 'coup'); end if;
  sq := coalesce((s.data->>'lseq')::int, 0) + 1;
  dq := coalesce(array(select jsonb_array_elements_text(coalesce(s.data->'dq', '[]'::jsonb))::int), '{}');
  ag := case when s.data ? 'ag' then coalesce((s.data->>'ag')::boolean, false) else d = 6 end;
  f := pos[p_tok+1]; x := public.zl_apply(pos, 0, p_tok, d); np := x[p_tok+1];
  ev := jsonb_build_array(jsonb_build_object('w', 0, 'd', d, 't', p_tok, 'f', f, 'to', np, 'c', public.zl_caps(pos, x[1:16], 0)));
  pos := x[1:16];
  if public.zl_done(pos, 0) then
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'dq', '[]'::jsonb, 'lev', ev, 'lseq', sq) where id = s.id returning * into s;
    return public.zl_settle_core(s, 'won') || jsonb_build_object('ev', ev);
  end if;
  if x[17] > 0 or x[18] = 1 then ag := true; end if;
  return public.zl_flow(s, pos, dq, ag, ev, sq, false);
end $$;

drop function if exists public.zl_start_core(text, int, boolean);
create or replace function public.zl_start_core(p_uid text, p_level integer, p_ex boolean, p_d2 boolean default false, p_adv boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare l public.zl_level; sess public.zj_session; pos int[] := array_fill(-1, array[16]); aif boolean := random() < 0.5; ev jsonb := '[]'::jsonb; ai jsonb; bal int; d jsonb;
begin
  select * into l from public.zl_level where level = p_level;
  if not found then return jsonb_build_object('ok', false, 'error', 'niveau'); end if;
  bal := public.zj_balance(p_uid);
  if bal < l.entry then return jsonb_build_object('ok', false, 'error', 'solde', 'need', l.entry, 'balance', bal); end if;
  d := jsonb_build_object('pos', to_jsonb(pos), 'dice', null, 'sixes', 0, 'ai_first', aif, 'ex', p_ex, 'lev', '[]'::jsonb, 'lseq', 0,
    'd2', coalesce(p_d2, false), 'adv', coalesce(p_adv, false), 'inv', '{}'::jsonb, 'bt', '{}'::jsonb, 'shield', false, 'dbl', false, 'dq', '[]'::jsonb, 'ag', false);
  insert into public.zj_session(uid, game, level, mode, entry, deadline, data) values (p_uid, 'ludo', p_level, 'ia', l.entry, public.zl_dl(0), d) returning * into sess;
  bal := public.zj_move(p_uid, -l.entry, 'ludo_entry', sess.id::text, 'Ludo ' || l.name);
  if aif then
    ai := public.zl_run_ai(pos, l.q, l.k, l.aeps, l.askill);
    ev := ai->'ev'; pos := public.zl_arr(ai->'pos');
    update public.zj_session set data = data || jsonb_build_object('pos', to_jsonb(pos), 'lev', ev, 'lseq', 1), deadline = public.zl_dl(jsonb_array_length(ev)) where id = sess.id returning * into sess;
    if (ai->>'won')::boolean then return public.zl_settle_core(sess, 'lost') || jsonb_build_object('ev', ev); end if;
  end if;
  return public.zl_payload(sess, ev) || jsonb_build_object('balance', bal);
end $$;

drop function if exists public.zl_start(integer, boolean);
create or replace function public.zl_start(p_level integer, p_confirm boolean default false, p_dice2 boolean default false, p_adv boolean default false) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_uid text := public.zj_ensure(); lv public.zl_level; o public.zj_session; g jsonb; ex boolean; bal int; r jsonb;
begin
  g := public.zl_gate(v_uid, 'ludo'); if g is not null then return g; end if;
  ex := public.zg_exempt();
  select * into lv from public.zl_level where level = p_level;
  if not found then return jsonb_build_object('ok', false, 'error', 'niveau'); end if;
  perform public.zj_expire(v_uid);
  select * into o from public.zj_session where uid = v_uid and status = 'open' order by started_at desc limit 1;
  if found then
    if o.game = 'ludo' then return public.zl_payload(o) || jsonb_build_object('resumed', true); end if;
    return jsonb_build_object('ok', false, 'error', 'autre_partie', 'game', o.game);
  end if;
  if public.zl_busy(v_uid) then return jsonb_build_object('ok', false, 'error', 'pvp_en_cours'); end if;
  if lv.hi and not coalesce(p_confirm, false) then return jsonb_build_object('ok', false, 'error', 'confirmation', 'level', lv.level); end if;
  if lv.daily_limit is not null and not ex and (select count(*) from public.zj_session where uid = v_uid and game = 'ludo' and level = p_level and (started_at at time zone 'America/Port-au-Prince')::date = public.zj_today()) >= lv.daily_limit then
    return jsonb_build_object('ok', false, 'error', 'limite_jour', 'level', p_level);
  end if;
  bal := public.zj_balance(v_uid);
  if bal < lv.entry then return jsonb_build_object('ok', false, 'error', 'solde', 'need', lv.entry, 'balance', bal); end if;
  return public.zl_start_core(v_uid, p_level, ex, coalesce(p_dice2, false), coalesce(p_adv, false));
end $$;

create or replace function public.zl_buy(p_sid uuid, p_item text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_uid text := public.zj_ensure(); s public.zj_session; r jsonb; inv jsonb; bt jsonb; price int; bal int;
begin
  select * into s from public.zj_session where id = p_sid and uid = v_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  if not coalesce((s.data->>'adv')::boolean, false) or p_item is null or not (p_item = any (array['pick','shield','dbl'])) then return jsonb_build_object('ok', false, 'error', 'objet'); end if;
  inv := coalesce(s.data->'inv', '{}'::jsonb); bt := coalesce(s.data->'bt', '{}'::jsonb);
  if coalesce((bt->>p_item)::int, 0) >= 5 then return jsonb_build_object('ok', false, 'error', 'limite_objet'); end if;
  price := public.zl_item_price(s.level, p_item); bal := public.zj_balance(v_uid);
  if bal < price then return jsonb_build_object('ok', false, 'error', 'solde', 'need', price, 'balance', bal); end if;
  bal := public.zj_move(v_uid, -price, 'ludo_item', s.id::text, 'Objet Ludo ' || p_item);
  inv := jsonb_set(inv, array[p_item], to_jsonb(coalesce((inv->>p_item)::int, 0) + 1), true);
  bt := jsonb_set(bt, array[p_item], to_jsonb(coalesce((bt->>p_item)::int, 0) + 1), true);
  update public.zj_session set data = data || jsonb_build_object('inv', inv, 'bt', bt) where id = s.id returning * into s;
  return public.zl_payload(s) || jsonb_build_object('balance', bal, 'bought', p_item, 'price', price);
end $$;

create or replace function public.zl_use(p_sid uuid, p_item text, p_vals int[] default null) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_uid text := public.zj_ensure(); s public.zj_session; r jsonb; inv jsonb;
begin
  if p_item = 'pick' then return public.zl_roll_core(v_uid, p_sid, p_vals); end if;
  select * into s from public.zj_session where id = p_sid and uid = v_uid and game = 'ludo' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if s.status <> 'open' then return jsonb_build_object('ok', false, 'error', 'terminee'); end if;
  r := public.zl_tick(s); if r is not null then return r; end if;
  if not coalesce((s.data->>'adv')::boolean, false) or not (p_item = any (array['shield','dbl'])) then return jsonb_build_object('ok', false, 'error', 'objet'); end if;
  inv := coalesce(s.data->'inv', '{}'::jsonb);
  if coalesce((inv->>p_item)::int, 0) < 1 then return jsonb_build_object('ok', false, 'error', 'objet_manquant'); end if;
  if p_item = 'shield' then
    if coalesce((s.data->>'shield')::boolean, false) then return jsonb_build_object('ok', false, 'error', 'deja_actif'); end if;
    inv := jsonb_set(inv, '{shield}', to_jsonb((inv->>'shield')::int - 1));
    update public.zj_session set data = data || jsonb_build_object('inv', inv, 'shield', true) where id = s.id returning * into s;
  else
    if nullif(s.data->>'dice', '') is not null then return jsonb_build_object('ok', false, 'error', 'avant_lancer'); end if;
    if coalesce((s.data->>'dbl')::boolean, false) then return jsonb_build_object('ok', false, 'error', 'deja_actif'); end if;
    inv := jsonb_set(inv, '{dbl}', to_jsonb((inv->>'dbl')::int - 1));
    update public.zj_session set data = data || jsonb_build_object('inv', inv, 'dbl', true) where id = s.id returning * into s;
  end if;
  return public.zl_payload(s) || jsonb_build_object('used', p_item);
end $$;

revoke all on function public.zl_item_price(int,text), public.zl_apply_p(int[],int,int,int,int), public.zl_run_ai(int[],numeric,int,numeric,int,int), public.zl_flow(public.zj_session,int[],int[],boolean,jsonb,int,boolean), public.zl_roll_core(text,uuid,int[]), public.zl_move_core(text,uuid,integer), public.zl_start_core(text,integer,boolean,boolean,boolean), public.zl_payload(public.zj_session,jsonb) from public, anon, authenticated;
revoke all on function public.zl_start(integer,boolean,boolean,boolean), public.zl_buy(uuid,text), public.zl_use(uuid,text,int[]) from public, anon;
grant execute on function public.zl_start(integer,boolean,boolean,boolean), public.zl_buy(uuid,text), public.zl_use(uuid,text,int[]) to authenticated;
