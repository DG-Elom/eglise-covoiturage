-- v57 : une réservation naît en attente et ne change ni de passager, ni de
-- trajet, ni de sens.
--
-- Bug : la politique « passager crée résa » vérifiait seulement
-- passager_id = auth.uid(). L'appli laisse le statut à sa valeur par défaut
-- (pending), mais rien en base n'imposait cette valeur : l'accord du
-- conducteur reposait sur le client. De même, « conducteur traite résa » n'a
-- pas de WITH CHECK et aucune politique UPDATE ne protégeait les colonnes qui
-- disent qui voyage et avec qui.
--
-- Correctif :
--   1. « passager crée résa » exige statut = 'pending'. Les chemins qui créent
--      une réservation déjà acceptée passent par placer_passager (SECURITY
--      DEFINER) ou par « admin gère réservations » : inchangés.
--   2. Trigger BEFORE UPDATE OF passager_id, trajet_instance_id, sens : toute
--      modification lève « reservation_figee » (P0001), sauf service_role et
--      admin (mêmes exemptions que guard_reservation_statut_transition).
--      Aucun code de l'appli ne modifie ces colonnes.
--      Nom en « trg_b_… » : passe après trg_a_refuse_reservation_propre_trajet,
--      dont l'erreur own_trip reste prioritaire.
--
-- Données existantes : AUCUNE modification. Rejouable.
--
-- Test manuel (base locale) : supabase/tests/b9_reservation_accord_conducteur.sql.

alter policy "passager crée résa" on public.reservations
  with check (passager_id = auth.uid() and statut = 'pending'::statut_reservation);

create or replace function public.fige_identite_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if NEW.passager_id is not distinct from OLD.passager_id
     and NEW.trajet_instance_id is not distinct from OLD.trajet_instance_id
     and NEW.sens is not distinct from OLD.sens
  then
    return NEW;
  end if;

  if auth.role() = 'service_role' or coalesce(is_admin(), false) then
    return NEW;
  end if;

  raise exception 'reservation_figee'
    using errcode = 'P0001',
          hint = 'Le passager, le trajet et le sens d''une réservation ne changent pas : en créer une autre.';
end;
$$;

revoke all on function public.fige_identite_reservation() from public, anon, authenticated;

drop trigger if exists trg_b_fige_identite_reservation on public.reservations;
create trigger trg_b_fige_identite_reservation
  before update of passager_id, trajet_instance_id, sens
  on public.reservations
  for each row execute function public.fige_identite_reservation();
