/* ═════════════════════════════════════════════════════════════════════
   ZETWAL — Retrait en argent des partenaires (règles du 4 déc. 2026)
   · minimum 50 G, aucun frais ; 1 point = 1 G (taux z_partner_rate déjà appliqué plus haut)
   · demande faite 24 h avant ; paiements du lundi au jeudi ; toute demande faite à partir du
     vendredi (ou dont l'échéance tombe vendredi à dimanche) est payable le lundi à partir de midi
   · trois modes : moncash, virement, especes (signature à la réception)
   · les points sont débités par l'opération serveur « charge » (raison « retrait ») ; la demande
     vérifie que ce débit existe vraiment dans points_ops
   · code de retrait à 6 chiffres calculé côté serveur, change toutes les 60 s ; il s'affiche dans le
     compte du titulaire connecté ; l'agent Zetwal le saisit pour payer (courant ou minute précédente)
   · journal complet (partner_withdrawal_log)
   Fuseau : America/Port-au-Prince.
   ═════════════════════════════════════════════════════════════════════ */

create table if not exists public.partner_withdrawals (
  id uuid primary key default gen_random_uuid(),
  partner_uid text not null,
  partner_id uuid not null,
  amount numeric not null check (amount >= 50 and amount <= 1000000),
  method text not null check (method in ('moncash', 'virement', 'especes')),
  account text,
  txn uuid not null unique,
  status text not null default 'requested' check (status in ('requested', 'paid', 'cancelled')),
  code_secret text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  requested_at timestamptz not null default now(),
  pay_after timestamptz not null,
  paid_at timestamptz,
  paid_by text,
  pay_ref text,
  signature text,
  bad_tries int not null default 0,
  last_bad_at timestamptz,
  cancelled_at timestamptz
);
create index if not exists partner_withdrawals_uid on public.partner_withdrawals (partner_uid, requested_at desc);
create index if not exists partner_withdrawals_status on public.partner_withdrawals (status, pay_after);
alter table public.partner_withdrawals enable row level security;

create table if not exists public.partner_withdrawal_log (
  id bigserial primary key,
  withdrawal_id uuid not null,
  event text not null,
  actor text,
  at timestamptz not null default now(),
  meta jsonb
);
alter table public.partner_withdrawal_log enable row level security;

/* ── échéance : demande + 24 h, jamais un vendredi/samedi/dimanche ; sinon lundi 12 h ── */
create or replace function public.z_wd_pay_after(ts timestamptz) returns timestamptz
language plpgsql stable set search_path = public as $$
declare loc timestamp := ts at time zone 'America/Port-au-Prince'; t timestamp;
begin
  t := loc + interval '24 hours';
  if extract(dow from loc) in (0, 5, 6) or extract(dow from t) in (0, 5, 6) then
    return ((date_trunc('week', loc)::date + 7) + time '12:00') at time zone 'America/Port-au-Prince';
  end if;
  return t at time zone 'America/Port-au-Prince';
end $$;

/* jour de paiement : lundi à jeudi (heure d'Haïti) */
create or replace function public.z_wd_open_day(ts timestamptz default now()) returns boolean
language sql stable set search_path = public as $$
  select extract(dow from (ts at time zone 'America/Port-au-Prince')) between 1 and 4 $$;

/* code à 6 chiffres pour une minute donnée (HMAC-SHA256 + troncature, comme TOTP) */
create or replace function public.z_wd_code(secret text, step bigint) returns text
language plpgsql immutable set search_path = public, extensions as $$
declare h bytea; o int; n bigint;
begin
  h := extensions.hmac(convert_to(step::text, 'UTF8'), convert_to(secret, 'UTF8'), 'sha256');
  o := get_byte(h, 31) & 15;
  n := ((get_byte(h, o) & 127)::bigint << 24) | (get_byte(h, o + 1)::bigint << 16) | (get_byte(h, o + 2)::bigint << 8) | get_byte(h, o + 3)::bigint;
  return lpad((n % 1000000)::text, 6, '0');
end $$;

create or replace function public.z_wd_partner() returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.partners p
   where p.active is not false
     and (p.owner_uid = public.z_uid() or (public.z_verified() and lower(p.owner_email) = public.z_email()))
   order by p.id limit 1 $$;

create or replace function public.z_wd_log(p_id uuid, p_event text, p_actor text, p_meta jsonb default null) returns void
language sql security definer set search_path = public as $$
  insert into public.partner_withdrawal_log(withdrawal_id, event, actor, meta) values (p_id, p_event, p_actor, p_meta) $$;

