-- Zetwal — changement de taux avec préavis de 15 jours (règle du 4 déc. 2026)
-- L'admin programme (markup_pct acheteur, partner_pct partenaire) ; effet au plus tôt dans 15 jours ;
-- chaque jour (10 h Haïti) chaque partenaire reçoit un message ; l'admin reçoit le rappel d'appeler chaque partenaire.
-- Les commandes déjà passées gardent l'ancien taux (commission figée à l'insertion). partner_pct est enregistré mais
-- PAS encore appliqué aux paiements partenaires (à brancher après validation de l'avocat).

insert into public.site_settings(key, value) values ('partner_pct', '0') on conflict (key) do nothing;

create table if not exists public.z_rate_notices (
  id uuid primary key default gen_random_uuid(),
  new_markup numeric not null check (new_markup between 0 and 50),
  new_partner numeric not null check (new_partner between 0 and 50),
  old_markup numeric, old_partner numeric,
  effective_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'applied', 'cancelled')),
  created_by text, created_at timestamptz not null default now(), applied_at timestamptz, last_notice_day date
);
alter table public.z_rate_notices enable row level security;
revoke all on public.z_rate_notices from anon, authenticated;

create or replace function public.z_rate_tell(p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare u text[];
begin
  select array_agg(distinct x) into u from (
    select coalesce(p.owner_uid, (select c.uid from public.z_contacts c where lower(c.email) = lower(p.owner_email) limit 1)) x from public.partners p
  ) s where x is not null;
  if u is null then return; end if;
  perform public.z_pts_notify(u, p_title, p_body, '/taxi');
end $$;
revoke all on function public.z_rate_tell(text, text) from public, anon, authenticated;

create or replace function public.rate_notice_create(p_markup numeric, p_partner numeric, p_effective timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e timestamptz; id_ uuid; om numeric := public.z_pct('markup_pct', 10); op numeric := public.z_pct('partner_pct', 0);
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_markup is null or p_partner is null or p_markup < 0 or p_markup > 50 or p_partner < 0 or p_partner > 50 then return jsonb_build_object('ok', false, 'error', 'range'); end if;
  if exists (select 1 from public.z_rate_notices where status = 'scheduled') then return jsonb_build_object('ok', false, 'error', 'already'); end if;
  e := greatest(coalesce(p_effective, now() + interval '15 days'), now() + interval '15 days');
  insert into public.z_rate_notices(new_markup, new_partner, old_markup, old_partner, effective_at, created_by)
  values (p_markup, p_partner, om, op, e, public.z_uid()) returning id into id_;
  perform public.z_rate_tell('Changement de taux Zetwal',
    'Nouveau taux : partenaire ' || p_partner || ' %, acheteur ' || p_markup || ' % à partir du ' || to_char(e at time zone 'America/Port-au-Prince', 'DD/MM/YYYY') || '. Zetwal va vous contacter pour expliquer.');
  perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Changement de taux programmé',
    'body', 'Contactez chaque partenaire pour expliquer le nouveau taux (' || p_partner || ' % / ' || p_markup || ' %). Message quotidien automatique jusqu''au ' || to_char(e at time zone 'America/Port-au-Prince', 'DD/MM/YYYY') || '.', 'url', '/admin'));
  return jsonb_build_object('ok', true, 'id', id_, 'effective_at', e);
end $$;

create or replace function public.rate_notice_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  update public.z_rate_notices set status = 'cancelled' where id = p_id and status = 'scheduled';
  get diagnostics n = row_count;
  if n > 0 then perform public.z_rate_tell('Changement de taux annulé', 'Zetwal a annulé le changement de taux annoncé. Les taux actuels restent en vigueur.'); end if;
  return jsonb_build_object('ok', n > 0);
end $$;

create or replace function public.rate_notice_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'markup', public.z_pct('markup_pct', 10), 'partner', public.z_pct('partner_pct', 0),
    'rows', coalesce((select jsonb_agg(to_jsonb(r) - 'created_by' order by created_at desc) from (select * from public.z_rate_notices order by created_at desc limit 20) r), '[]'::jsonb));
end $$;

/* partenaire : le préavis en cours (affiché dans son rapport) */
create or replace function public.z_rate_current() returns jsonb
language sql stable security definer set search_path = public as $$
  select (select jsonb_build_object('markup', new_markup, 'partner', new_partner, 'effective_at', effective_at, 'old_markup', old_markup, 'old_partner', old_partner)
            from public.z_rate_notices where status = 'scheduled' order by created_at desc limit 1)
$$;
revoke all on function public.z_rate_current() from public, anon, authenticated;

create or replace function public.z_rate_tick() returns text
language plpgsql security definer set search_path = public as $$
declare loc timestamp := now() at time zone 'America/Port-au-Prince'; n record; days int;
begin
  for n in select * from public.z_rate_notices where status = 'scheduled' loop
    if n.effective_at <= now() then
      insert into public.site_settings(key, value, updated_at) values ('markup_pct', n.new_markup::text, now()), ('partner_pct', n.new_partner::text, now())
        on conflict (key) do update set value = excluded.value, updated_at = now();
      update public.z_rate_notices set status = 'applied', applied_at = now() where id = n.id;
      perform public.z_rate_tell('Nouveau taux en vigueur', 'Taux Zetwal depuis aujourd''hui : partenaire ' || n.new_partner || ' %, acheteur ' || n.new_markup || ' %. Les commandes déjà passées gardent l''ancien taux.');
    elsif extract(hour from loc) >= 10 and (n.last_notice_day is distinct from loc::date) then
      update public.z_rate_notices set last_notice_day = loc::date where id = n.id;
      days := greatest(0, ceil(extract(epoch from (n.effective_at - now())) / 86400))::int;
      perform public.z_rate_tell('Taux Zetwal : encore ' || days || ' jour(s)',
        'Nouveau taux le ' || to_char(n.effective_at at time zone 'America/Port-au-Prince', 'DD/MM/YYYY') || ' : partenaire ' || n.new_partner || ' %, acheteur ' || n.new_markup || ' %.');
    end if;
  end loop;
  return 'ok';
end $$;
revoke all on function public.z_rate_tick() from public, anon, authenticated;

grant execute on function public.rate_notice_create(numeric, numeric, timestamptz), public.rate_notice_cancel(uuid), public.rate_notice_list() to authenticated;
revoke execute on function public.rate_notice_create(numeric, numeric, timestamptz), public.rate_notice_cancel(uuid), public.rate_notice_list() from anon;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rate_tick', '7 * * * *', 'select public.z_rate_tick()');
  end if;
end $$;
