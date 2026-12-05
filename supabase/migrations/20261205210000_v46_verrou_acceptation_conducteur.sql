-- v46 : l'acceptation conducteur (pending → accepted) est elle aussi
-- sérialisée par instance de trajet (audit P0, B2).
--
-- État après v45 (B1) : check_instance_capacity (BEFORE INSERT) et
-- check_instance_capacity_on_update (BEFORE UPDATE OF statut,
-- trajet_instance_id) prennent un verrou FOR UPDATE sur la ligne
-- trajets_instances avant de compter les places : deux demandes simultanées
-- sur la dernière place sont sérialisées, la seconde lève instance_full.
-- Couverts ainsi : INSERT direct (route /api/reservations), réactivation
-- refused/cancelled → pending/accepted (route /api/reservations, /revert),
-- déplacement d'instance, et la RPC apply_subscription_to_instance (elle
-- passe par un INSERT, donc par le trigger).
--
-- Trou restant : la transition pending → accepted était jugée « neutre » et ne
-- prenait aucun verrou. Si une instance compte plus de résas actives que de
-- places (lignes héritées du bug B1, ou places_total réduit après coup), deux
-- acceptations simultanées ne se voient pas : auto_refuse_when_full (AFTER)
-- compte les acceptées chacune dans sa transaction, aucune ne refuse le reste,
-- et l'on peut finir avec plus d'acceptées que de places.
--
-- Correctif :
--   1. Sur pending/… → accepted, verrou FOR UPDATE sur la ligne de l'instance
--      (même verrou que l'INSERT et la réactivation) : les acceptations d'une
--      même instance sont sérialisées entre elles et avec les nouvelles
--      demandes ; auto_refuse_when_full voit alors l'acceptation précédente.
--   2. Toujours sur → accepted : refus (instance_full) si les places sont déjà
--      toutes acceptées. Hors état anormal (actives > places), cette condition
--      ne peut pas être vraie : comportement inchangé pour un trajet sain.
--   Le reste de la fonction (réactivation, déplacement) est inchangé.
--
-- Ordre des verrous : la ligne reservations (prise par l'UPDATE) puis la ligne
-- trajets_instances. Deux acceptations qui remplissent le trajet en même temps
-- peuvent finir en deadlock détecté (40P01) quand auto_refuse_when_full tente
-- de refuser la résa que l'autre transaction est en train d'accepter : Postgres
-- annule l'une des deux, l'issue reste sûre (jamais plus d'acceptées que de
-- places), le conducteur relance.
--
-- Niveau d'isolement : ces gardes supposent READ COMMITTED (défaut de
-- PostgREST/Supabase) : après l'attente du verrou, le comptage prend un
-- nouvel instantané et voit la transaction concurrente validée.
--
-- Test manuel : supabase/tests/b2_concurrence_derniere_place.sql (base locale).

create or replace function public.check_instance_capacity_on_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_places int;
  v_acceptees int;
begin
  -- Vérifie quand une résa DEVIENT active sur une instance :
  --   - transition refused/cancelled/completed/no_show → pending/accepted ;
  --   - résa active déplacée vers une autre instance (trajet_instance_id).
  if NEW.statut in ('pending', 'accepted')
     and (OLD.statut not in ('pending', 'accepted')
          or NEW.trajet_instance_id is distinct from OLD.trajet_instance_id)
  then
    perform 1 from trajets_instances where id = NEW.trajet_instance_id for update;
    if coalesce(instance_places_restantes(NEW.trajet_instance_id), 0) <= 0 then
      raise exception 'instance_full' using errcode = 'P0001';
    end if;
  end if;

  -- Acceptation (pending → accepted, ou réactivation directe en accepted) :
  -- sérialisée par instance, et jamais au-delà des places en acceptées.
  if NEW.statut = 'accepted' and OLD.statut is distinct from 'accepted' then
    perform 1 from trajets_instances where id = NEW.trajet_instance_id for update;

    select t.places_total into v_places
    from trajets_instances ti
    join trajets t on t.id = ti.trajet_id
    where ti.id = NEW.trajet_instance_id;

    select count(*) into v_acceptees
    from reservations r
    where r.trajet_instance_id = NEW.trajet_instance_id
      and r.statut = 'accepted'
      and r.id <> NEW.id;

    if v_places is null or v_acceptees >= v_places then
      raise exception 'instance_full' using errcode = 'P0001';
    end if;
  end if;

  return NEW;
end;
$$;
