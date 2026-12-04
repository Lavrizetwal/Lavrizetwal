-- Zetwal — journal exact des commandes, tables d'acceptation acheteur/passager, contrat imposé aux articles, push de chat (4 déc. 2026)

/* 1. Journal exact : ce que le client a commandé (instantané à l'insertion), puis chaque étape de remise. Ajout seulement. */
create table if not exists public.z_order_log (
  id bigserial primary key,
  order_id uuid not null,
  event text not null,
  snapshot jsonb not null,
  by_uid text,
  at timestamptz not null default now()
);
create index if not exists z_order_log_order on public.z_order_log(order_id, id);
alter table public.z_order_log enable row level security;
revoke all on public.z_order_log from anon, authenticated;

create or replace function public.z_order_log_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare ev text := null;
begin
  if tg_op = 'INSERT' then ev := 'commande';
  elsif new.pickup_driver_ok_at is not null and old.pickup_driver_ok_at is null then ev := 'chauffeur_a_pris';
  elsif new.pickup_partner_ok_at is not null and old.pickup_partner_ok_at is null then ev := 'partenaire_a_remis';
  elsif new.partner_ok_at is not null and old.partner_ok_at is null then ev := 'partenaire_confirme';
  elsif new.status is distinct from old.status and new.status in ('arrived', 'picked', 'done', 'cancelled', 'absent') then ev := 'statut_' || new.status;
  end if;
  if ev is null then return new; end if;
  insert into public.z_order_log(order_id, event, snapshot, by_uid)
  values (new.id, ev, jsonb_build_object('items', new.items, 'subtotal', new.subtotal, 'service_fee', new.service_fee, 'delivery_fee', new.delivery_fee, 'total', new.total,
    'commission', new.commission, 'status', new.status, 'order_mode', new.order_mode, 'address', new.address, 'lat', new.lat, 'lng', new.lng, 'notes', new.notes,
    'paid_with', new.paid_with, 'points_used', new.points_used, 'terms_ack', new.terms_ack, 'driver_uid', new.driver_uid, 'confirm_mode', new.confirm_mode), public.z_uid());
  return new;
end $$;
drop trigger if exists z_order_log_t on public.move_orders;
create trigger z_order_log_t after insert or update on public.move_orders for each row execute function public.z_order_log_write();

create or replace function public.order_log(p_order uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select client_uid, partner_id, driver_uid into o from public.move_orders where id = p_order;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if not (public.z_uid() in (o.client_uid, o.driver_uid) or public.is_admin() or public.z_any_staff() or (o.partner_id is not null and o.partner_id in (select public.z_partner_ids()))) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((select jsonb_agg(jsonb_build_object('event', event, 'at', at, 'snapshot', snapshot) order by id) from public.z_order_log where order_id = p_order), '[]'::jsonb));
end $$;
grant execute on function public.order_log(uuid) to authenticated;
revoke execute on function public.order_log(uuid) from anon;

/* 2. Acceptations : règles acheteur (commande) et passager (course) */
alter table public.rides add column if not exists terms_ack jsonb;
create table if not exists public.z_acceptances (
  id bigserial primary key,
  uid text not null, doc text not null check (doc in ('acheteur', 'passager', 'partenaire')),
  version text not null, ack jsonb, ip text, ua text, ref uuid, at timestamptz not null default now()
);
create index if not exists z_acceptances_uid on public.z_acceptances(uid, doc, at desc);
alter table public.z_acceptances enable row level security;
revoke all on public.z_acceptances from anon, authenticated;

create or replace function public.z_accept_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare hdr jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb); d text := case tg_table_name when 'rides' then 'passager' else 'acheteur' end; uid_ text := new.client_uid;
begin
  if uid_ is null or coalesce(new.terms_ack ->> 'v', '') = '' then return new; end if;
  insert into public.z_acceptances(uid, doc, version, ack, ip, ua, ref)
  values (uid_, d, new.terms_ack ->> 'v', new.terms_ack, left(coalesce(hdr ->> 'x-forwarded-for', ''), 60), left(coalesce(hdr ->> 'user-agent', ''), 200), new.id);
  return new;
exception when others then return new;
end $$;
drop trigger if exists z_accept_mo on public.move_orders;
create trigger z_accept_mo after insert on public.move_orders for each row execute function public.z_accept_write();
drop trigger if exists z_accept_rides on public.rides;
create trigger z_accept_rides after insert on public.rides for each row execute function public.z_accept_write();

create or replace function public.acceptance_admin(p_uid text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.z_any_staff()) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((select jsonb_agg(to_jsonb(a) - 'ua' order by at desc) from (select * from public.z_acceptances where p_uid is null or uid = p_uid order by at desc limit 200) a), '[]'::jsonb));
end $$;
grant execute on function public.acceptance_admin(text) to authenticated;
revoke execute on function public.acceptance_admin(text) from anon;

/* 3. Un article ne se publie pas sans contrat signé (staff exempté) */
create or replace function public.z_items_need_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_authed() or public.is_admin() or public.z_any_staff() then return new; end if;
  if not exists (select 1 from public.partner_contracts c where c.partner_id = new.partner_id or c.user_uid = public.z_uid()) then
    raise exception 'contrat_requis' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists z_items_contract on public.partner_items;
create trigger z_items_contract before insert on public.partner_items for each row execute function public.z_items_need_contract();

/* 4. Push à chaque nouveau message de chat (message envoyé, pas retenu) */
create or replace function public.z_thread_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.threads; pu text; pv text := left(new.body, 60);
begin
  if new.status <> 'sent' then return new; end if;
  select * into t from public.threads where id = new.thread_id;
  if not found then return new; end if;
  if new.sender_role = 'client' then
    pu := case when t.partner_id is not null then public.z_partner_uid(t.partner_id) end;
    if pu is not null then perform public.z_pts_notify(array[pu], 'Mesaj nouvo : ' || coalesce(t.client_name, 'kliyan'), pv, '/taxi'); end if;
    perform public.z_push_fire(jsonb_build_object('op', 'event', 'ev', 'admin_note', 'title', 'Mesaj kliyan', 'body', coalesce(t.client_name, 'Kliyan') || ' : ' || pv, 'url', '/admin'));
  else
    perform public.z_pts_notify(array[t.client_uid], 'Mesaj nouvo de ' || new.sender_name, pv, '/taxi');
    if new.sender_role = 'staff' and t.partner_id is not null then
      pu := public.z_partner_uid(t.partner_id);
      if pu is not null then perform public.z_pts_notify(array[pu], 'Mesaj nouvo de Zetwal', pv, '/taxi'); end if;
    end if;
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists z_thread_push on public.thread_messages;
create trigger z_thread_push after insert on public.thread_messages for each row execute function public.z_thread_push();
