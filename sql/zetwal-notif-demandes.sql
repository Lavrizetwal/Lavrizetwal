-- Chaque nouvelle demande (livreur, restaurant, magasin) crée une notification dans l'admin (onglet Notifications),
-- en plus du push existant. Rattrapage des demandes déjà en attente.
create or replace function public.z_notif_app_new() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_who text; v_kind text;
begin
  v_kind := case NEW.kind when 'driver' then 'Livreur / chauffeur' when 'manje' then 'Restaurant' when 'pake' then 'Magasin' else coalesce(NEW.kind,'Partenaire') end;
  v_who := coalesce(nullif(btrim(coalesce(NEW.biz_name,'')),''), nullif(btrim(coalesce(NEW.first_name,'')||' '||coalesce(NEW.last_name,'')),''), 'Nouveau candidat');
  insert into public.notifications(type,title,message,target,metadata,read)
  values ('application','Nouvelle demande de partenariat : '||v_who,
          v_kind||' · '||v_who||'. À examiner dans « Demandes reçues ».','admin',
          jsonb_build_object('application_id',NEW.id,'kind',NEW.kind),false);
  return NEW;
exception when others then return NEW;
end $$;
drop trigger if exists z_notif_app_new on public.applications;
create trigger z_notif_app_new after insert on public.applications for each row execute function public.z_notif_app_new();
