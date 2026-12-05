-- v45 : la garde de capacité compte TOUTES les réservations actives, hors RLS.
--
-- Bug (audit P0, B1) : instance_places_restantes() était SECURITY INVOKER.
-- Appelée depuis les triggers check_instance_capacity / _on_update lors d'une
-- réservation passager, elle comptait sous les droits RLS du passager, qui ne
-- voit que ses propres demandes. Trajet de 2 places, 4 passagers réservant
-- l'un après l'autre → chacun voyait 0 réservation → 4 demandes actives.
--
-- Correctif :
--   1. instance_places_restantes() en SECURITY DEFINER + search_path figé :
--      compte toutes les réservations pending/accepted de l'instance.
--      Sémantique inchangée par ailleurs (même filtre de statuts, même
--      résultat pour l'UI et la route /api/reservations).
--   2. Les deux fonctions de trigger en SECURITY DEFINER + search_path figé,
--      et verrou FOR UPDATE sur la ligne trajets_instances avant le comptage :
--      deux réservations concurrentes sur la même instance sont sérialisées
--      (la seconde attend le commit de la première puis la voit au comptage).
--   3. coalesce(..., 0) : si l'instance est introuvable, on refuse (fail-closed).
--
--   4. La garde UPDATE couvre aussi le déplacement d'une résa active vers une
--      autre instance (trigger étendu à UPDATE OF statut, trajet_instance_id).
--
-- trg_check_instance_capacity (BEFORE INSERT, statut pending/accepted) existe
-- déjà (remote_schema) : inchangé. CREATE OR REPLACE conserve propriétaire et
-- GRANT existants des fonctions.
--
-- Test manuel (base locale) :
--   trajet places_total = 2, 4 passagers distincts insèrent une résa pending
--   sur la même instance → les 2 premières passent, les 3e et 4e lèvent
--   instance_full (P0001). Puis UPDATE d'une résa refused → pending sur
--   l'instance pleine → instance_full.

create or replace function public.instance_places_restantes(p_instance_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    0,
    t.places_total - coalesce((
      select count(*) from reservations r
      where r.trajet_instance_id = p_instance_id
        and r.statut in ('accepted', 'pending')
    ), 0)
  )
  from trajets_instances ti
  join trajets t on t.id = ti.trajet_id
  where ti.id = p_instance_id;
$$;

create or replace function public.check_instance_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Sérialise les réservations d'une même instance (verrou de ligne).
  perform 1 from trajets_instances where id = NEW.trajet_instance_id for update;
  if coalesce(instance_places_restantes(NEW.trajet_instance_id), 0) <= 0 then
    raise exception 'instance_full' using errcode = 'P0001';
  end if;
  return NEW;
end;
$$;

create or replace function public.check_instance_capacity_on_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Vérifie quand une résa DEVIENT active sur une instance :
  --   - transition refused/cancelled/completed/no_show → pending/accepted ;
  --   - résa active déplacée vers une autre instance (trajet_instance_id).
  -- Les transitions pending↔accepted sur la même instance sont neutres.
  if NEW.statut in ('pending', 'accepted')
     and (OLD.statut not in ('pending', 'accepted')
          or NEW.trajet_instance_id is distinct from OLD.trajet_instance_id)
  then
    perform 1 from trajets_instances where id = NEW.trajet_instance_id for update;
    if coalesce(instance_places_restantes(NEW.trajet_instance_id), 0) <= 0 then
      raise exception 'instance_full' using errcode = 'P0001';
    end if;
  end if;
  return NEW;
end;
$$;

-- Le trigger UPDATE ne se déclenchait que sur UPDATE OF statut : l'étendre au
-- changement d'instance pour couvrir le déplacement d'une résa active.
drop trigger if exists trg_check_instance_capacity_update on public.reservations;
create trigger trg_check_instance_capacity_update
  before update of statut, trajet_instance_id on public.reservations
  for each row execute function public.check_instance_capacity_on_update();
