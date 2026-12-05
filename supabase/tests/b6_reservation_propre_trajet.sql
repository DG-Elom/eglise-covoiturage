-- ============================================================================
-- Test B6 : un conducteur ne peut pas réserver sur son propre trajet (v50)
-- ============================================================================
--
-- BASE LOCALE UNIQUEMENT (supabase start). Ne jamais lancer sur la prod :
-- le script crée puis supprime des profils, des trajets et des réservations.
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--        -v ON_ERROR_STOP=1 -f supabase/tests/b6_reservation_propre_trajet.sql
--
-- Une seule session suffit. Chaque bloc « VÉRIF » lève une exception si le
-- résultat est faux (ON_ERROR_STOP arrête alors le script) et affiche
-- « B6 … OK » sinon. Le nettoyage final passe aussi en cas de succès.
--
-- Ce qui est vérifié (migration v50) :
--   1. Le conducteur D insère une résa sur son trajet → own_trip.
--   2. Un autre passager P insère une résa sur ce trajet → passe.
--   3. UPDATE passager_id d'une résa vers D → own_trip.
--   4. UPDATE trajet_instance_id d'une résa de D (sur le trajet d'un autre
--      conducteur) vers son propre trajet → own_trip.
--   5. Résa « propre trajet » héritée (créée avant v50) : annulable, mais sa
--      réactivation cancelled → pending lève own_trip.
--   6. D abonné à son propre trajet : la création d'une nouvelle instance
--      réussit et ne crée aucune résa pour D (apply_subscription_to_instance).
--
-- Preuve discriminante : sans v50, les étapes 1, 3, 4 et 5 passent sans
-- erreur et les VÉRIF correspondantes lèvent « … KO ».
-- ============================================================================


-- ─── 0. Recensement des résas « propre trajet » existantes (lecture seule) ──
-- Requête à lancer aussi sur la prod, en lecture, pour savoir s'il faut un
-- nettoyage manuel (non fait par v50).
select r.id, r.statut, r.trajet_instance_id, r.passager_id, ti.date
from public.reservations r
join public.trajets_instances ti on ti.id = r.trajet_instance_id
join public.trajets t on t.id = ti.trajet_id
where t.conducteur_id = r.passager_id
order by ti.date desc;


-- ─── 1. Fixtures ────────────────────────────────────────────────────────────
-- session_replication_role = replica : seulement pour les fixtures (évite la
-- FK profiles → auth.users et les triggers). Remis à DEFAULT avant les tests.

set session_replication_role = replica;

insert into public.cultes (id, libelle, jour_semaine, heure, actif)
values ('0b600000-0000-0000-0000-0000000000c1', 'Culte test B6', 0, '10:00', true);

insert into public.profiles (id, nom, prenom, telephone, role, charte_acceptee_at)
values
  ('0b600000-0000-0000-0000-0000000000d1', 'B6', 'Conducteur D', '0600000060', 'conducteur', now()),
  ('0b600000-0000-0000-0000-0000000000d2', 'B6', 'Conducteur D2', '0600000062', 'conducteur', now()),
  ('0b600000-0000-0000-0000-0000000000a1', 'B6', 'Passager P', '0600000061', 'passager', now());

