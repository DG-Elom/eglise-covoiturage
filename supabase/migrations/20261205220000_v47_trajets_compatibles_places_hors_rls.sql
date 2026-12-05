-- v47 : trajets_compatibles compte les places restantes hors RLS.
--
-- Bug (audit P0, B3) : trajets_compatibles() est SECURITY INVOKER et comptait
-- lui-même les réservations pending/accepted (CTE « reservees »). Appelée par
-- un passager depuis la recherche, elle comptait sous ses droits RLS : il ne
-- voit que ses propres demandes. Trajet de 2 places avec 2 demandes d'autres
-- passagers → la recherche affichait « 2/2 places » et proposait « Demander ».
--
-- Correctif : le comptage passe par instance_places_restantes() (SECURITY
-- DEFINER depuis v45, compte toutes les réservations pending/accepted de
-- l'instance, coalesce → 0 si instance introuvable = fail-closed).
--
-- Inchangé volontairement :
--   - signature et RETURNS TABLE identiques (create or replace : propriétaire
--     et GRANT anon/authenticated/service_role conservés) ;
--   - la fonction reste SECURITY INVOKER : la visibilité des trajets et
--     profils reste soumise à la RLS de l'appelant, seul le comptage est
--     délégué à la fonction definer ;
--   - filtre « places restantes > 0 », tri, limite 20, pas de search_path
--     ajouté (st_* résolus comme avant).
--
-- Test manuel (base locale) :
--   trajet places_total = 2, deux passagers A et B ont une résa pending sur
--   l'instance ; le passager C appelle trajets_compatibles(...) → l'instance
--   n'est plus retournée (avant : retournée avec places_restantes = 2).
--   Avec une seule résa d'un autre passager → places_restantes = 1.

create or replace function public.trajets_compatibles(
  p_passager_lat double precision,
  p_passager_lng double precision,
  p_culte_id uuid,
  p_sens public.sens_reservation,
  p_date date
)
returns table(
  trajet_id uuid,
  trajet_instance_id uuid,
  conducteur_id uuid,
  conducteur_prenom text,
  conducteur_photo_url text,
  depart_adresse text,
  heure_depart time without time zone,
  places_restantes integer,
  places_total integer,
  detour_km numeric,
  score numeric,
  dans_zone boolean
)
language plpgsql
stable
as $$
declare
  pos_passager geography;
begin
  pos_passager := st_makepoint(p_passager_lng, p_passager_lat)::geography;
  return query
  with instances as (
    select ti.id as instance_id, t.*
    from trajets t
    join trajets_instances ti on ti.trajet_id = t.id
    where t.actif = true
      and t.culte_id = p_culte_id
      and (t.sens::text = p_sens::text or t.sens = 'aller_retour')
      and ti.date = p_date
      and ti.annule_par_conducteur = false
  ),
  comptees as (
    select
      i.*,
      coalesce(public.instance_places_restantes(i.instance_id), 0) as restantes
    from instances i
  )
  select
    c.id,
    c.instance_id,
    c.conducteur_id,
    p.prenom,
    p.photo_url,
    c.depart_adresse,
    c.heure_depart,
    c.restantes::int,
    c.places_total::int,
    round((st_distance(c.trajet_ligne, pos_passager) / 1000)::numeric, 2),
    round((1.0 / (1.0 + st_distance(c.trajet_ligne, pos_passager) / 1000))::numeric, 3),
    (st_distance(c.trajet_ligne, pos_passager) <= (c.rayon_detour_km * 1000))
  from comptees c
  join profiles p on p.id = c.conducteur_id
  where c.restantes > 0
    and p.suspended = false
  order by dans_zone desc, st_distance(c.trajet_ligne, pos_passager) asc
  limit 20;
end;
$$;
