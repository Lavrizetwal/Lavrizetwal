/* ═════════════════════════════════════════════════════════════════════
   ZETWAL — Conversation client / Zetwal / partenaire (règle du 4 déc. 2026)
   · le client écrit à Zetwal, Zetwal relaie au partenaire, et inversement ; le relais est automatique :
     un fil unique par (client, partenaire, commande), lu par les trois parties
   · le partenaire voit le prénom du client, jamais son e-mail ni son téléphone ; le client voit « Partenaire »
   · un message qui contient un contact (z_has_contact) ou un produit interdit (z_has_banned) n'est PAS relayé :
     il est retenu (status = held), visible seulement par son auteur et par Zetwal, qui le libère ou le supprime
   · aucun accès direct aux tables : tout passe par les fonctions thread_*
   ═════════════════════════════════════════════════════════════════════ */

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  client_uid text not null,
  client_name text,
  partner_id uuid,
  order_id uuid,
  topic text,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  closed boolean not null default false
);
create index if not exists threads_client on public.threads (client_uid, last_at desc);
create index if not exists threads_partner on public.threads (partner_id, last_at desc);
alter table public.threads enable row level security;

create table if not exists public.thread_messages (
  id bigserial primary key,
  thread_id uuid not null references public.threads(id) on delete cascade,
  sender_role text not null check (sender_role in ('client', 'partner', 'staff')),
  sender_uid text not null,
  sender_name text,
  body text not null check (char_length(body) between 1 and 1000),
  status text not null default 'sent' check (status in ('sent', 'held')),
  hold_reason text,
  created_at timestamptz not null default now()
);
create index if not exists thread_messages_thread on public.thread_messages (thread_id, id);
alter table public.thread_messages enable row level security;

create table if not exists public.thread_reads (
  thread_id uuid not null references public.threads(id) on delete cascade,
  reader text not null,
  last_id bigint not null default 0,
  primary key (thread_id, reader)
);
alter table public.thread_reads enable row level security;

/* produits et sujets interdits (drogues, armes) : même esprit que les règles partenaires */
create or replace function public.z_has_banned(t text) returns boolean
language plpgsql immutable set search_path = public as $$
declare s text;
begin
  if t is null then return false; end if;
  s := translate(lower(t), 'éèêëàâäîïôöùûüç', 'eeeeaaaiioouuuc');
  return s ~ '(cocaine|kokayin|crack|heroine|eroyin|marijuana|marijwana|ganja|cannabis|\mweed\M|ecstasy|\mmolly\M|methamphetamine|\mdrogue|\mdwog|stupefiant)'
      or s ~ '(pistolet|pistole|revolver|kalachnikov|kalach\M|fusil|\marme a feu|\mzam afe|munition|minisyon|grenade|explosif|\mbombe?\M|dynamite)';
end $$;

/* qui est l'appelant dans ce fil ? */
create or replace function public.z_thread_role(t public.threads) returns text
language sql stable security definer set search_path = public as $$
  select case
    when t.client_uid = public.z_uid() then 'client'
    when t.partner_id is not null and t.partner_id in (select public.z_partner_ids()) then 'partner'
    when public.z_any_staff() then 'staff'
    else null end $$;