insert into public.trajets (id, conducteur_id, culte_id, depart_adresse, depart_position, sens, places_total)
values
  ('0b600000-0000-0000-0000-0000000000e1', '0b600000-0000-0000-0000-0000000000d1',
   '0b600000-0000-0000-0000-0000000000c1', 'Départ D',
   public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller', 3),
  ('0b600000-0000-0000-0000-0000000000e2', '0b600000-0000-0000-0000-0000000000d2',
   '0b600000-0000-0000-0000-0000000000c1', 'Départ D2',
   public.st_geogfromtext('SRID=4326;POINT(6.1800 49.1200)'), 'aller', 3);

insert into public.trajets_instances (id, trajet_id, date)
values
  ('0b600000-0000-0000-0000-0000000000f1', '0b600000-0000-0000-0000-0000000000e1', current_date + 7),
  ('0b600000-0000-0000-0000-0000000000f2', '0b600000-0000-0000-0000-0000000000e2', current_date + 7);

-- Résa héritée de D sur son propre trajet (état antérieur à v50).
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b600000-0000-0000-0000-0000000001b0', '0b600000-0000-0000-0000-0000000000d1',
        '0b600000-0000-0000-0000-0000000000f1', 'retour', 'pending', 'Pickup héritée',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

-- Abonnement de D à son propre trajet (pour l'étape 6).
insert into public.subscriptions (id, passager_id, trajet_id, sens, pickup_adresse, pickup_position, actif)
values ('0b600000-0000-0000-0000-0000000005b1', '0b600000-0000-0000-0000-0000000000d1',
        '0b600000-0000-0000-0000-0000000000e1', 'aller', 'Pickup abo',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'), true);

set session_replication_role = default;


-- ─── VÉRIF 1 : D ne peut pas réserver sur son trajet ────────────────────────
do $$
begin
  begin
    insert into public.reservations (passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
    values ('0b600000-0000-0000-0000-0000000000d1', '0b600000-0000-0000-0000-0000000000f1',
            'aller', 'pending', 'Pickup D', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
  exception when others then
    if sqlerrm = 'own_trip' then
      raise notice 'B6 étape 1 OK : own_trip levée';
      return;
    end if;
    raise;
  end;
  raise exception 'B6 étape 1 KO : le conducteur a pu réserver sur son trajet';
end $$;


-- ─── VÉRIF 2 : un autre passager réserve normalement ────────────────────────
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b600000-0000-0000-0000-0000000001a1', '0b600000-0000-0000-0000-0000000000a1',
        '0b600000-0000-0000-0000-0000000000f1', 'aller', 'pending', 'Pickup P',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
do $$ begin raise notice 'B6 étape 2 OK : réservation d''un autre passager acceptée'; end $$;


-- ─── VÉRIF 3 : réattribuer une résa au conducteur → own_trip ────────────────
do $$
begin
  begin
    update public.reservations
    set passager_id = '0b600000-0000-0000-0000-0000000000d1'
    where id = '0b600000-0000-0000-0000-0000000001a1';
  exception when others then
    if sqlerrm = 'own_trip' then
      raise notice 'B6 étape 3 OK : own_trip levée';
      return;
    end if;
    raise;
  end;
  raise exception 'B6 étape 3 KO : résa réattribuée au conducteur de son trajet';
end $$;


-- ─── VÉRIF 4 : déplacer une résa de D vers son propre trajet → own_trip ─────
-- D réserve d'abord légitimement chez D2 (D est passager ailleurs : permis).
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b600000-0000-0000-0000-0000000001d2', '0b600000-0000-0000-0000-0000000000d1',
        '0b600000-0000-0000-0000-0000000000f2', 'aller', 'pending', 'Pickup D chez D2',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
do $$
begin
  begin
    update public.reservations
    set trajet_instance_id = '0b600000-0000-0000-0000-0000000000f1'
    where id = '0b600000-0000-0000-0000-0000000001d2';
  exception when others then
    if sqlerrm = 'own_trip' then
      raise notice 'B6 étape 4 OK : own_trip levée';
      return;
    end if;
    raise;
  end;
  raise exception 'B6 étape 4 KO : résa déplacée sur le trajet de son conducteur';
end $$;


-- ─── VÉRIF 5 : résa héritée annulable, réactivation refusée ─────────────────
update public.reservations
set statut = 'cancelled', cancelled_le = now()
where id = '0b600000-0000-0000-0000-0000000001b0';
do $$
declare s text;
begin
  select statut::text into s from public.reservations
  where id = '0b600000-0000-0000-0000-0000000001b0';
  if s <> 'cancelled' then
    raise exception 'B6 étape 5a KO : résa héritée non annulée (statut %)', s;
  end if;
  raise notice 'B6 étape 5a OK : résa héritée annulée';
end $$;

do $$
begin
  begin
    update public.reservations
    set statut = 'pending', cancelled_le = null
    where id = '0b600000-0000-0000-0000-0000000001b0';
  exception when others then
    if sqlerrm = 'own_trip' then
      raise notice 'B6 étape 5b OK : réactivation refusée (own_trip)';
      return;
    end if;
    raise;
  end;
  raise exception 'B6 étape 5b KO : résa « propre trajet » réactivée';
end $$;


-- ─── VÉRIF 6 : abonnement à son propre trajet ignoré à la création d'instance
-- L'INSERT déclenche trg_subscription_autores → apply_subscription_to_instance.
insert into public.trajets_instances (id, trajet_id, date)
values ('0b600000-0000-0000-0000-0000000000f3', '0b600000-0000-0000-0000-0000000000e1', current_date + 14);
do $$
declare n int;
begin
  select count(*) into n from public.reservations
  where trajet_instance_id = '0b600000-0000-0000-0000-0000000000f3';
  if n <> 0 then
    raise exception 'B6 étape 6 KO : % résa(s) auto créée(s) pour le conducteur', n;
  end if;
  raise notice 'B6 étape 6 OK : instance créée, aucune résa auto pour le conducteur';
end $$;


-- ─── Nettoyage (DELETE, pas d'annulation : évite les notifications) ─────────
delete from public.reservations where id::text like '0b600000-0000-0000-0000-%';
delete from public.subscriptions where id = '0b600000-0000-0000-0000-0000000005b1';
delete from public.trajets_instances where trajet_id::text like '0b600000-0000-0000-0000-0000000000e%';
delete from public.trajets where id::text like '0b600000-0000-0000-0000-0000000000e%';
delete from public.profiles where id::text like '0b600000-0000-0000-0000-0000000000%';
delete from public.cultes where id = '0b600000-0000-0000-0000-0000000000c1';
