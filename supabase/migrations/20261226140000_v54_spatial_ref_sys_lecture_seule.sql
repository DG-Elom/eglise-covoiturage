-- v54 (remplace v45, jamais fusionnée) : public.spatial_ref_sys en lecture seule pour anon et authenticated.
-- Table système de PostGIS (projections EPSG, aucune donnée de l'app), propriétaire supabase_admin.
-- Le rôle postgres ne peut ni y activer la RLS, ni retirer des droits donnés par supabase_admin
-- (un revoke répond « no privileges could be revoked » sans échouer). Il a en revanche le droit TRIGGER.
create or replace function public.spatial_ref_sys_lecture_seule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'spatial_ref_sys est en lecture seule' using errcode = '42501';
  end if;
  return null;
end;
$$;

create trigger spatial_ref_sys_lecture_seule
  before insert or update or delete or truncate on public.spatial_ref_sys
  for each statement execute function public.spatial_ref_sys_lecture_seule();

-- Contrôle : la migration échoue si anon ou authenticated peut encore écrire. « where false » ne touche aucune ligne.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    begin
      delete from public.spatial_ref_sys where false;
      raise exception 'v54 : % peut encore écrire dans spatial_ref_sys', r;
    exception when insufficient_privilege then null;
    end;
    perform 1 from public.spatial_ref_sys limit 1;
    reset role;
  end loop;
end;
$$;

-- Retour arrière (postgres n'est pas propriétaire de la table, il ne peut pas faire « drop trigger ») :
-- drop function public.spatial_ref_sys_lecture_seule() cascade;