/* vue du partenaire : jamais le secret ni la signature */
create or replace function public.z_wd_row(w public.partner_withdrawals) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object('id', w.id, 'txn', w.txn, 'amount', w.amount, 'method', w.method, 'account', w.account, 'status', w.status,
    'requested_at', w.requested_at, 'pay_after', w.pay_after, 'paid_at', w.paid_at, 'pay_ref', w.pay_ref,
    'ready', (w.status = 'requested' and now() >= w.pay_after and public.z_wd_open_day()),
    'has_signature', w.signature is not null) $$;

/* ── contrôle avant de débiter les points (l'écran l'appelle avant l'opération « charge ») ── */
create or replace function public.withdrawal_quote(p_amount numeric, p_method text default 'especes') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare amt numeric := round(coalesce(p_amount, 0), 2);
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if public.z_wd_partner() is null then return jsonb_build_object('ok', false, 'error', 'not_partner'); end if;
  if p_method not in ('moncash', 'virement', 'especes') then return jsonb_build_object('ok', false, 'error', 'method'); end if;
  if amt < 50 then return jsonb_build_object('ok', false, 'error', 'min', 'min', 50); end if;
  if amt > 1000000 then return jsonb_build_object('ok', false, 'error', 'max'); end if;
  if (select count(*) from public.partner_withdrawals where partner_uid = public.z_uid() and status = 'requested') >= 3 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  return jsonb_build_object('ok', true, 'amount', amt, 'pay_after', public.z_wd_pay_after(now()), 'min', 50);
end $$;

/* ── création de la demande, après le débit des points (txn = identifiant du débit « charge ») ── */
create or replace function public.withdrawal_request(p_amount numeric, p_method text, p_account text, p_txn uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare amt numeric := round(coalesce(p_amount, 0), 2); pid uuid; acc text := nullif(btrim(coalesce(p_account, '')), ''); w public.partner_withdrawals; q jsonb;
begin
  q := public.withdrawal_quote(amt, p_method);
  if (q ->> 'ok') <> 'true' then return q; end if;
  pid := public.z_wd_partner();
  if p_method <> 'especes' and (acc is null or length(acc) < 3 or length(acc) > 80) then return jsonb_build_object('ok', false, 'error', 'account'); end if;
  if p_method = 'especes' then acc := null; end if;
  /* le débit doit exister, appartenir au titulaire, porter sur ce montant, et être récent */
  if not exists (select 1 from public.points_ops o
                  where o.id = p_txn and o.uid = public.z_uid() and o.op = 'charge' and o.status = 'done'
                    and o.ref = 'retrait' and o.amount = amt and o.created_at > now() - interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'no_debit');
  end if;
  begin
    insert into public.partner_withdrawals(partner_uid, partner_id, amount, method, account, txn, pay_after)
    values (public.z_uid(), pid, amt, p_method, acc, p_txn, public.z_wd_pay_after(now())) returning * into w;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'duplicate');
  end;
  perform public.z_wd_log(w.id, 'requested', public.z_uid(), jsonb_build_object('amount', amt, 'method', p_method));
  return jsonb_build_object('ok', true, 'withdrawal', public.z_wd_row(w));
end $$;

create or replace function public.withdrawal_mine() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_authed() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.z_wd_row(w) order by w.requested_at desc)
                     from (select * from public.partner_withdrawals where partner_uid = public.z_uid() order by requested_at desc limit 30) w), '[]'::jsonb);
end $$;

