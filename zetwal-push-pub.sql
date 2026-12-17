-- Pub produit par notification (3 par jour : 9 h, 14 h, 19 h Port-au-Prince) : categorie « pub », activee par defaut, coupable dans la cloche.
-- Reglages site_settings : zp_pub ('1' par defaut), zp_pub_hours ('9,14,19'). Edge function zpush v9 (supabase-functions/zpush/index.ts).
create or replace function public.push_clean_prefs(p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'enigme',  coalesce((p->>'enigme')  <> 'false', true),
    'savais',  coalesce((p->>'savais')  <> 'false', true),
    'citation',coalesce((p->>'citation')<> 'false', true),
    'service', coalesce((p->>'service') <> 'false', true),
    'msg',     coalesce((p->>'msg')     <> 'false', true),
    'sitiyasyon', coalesce((p->>'sitiyasyon') = 'true', false),
    'pub',     coalesce((p->>'pub')     <> 'false', true)) $$;
