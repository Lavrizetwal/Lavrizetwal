-- Zetwal — preuve sociale réelle pour le Shop (5 déc. 2026)
-- Renvoie, pour chaque article/produit réellement commandé par au moins 3 personnes différentes sur 30 jours, le nombre de personnes.
-- Aucune donnée personnelle n'est exposée : uniquement id → nombre. Rien n'est affiché sous le seuil (pas de faux chiffres).
create or replace function public.shop_social() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  with b as (
    select o.product_id::text as pid, lower(coalesce(nullif(o.client_email, ''), o.client_name, o.id::text)) as buyer
      from public.orders o where o.product_id is not null and o.created_at > now() - interval '30 days' and coalesce(o.status, '') not in ('refused', 'cancelled')
    union all
    select s.product_id::text, lower(coalesce(nullif(s.client_email, ''), s.client_name, s.id::text))
      from public.sales s where s.product_id is not null and s.created_at > now() - interval '30 days' and coalesce(s.status, '') not in ('cancelled', 'refused')
    union all
    select (it ->> 'id'), 'u:' || m.client_uid
      from public.move_orders m cross join lateral jsonb_array_elements(case when jsonb_typeof(m.items) = 'array' then m.items else '[]'::jsonb end) it
     where m.created_at > now() - interval '30 days' and m.status <> 'cancelled' and m.client_uid is not null and (it ->> 'id') is not null
  ), c as (select pid, count(distinct buyer) n from b group by pid having count(distinct buyer) >= 3)
  select coalesce(jsonb_object_agg(pid, n), '{}'::jsonb) into r from c;
  return r;
end $$;
grant execute on function public.shop_social() to anon, authenticated;
