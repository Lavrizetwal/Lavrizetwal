-- Notes réelles des partenaires pour Shop : affichées seulement à partir de 3 avis non masqués
create or replace function public.shop_partner_ratings()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(pid, jsonb_build_object('a', av, 'n', n)), '{}'::jsonb)
  from (select partner_id::text pid, round(avg(rating)::numeric, 1) av, count(*) n
        from public.partner_reviews where not hidden and rating between 1 and 5
        group by partner_id having count(*) >= 3) r;
$$;
grant execute on function public.shop_partner_ratings() to anon, authenticated;
