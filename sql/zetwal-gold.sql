-- Kat GOLD : reservee aux admins, aucune remise, aucun achat. Table separee de z_cards.
-- (migration kat_gold_admin appliquee le 2026-12-19 ; RPC gold_card_mine, gold_card_admin_list)
create table if not exists public.z_gold_cards (
  uid text primary key, email text, holder text not null, number text not null unique,
  status text not null default 'active' check (status in ('active','suspended')), created_at timestamptz not null default now());
alter table public.z_gold_cards enable row level security;
revoke all on public.z_gold_cards from anon, authenticated;
-- fonctions : voir la migration (gold_card_mine(p_holder default null) cree la carte a la 1re demande d'un admin, numero 9999 + 12 chiffres ;
-- gold_card_admin_list() liste pour l'admin).
-- 2e migration (kat_gold_ceo_nom45) : nom complet jusqu'a 45 lettres (defaut = nom du compte z_contacts, sinon ADMIN ZETWAL),
-- gold_card_set_holder(p_holder) pour le modifier ; carte affichee « CEO ».