/* le client ouvre (ou retrouve) le fil avec un partenaire, ou avec Zetwal seul (p_partner null) */
create or replace function public.thread_open(p_partner uuid default null, p_order uuid default null, p_topic text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; nm text;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if p_partner is not null and not exists (select 1 from public.partners where id = p_partner and active) then
    return jsonb_build_object('ok', false, 'error', 'partner');
  end if;
  if p_order is not null and not exists (select 1 from public.move_orders where id = p_order and (client_uid = public.z_uid() or lower(client_email) = public.z_email())) then
    return jsonb_build_object('ok', false, 'error', 'order');
  end if;
  select * into t from public.threads
   where client_uid = public.z_uid() and partner_id is not distinct from p_partner and order_id is not distinct from p_order and not closed
   order by created_at desc limit 1;
  if not found then
    nm := coalesce(nullif(btrim(auth.jwt() ->> 'name'), ''), split_part(coalesce(public.z_email(), 'Kliyan'), '@', 1));
    if (select count(*) from public.threads where client_uid = public.z_uid() and created_at > now() - interval '1 day') >= 10 then
      return jsonb_build_object('ok', false, 'error', 'too_many');
    end if;
    insert into public.threads(client_uid, client_name, partner_id, order_id, topic)
    values (public.z_uid(), left(nm, 40), p_partner, p_order, left(nullif(btrim(coalesce(p_topic, '')), ''), 80)) returning * into t;
  end if;
  return jsonb_build_object('ok', true, 'id', t.id);
end $$;

create or replace function public.thread_send(p_thread uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; r text; b text := btrim(coalesce(p_body, '')); st text := 'sent'; why text; nm text; mid bigint;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into t from public.threads where id = p_thread;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  r := public.z_thread_role(t);
  if r is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if t.closed and r <> 'staff' then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if char_length(b) < 1 or char_length(b) > 1000 then return jsonb_build_object('ok', false, 'error', 'length'); end if;
  if (select count(*) from public.thread_messages where sender_uid = public.z_uid() and created_at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'rate');
  end if;
  if r <> 'staff' then
    if public.z_has_contact(b) then st := 'held'; why := 'contact';
    elsif public.z_has_banned(b) then st := 'held'; why := 'interdit'; end if;
  end if;
  nm := case r when 'client' then t.client_name
               when 'partner' then coalesce((select name from public.partners where id = t.partner_id), 'Partenaire')
               else 'Zetwal' end;
  insert into public.thread_messages(thread_id, sender_role, sender_uid, sender_name, body, status, hold_reason)
  values (t.id, r, public.z_uid(), nm, b, st, why) returning id into mid;
  if st = 'sent' then update public.threads set last_at = now() where id = t.id; end if;
  return jsonb_build_object('ok', true, 'id', mid, 'held', st = 'held', 'reason', why);
end $$;

/* mes fils (client : les siens ; partenaire : ceux de ses magasins ; Zetwal : tous) */
create or replace function public.thread_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare staff boolean;
begin
  if not public.z_authed() then return '[]'::jsonb; end if;
  staff := public.z_any_staff();
  return coalesce((select jsonb_agg(x order by x.last_at desc) from (
    select t.id, t.topic, t.order_id, t.partner_id, t.last_at, t.closed,
           case when staff then t.client_name else null end as client_name_staff,
           case when t.client_uid = public.z_uid() then 'client' when staff then 'staff' else 'partner' end as role,
           (select p.name from public.partners p where p.id = t.partner_id) as partner_name,
           (select left(m.body, 80) from public.thread_messages m where m.thread_id = t.id and (m.status = 'sent' or staff or m.sender_uid = public.z_uid()) order by m.id desc limit 1) as last_body,
           (select count(*) from public.thread_messages m
              where m.thread_id = t.id and m.sender_uid <> public.z_uid()
                and (m.status = 'sent' or staff)
                and m.id > coalesce((select r.last_id from public.thread_reads r where r.thread_id = t.id and r.reader = public.z_uid()), 0)) as unread,
           (select count(*) from public.thread_messages m where m.thread_id = t.id and m.status = 'held') as held
      from public.threads t
     where staff or t.client_uid = public.z_uid() or (t.partner_id is not null and t.partner_id in (select public.z_partner_ids()))
     order by t.last_at desc limit 100) x), '[]'::jsonb);
end $$;

/* messages d'un fil, vus selon le rôle ; marque comme lu */
create or replace function public.thread_get(p_thread uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; r text; msgs jsonb; mx bigint;
begin
  if not public.z_authed() then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into t from public.threads where id = p_thread;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  r := public.z_thread_role(t);
  if r is null then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'role', m.sender_role, 'mine', m.sender_uid = public.z_uid(),
           'name', case when r = 'staff' then m.sender_name
                        when m.sender_role = 'staff' then 'Zetwal'
                        when r = 'client' then case when m.sender_role = 'partner' then 'Patnè (via Zetwal)' else 'Ou' end
                        else case when m.sender_role = 'client' then split_part(coalesce(m.sender_name, 'Kliyan'), ' ', 1) else 'Ou' end end,
           'body', m.body, 'held', m.status = 'held', 'reason', case when r = 'staff' then m.hold_reason else null end, 'at', m.created_at) order by m.id), '[]'::jsonb),
         coalesce(max(m.id), 0)
    into msgs, mx
    from public.thread_messages m
   where m.thread_id = t.id and (m.status = 'sent' or r = 'staff' or m.sender_uid = public.z_uid());
  insert into public.thread_reads(thread_id, reader, last_id) values (t.id, public.z_uid(), mx)
  on conflict (thread_id, reader) do update set last_id = greatest(public.thread_reads.last_id, excluded.last_id);
  return jsonb_build_object('ok', true, 'role', r, 'topic', t.topic, 'order_id', t.order_id, 'closed', t.closed,
    'partner', (select name from public.partners where id = t.partner_id),
    'client', case when r = 'staff' then t.client_name else null end, 'messages', msgs);
end $$;

create or replace function public.thread_unread() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((x ->> 'unread')::int), 0)::int from jsonb_array_elements(public.thread_list()) x $$;

/* Zetwal libère (envoie) ou supprime un message retenu */
create or replace function public.thread_review(p_msg bigint, p_release boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m public.thread_messages;
begin
  if not public.z_any_staff() then raise exception 'interdit' using errcode = '42501'; end if;
  select * into m from public.thread_messages where id = p_msg and status = 'held';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_release then
    update public.thread_messages set status = 'sent', hold_reason = null where id = m.id;
    update public.threads set last_at = now() where id = m.thread_id;
  else
    delete from public.thread_messages where id = m.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.thread_close(p_thread uuid, p_closed boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.z_any_staff() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.threads set closed = coalesce(p_closed, true) where id = p_thread;
  return jsonb_build_object('ok', found);
end $$;

revoke all on public.threads, public.thread_messages, public.thread_reads from anon, authenticated;
revoke execute on function public.z_thread_role(public.threads) from public, anon, authenticated;
revoke execute on function public.thread_open(uuid, uuid, text), public.thread_send(uuid, text), public.thread_list(), public.thread_get(uuid),
  public.thread_unread(), public.thread_review(bigint, boolean), public.thread_close(uuid, boolean) from public, anon;
grant execute on function public.thread_open(uuid, uuid, text), public.thread_send(uuid, text), public.thread_list(), public.thread_get(uuid),
  public.thread_unread(), public.thread_review(bigint, boolean), public.thread_close(uuid, boolean) to authenticated;
