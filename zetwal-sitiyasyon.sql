-- Sitiyasyon jounen an : une situation (enquête visuelle) par jour, ouverte à 10 h (Port-au-Prince)
-- Niveaux 1 à 5 (programmés jour par jour), 1 essai par jour et par compte/appareil, statistiques réelles.
create table if not exists public.zs_sit (day date primary key, lv int not null check (lv between 1 and 5), spec jsonb not null);
create table if not exists public.zs_key (day date primary key references public.zs_sit(day) on delete cascade, ans int not null, n int not null default 0);
alter table public.zs_key add column if not exists n int not null default 0;
create table if not exists public.zs_try (
  uid text not null, day date not null, pick int not null, ok boolean not null, created_at timestamptz not null default now(),
  primary key (uid, day));
alter table public.zs_sit enable row level security;
alter table public.zs_key enable row level security;
alter table public.zs_try enable row level security;

create or replace function public.zs_now() returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('day', d, 'ends_at', ((d + 1)::timestamp + interval '10 hours') at time zone 'America/Port-au-Prince')
  from (select ((now() at time zone 'America/Port-au-Prince') - interval '10 hours')::date d) x $$;

create or replace function public.zs_streak(p_uid text, p_cur date) returns int language sql stable security definer set search_path = public as $$
  with b as (select max(day) m from public.zs_try where uid = p_uid and day <= p_cur),
       t as (select day, row_number() over (order by day desc) rn from public.zs_try where uid = p_uid and day <= p_cur)
  select case when (select m from b) is null or (select m from b) < p_cur - 1 then 0
         else (select count(*)::int from t where day = (select m from b) - (rn - 1)::int) end $$;

create or replace function public.zs_stats(p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('n', count(*), 'ok', count(*) filter (where ok)) from public.zs_try where day = p_day $$;

create or replace function public.zs_get(p_seed text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n jsonb := public.zs_now(); v_day date := (n->>'day')::date; v_uid text := public.z_uid(); k text;
  s public.zs_sit; t public.zs_try; nxt int;
begin
  if public.zj_setting('zs_on','1') <> '1' then return jsonb_build_object('on', false); end if;
  select * into s from public.zs_sit where day = v_day;
  if s.day is null then return jsonb_build_object('on', false); end if;
  k := coalesce(v_uid, case when nullif(p_seed,'') is not null then 'a:' || left(p_seed, 64) end);
  if k is not null then select * into t from public.zs_try where uid = k and day = v_day; end if;
  select lv into nxt from public.zs_sit where day = v_day + 1;
  return jsonb_build_object('on', true, 'day', v_day, 'ends_at', n->'ends_at', 'lv', s.lv, 'spec', s.spec, 'next_lv', nxt,
    'logged', v_uid is not null,
    'answered', case when t.uid is null then null else jsonb_build_object('pick', t.pick, 'ok', t.ok, 'answer', (select ans from public.zs_key where day = v_day)) end,
    'stats', case when t.uid is null then jsonb_build_object('n', (public.zs_stats(v_day)->>'n')::int) else public.zs_stats(v_day) end,
    'streak', case when k is null then 0 else public.zs_streak(k, v_day) end);
end $$;

create or replace function public.zs_answer(p_day date, p_pick int, p_seed text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_now jsonb := public.zs_now(); v_day date := (v_now->>'day')::date; v_uid text := public.z_uid(); k text; s public.zs_sit; a int; ok boolean; ins int; cnt int;
begin
  if public.zj_setting('zs_on','1') <> '1' then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  if p_day is distinct from v_day then return jsonb_build_object('ok', false, 'error', 'expire'); end if;
  select * into s from public.zs_sit where day = v_day;
  if s.day is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  select zk.ans, zk.n into a, cnt from public.zs_key zk where zk.day = v_day;
  if p_pick is null or p_pick < 0 or p_pick >= cnt then return jsonb_build_object('ok', false, 'error', 'choix'); end if;
  k := coalesce(v_uid, case when nullif(p_seed,'') is not null then 'a:' || left(p_seed, 64) end);
  if k is null then return jsonb_build_object('ok', false, 'error', 'id'); end if;
  ok := (p_pick = a);
  insert into public.zs_try(uid, day, pick, ok) values (k, v_day, p_pick, ok) on conflict do nothing;
  get diagnostics ins = row_count;
  if ins = 0 then return jsonb_build_object('ok', false, 'error', 'deja'); end if;
  return jsonb_build_object('ok', true, 'correct', ok, 'answer', a, 'lv', s.lv, 'logged', v_uid is not null,
    'stats', public.zs_stats(v_day), 'streak', public.zs_streak(k, v_day));
end $$;

revoke all on function public.zs_streak(text, date), public.zs_stats(date) from public, anon, authenticated;
grant execute on function public.zs_get(text), public.zs_answer(date, int, text) to anon, authenticated;

-- Chargement des situations (appelé depuis SQL par l'administrateur) : [[jour, niveau, indexReponse, spec, nbChoix], ...] (spec "y": absent=enquête, 1=intrus, 2=qui ment, 3=ordre, 4=ce qui a changé)
create or replace function public.zs_load(p jsonb) returns int language plpgsql security definer set search_path = public as $$
declare r jsonb; c int := 0;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into public.zs_sit(day, lv, spec) values ((r->>0)::date, (r->>1)::int, r->3) on conflict (day) do nothing;
    insert into public.zs_key(day, ans, n) values ((r->>0)::date, (r->>2)::int, coalesce((r->>4)::int, jsonb_array_length(r->3->'s'))) on conflict (day) do nothing;
    c := c + 1;
  end loop;
  return c;
end $$;
revoke all on function public.zs_load(jsonb) from public, anon, authenticated;

-- Les tables ne sont lues/écrites que par les fonctions ci-dessus
revoke all on public.zs_sit, public.zs_key, public.zs_try from anon, authenticated;
