-- Fidélité Lavri : 4 lessives payées et livrées dans le même mois civil (heure d'Haïti) = 1 lessive gratuite.
-- Compte du client = wash_records.client_uid. L'admin relie une lessive à un compte avec le CODE FIDÉLITÉ du client (affiché sur sa page Lavri).
create table if not exists public.loyalty_codes (
  uid text primary key, code text not null unique, created_at timestamptz not null default now());
create table if not exists public.loyalty_rewards (
  id uuid primary key default gen_random_uuid(), uid text not null, month text not null,
  earned_at timestamptz not null default now(), expires_at timestamptz not null,
  used_at timestamptz, used_wash_id uuid, unique (uid, month));
alter table public.loyalty_codes enable row level security;
alter table public.loyalty_rewards enable row level security;

create or replace function public.loyalty_month_key(t timestamptz) returns text
language sql immutable as $$ select to_char(t at time zone 'America/Port-au-Prince','YYYY-MM') $$;

-- Nombre de lessives comptées pour un compte sur un mois (livrées, payées, non gratuites)
create or replace function public.loyalty_count(p_uid text, p_month text) returns int
language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.wash_records
   where client_uid = p_uid and client_uid <> 'compte14' and status = 'delivered' and coalesce(amount_htg,0) > 0
     and coalesce(details->>'free_loyalty','') <> 'true'
     and public.loyalty_month_key(created_at) = p_month
$$;
revoke all on function public.loyalty_count(text,text) from public, anon, authenticated;

create or replace function public.loyalty_code_for(p_uid text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare c text; n int := 0; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  select code into c from public.loyalty_codes where uid = p_uid;
  if c is not null then return c; end if;
  loop
    c := ''; for i in 1..6 loop c := c || substr(alphabet, 1 + floor(random()*length(alphabet))::int, 1); end loop;
    begin insert into public.loyalty_codes(uid, code) values (p_uid, c); return c;
    exception when unique_violation then
      select code into c from public.loyalty_codes where uid = p_uid; if c is not null then return c; end if;
      n := n + 1; if n > 20 then raise exception 'code'; end if;
    end;
  end loop;
end $$;
revoke all on function public.loyalty_code_for(text) from public, anon, authenticated;

-- Attribution automatique quand une lessive passe à « livré »
create or replace function public.z_wash_loyalty_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare m text; goal int := coalesce(nullif(public.z_cfg('loyalty_goal','4'),'')::int, 4);
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered'
     and public.z_cfg('loyalty_on','1') = '1' and new.client_uid is not null and new.client_uid <> 'compte14' then
    m := public.loyalty_month_key(new.created_at);
    if public.loyalty_count(new.client_uid, m) >= goal then
      insert into public.loyalty_rewards(uid, month, expires_at)
      values (new.client_uid, m, ((date_trunc('month', (new.created_at at time zone 'America/Port-au-Prince')) + interval '2 months') at time zone 'America/Port-au-Prince'))
      on conflict (uid, month) do nothing;
    end if;
  end if;
  return new;
exception when others then raise warning 'loyalty: %', sqlerrm; return new;
end $$;
drop trigger if exists z_wash_loyalty on public.wash_records;
create trigger z_wash_loyalty after update of status on public.wash_records for each row execute function public.z_wash_loyalty_trg();

-- Statut du client connecté
create or replace function public.loyalty_status() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u text := public.z_uid(); m text := public.loyalty_month_key(now()); goal int := coalesce(nullif(public.z_cfg('loyalty_goal','4'),'')::int, 4);
        rw public.loyalty_rewards; n int;
begin
  if u is null or not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  n := public.loyalty_count(u, m);
  select * into rw from public.loyalty_rewards where uid = u and used_at is null and expires_at > now() order by earned_at limit 1;
  return jsonb_build_object('ok', true, 'on', public.z_cfg('loyalty_on','1') = '1', 'code', public.loyalty_code_for(u), 'month', m, 'count', n, 'goal', goal,
    'reward', case when rw.id is null then null else jsonb_build_object('month', rw.month, 'expires_at', rw.expires_at) end,
    'earned_this_month', exists (select 1 from public.loyalty_rewards where uid = u and month = m));
end $$;

-- Recherche par code (admin / employé Lavri)
create or replace function public.loyalty_lookup(p_code text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u text; m text := public.loyalty_month_key(now()); goal int := coalesce(nullif(public.z_cfg('loyalty_goal','4'),'')::int, 4); rw public.loyalty_rewards; nm text;
begin
  if not public.wash_can_manage() then raise exception 'forbidden'; end if;
  select uid into u from public.loyalty_codes where code = upper(btrim(coalesce(p_code,'')));
  if u is null then return jsonb_build_object('ok', true, 'found', false); end if;
  select name into nm from public.z_contacts where uid = u order by updated_at desc limit 1;
  select * into rw from public.loyalty_rewards where uid = u and used_at is null and expires_at > now() order by earned_at limit 1;
  return jsonb_build_object('ok', true, 'found', true, 'name', nm, 'month', m, 'count', public.loyalty_count(u, m), 'goal', goal,
    'free_available', rw.id is not null, 'free_expires', rw.expires_at);
end $$;
grant execute on function public.loyalty_status() to authenticated, anon;
grant execute on function public.loyalty_lookup(text) to authenticated, anon;