/* ── code affiché dans le compte du titulaire : seulement un jour de paiement, échéance atteinte ── */
create or replace function public.withdrawal_code(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w public.partner_withdrawals; st bigint := floor(extract(epoch from now()) / 60);
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into w from public.partner_withdrawals where id = p_id and partner_uid = public.z_uid();
  if not found or w.status <> 'requested' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if now() < w.pay_after then return jsonb_build_object('ok', false, 'error', 'too_early', 'pay_after', w.pay_after); end if;
  if not public.z_wd_open_day() then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  return jsonb_build_object('ok', true, 'code', public.z_wd_code(w.code_secret, st), 'secs', 60 - (extract(epoch from now())::bigint % 60));
end $$;

/* annulation : permise seulement si les points ont déjà été rendus par l'opération « refund » (15 minutes) */
create or replace function public.withdrawal_cancel(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.partner_withdrawals;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into w from public.partner_withdrawals where id = p_id and partner_uid = public.z_uid() for update;
  if not found or w.status <> 'requested' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not exists (select 1 from public.points_ops o where o.id = w.txn and o.uid = w.partner_uid and o.status = 'refunded') then
    return jsonb_build_object('ok', false, 'error', 'not_refunded');
  end if;
  update public.partner_withdrawals set status = 'cancelled', cancelled_at = now() where id = w.id;
  perform public.z_wd_log(w.id, 'cancelled', public.z_uid(), null);
  return jsonb_build_object('ok', true);
end $$;

/* ── côté Zetwal ── */
create or replace function public.withdrawal_admin_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_staff(array['cashpay', 'partners']) then raise exception 'interdit' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x.requested_at desc) from (
    select w.id, w.amount, w.method, w.account, w.status, w.requested_at, w.pay_after, w.paid_at, w.paid_by, w.pay_ref,
           (w.signature is not null) as has_signature, p.name as partner_name,
           (w.status = 'requested' and now() >= w.pay_after and public.z_wd_open_day()) as ready,
           (w.bad_tries >= 5 and w.last_bad_at > now() - interval '15 minutes') as locked
      from public.partner_withdrawals w left join public.partners p on p.id = w.partner_id
     order by w.requested_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.withdrawal_pay(p_id uuid, p_code text, p_ref text default null, p_signature text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.partner_withdrawals; st bigint := floor(extract(epoch from now()) / 60); ok boolean; who text := coalesce(public.z_email(), public.z_uid());
begin
  if not public.z_staff(array['cashpay', 'partners']) then raise exception 'interdit' using errcode = '42501'; end if;
  select * into w from public.partner_withdrawals where id = p_id for update;
  if not found or w.status <> 'requested' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if now() < w.pay_after then return jsonb_build_object('ok', false, 'error', 'too_early', 'pay_after', w.pay_after); end if;
  if not public.z_wd_open_day() then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if w.bad_tries >= 5 and w.last_bad_at > now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  ok := btrim(coalesce(p_code, '')) in (public.z_wd_code(w.code_secret, st), public.z_wd_code(w.code_secret, st - 1));
  if not ok then
    update public.partner_withdrawals set bad_tries = case when last_bad_at > now() - interval '15 minutes' then bad_tries + 1 else 1 end, last_bad_at = now() where id = w.id;
    perform public.z_wd_log(w.id, 'bad_code', who, null);
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  if w.method = 'especes' then
    if p_signature is null or p_signature !~ '^data:image/(png|jpeg);base64,' or length(p_signature) < 300 or length(p_signature) > 150000 then
      return jsonb_build_object('ok', false, 'error', 'signature');
    end if;
  else
    if p_ref is null or length(btrim(p_ref)) < 3 or length(p_ref) > 80 then return jsonb_build_object('ok', false, 'error', 'ref'); end if;
  end if;
  update public.partner_withdrawals set status = 'paid', paid_at = now(), paid_by = who, pay_ref = nullif(btrim(coalesce(p_ref, '')), ''),
         signature = case when method = 'especes' then p_signature else null end, bad_tries = 0 where id = w.id;
  perform public.z_wd_log(w.id, 'paid', who, jsonb_build_object('method', w.method, 'amount', w.amount));
  return jsonb_build_object('ok', true);
end $$;

/* signature d'un paiement en espèces, pour impression (staff) */
create or replace function public.withdrawal_admin_signature(p_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.z_staff(array['cashpay', 'partners']) then raise exception 'interdit' using errcode = '42501'; end if;
  return (select signature from public.partner_withdrawals where id = p_id);
end $$;

revoke all on public.partner_withdrawals, public.partner_withdrawal_log from anon, authenticated;
revoke execute on function public.z_wd_code(text, bigint), public.z_wd_log(uuid, text, text, jsonb), public.z_wd_partner(), public.z_wd_row(public.partner_withdrawals) from public, anon, authenticated;
revoke execute on function public.withdrawal_quote(numeric, text), public.withdrawal_request(numeric, text, text, uuid), public.withdrawal_mine(), public.withdrawal_code(uuid),
  public.withdrawal_cancel(uuid), public.withdrawal_admin_list(), public.withdrawal_pay(uuid, text, text, text), public.withdrawal_admin_signature(uuid) from public, anon;
grant execute on function public.withdrawal_quote(numeric, text), public.withdrawal_request(numeric, text, text, uuid), public.withdrawal_mine(), public.withdrawal_code(uuid),
  public.withdrawal_cancel(uuid), public.withdrawal_admin_list(), public.withdrawal_pay(uuid, text, text, text), public.withdrawal_admin_signature(uuid) to authenticated;
