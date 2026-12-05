-- v50 : un conducteur ne peut pas réserver sur son propre trajet.
--
-- Bug (audit P0, constaté en production) : rien n'empêchait un conducteur de
-- créer une réservation sur une instance de son propre trajet. La politique
-- « passager crée résa » vérifie seulement passager_id = auth.uid().
--
-- Correctif :
--   1. Trigger BEFORE INSERT / UPDATE sur reservations qui lève l'exception
--      « own_trip » (P0001) quand le passager est le conducteur du trajet de
--      l'instance. SECURITY DEFINER + search_path figé : la lecture de
--      trajets / trajets_instances ne dépend pas de la RLS de l'appelant
--      (sinon la garde pourrait passer à côté = fail-open).
--      Déclenché :
--        - à tout INSERT ;
--        - à l'UPDATE si passager_id ou trajet_instance_id change ;
--        - à l'UPDATE si la résa redevient active (→ pending/accepted).
--      PAS déclenché sur les autres UPDATE : les résas « propre trajet » déjà
--      présentes en prod doivent rester annulables / refusables.
--      Nom en « trg_a_… » : les triggers BEFORE d'une même table s'exécutent
--      par ordre alphabétique ; celui-ci passe avant trg_check_instance_capacity
--      pour que l'erreur soit own_trip et non instance_full sur un trajet plein.
--   2. apply_subscription_to_instance (abonnements, appelée par le trigger de
--      création d'instance) ignore un abonnement du conducteur à son propre
--      trajet (return null). Sans ça, l'exception own_trip ferait échouer la
--      création de l'instance pour tout le monde. Corps identique à
--      remote_schema sinon ; CREATE OR REPLACE conserve propriétaire et GRANT.
--
-- Données existantes : AUCUNE modification ici (une annulation déclencherait
-- trg_empty_seat_alert et des notifications). Pour lister les résas
-- concernées, voir supabase/tests/b6_reservation_propre_trajet.sql (§ 0).
--
-- Test manuel (base locale) : supabase/tests/b6_reservation_propre_trajet.sql.

create or replace function public.refuse_reservation_propre_trajet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'UPDATE'
     and NEW.passager_id is not distinct from OLD.passager_id
     and NEW.trajet_instance_id is not distinct from OLD.trajet_instance_id
     and not (NEW.statut in ('pending', 'accepted')
              and OLD.statut not in ('pending', 'accepted'))
  then
    return NEW;
  end if;

  if exists (
    select 1
    from trajets_instances ti
    join trajets t on t.id = ti.trajet_id
    where ti.id = NEW.trajet_instance_id
      and t.conducteur_id = NEW.passager_id
  ) then
    raise exception 'own_trip'
      using errcode = 'P0001',
            hint = 'Un conducteur ne peut pas réserver sur son propre trajet.';
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_a_refuse_reservation_propre_trajet on public.reservations;
create trigger trg_a_refuse_reservation_propre_trajet
  before insert or update of passager_id, trajet_instance_id, statut
  on public.reservations
  for each row execute function public.refuse_reservation_propre_trajet();

create or replace function public.apply_subscription_to_instance(
  p_subscription_id uuid,
  p_instance_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub         subscriptions%rowtype;
  v_instance    trajets_instances%rowtype;
  v_resa_id     uuid;
begin
  -- Récupère l'abonnement
  select * into v_sub
  from subscriptions
  where id = p_subscription_id;

  if not found then
    return null;
  end if;

  -- Ne traite que les abonnements actifs
  if not v_sub.actif then
    return null;
  end if;

  -- Récupère l'instance pour vérifier qu'elle correspond bien au trajet
  select * into v_instance
  from trajets_instances
  where id = p_instance_id
    and trajet_id = v_sub.trajet_id;

  if not found then
    return null;
  end if;

  -- Instance annulée par conducteur → pas de résa auto
  if v_instance.annule_par_conducteur then
    return null;
  end if;

  -- v50 : abonnement du conducteur à son propre trajet → pas de résa auto
  -- (le trigger own_trip la refuserait et ferait échouer l'appelant).
  if exists (
    select 1 from trajets t
    where t.id = v_sub.trajet_id
      and t.conducteur_id = v_sub.passager_id
  ) then
    return null;
  end if;

  -- Insert avec gestion du conflit (passager_id, trajet_instance_id, sens)
  -- Si la résa existe déjà (peu importe son statut), on ne recrée pas.
  insert into reservations (
    passager_id,
    trajet_instance_id,
    sens,
    statut,
    pickup_adresse,
    pickup_position
  )
  values (
    v_sub.passager_id,
    p_instance_id,
    v_sub.sens,
    'pending',
    v_sub.pickup_adresse,
    v_sub.pickup_position
  )
  on conflict (passager_id, trajet_instance_id, sens) do nothing
  returning id into v_resa_id;

  return v_resa_id;
end;
$$;
