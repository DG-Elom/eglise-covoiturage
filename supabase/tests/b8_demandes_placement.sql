-- ============================================================================
-- Test B8 : placement des demandes passagers par les conducteurs (v55)
-- ============================================================================
--
-- BASE LOCALE UNIQUEMENT (supabase start). Tout se passe dans une transaction
-- annulée à la fin : rien ne reste en base.
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--        -v ON_ERROR_STOP=1 -f supabase/tests/b8_demandes_placement.sql
--
-- auth.uid() est simulé par set_config('request.jwt.claims', …). Chaque bloc
-- « VÉRIF » lève une exception si le résultat est faux et affiche « B8 … OK ».
--
--   1. Une seule demande active par passager + culte + date + sens.
--   2. Refus : anonyme, compte non validé, trajet d'un autre, mauvaise date,
--      mauvais sens, trajet annulé, demande passée, son propre trajet.
--   3. Le conducteur choisit P1 : réservation acceptée, demande matched avec le
--      trajet, message in-app, autre demande en attente libérée.
--   4. La même demande ne se choisit pas deux fois.
--   5. Trajet complet → instance_full, la demande reste active.
--   6. Le conducteur annule la date → la demande de P1 redevient active.
--   7. Le passager annule sa réservation → sa demande est annulée.
--   8. Un admin propose → réservation en attente, demande toujours active ;
--      seconde proposition → deja_propose ; le conducteur accepte → matched.
--   9. Remise en attente par le conducteur → demande active.
--  10. Une réservation refusée peut être reprise par le conducteur.
--  11. anon n'exécute pas la RPC ; un membre ne lit pas demandes_notifications.
-- ============================================================================

begin;

set local session_replication_role = replica;

insert into public.cultes (id, libelle, jour_semaine, heure, actif)
values ('0b800000-0000-0000-0000-0000000000c1', 'Culte test B8', 0, '10:00', true);

insert into public.profiles (id, nom, prenom, telephone, role, charte_acceptee_at, statut_compte, is_admin)
values
  ('0b800000-0000-0000-0000-0000000000d1', 'B8', 'Conducteur D1', '0600000080', 'les_deux', now(), 'valide', false),
  ('0b800000-0000-0000-0000-0000000000d2', 'B8', 'Conducteur D2', '0600000081', 'conducteur', now(), 'valide', false),
  ('0b800000-0000-0000-0000-0000000000d3', 'B8', 'Conducteur non validé', '0600000082', 'conducteur', now(), 'en_attente', false),
  ('0b800000-0000-0000-0000-0000000000a1', 'B8', 'Passager P1', '0600000083', 'passager', now(), 'valide', false),
  ('0b800000-0000-0000-0000-0000000000a2', 'B8', 'Passager P2', '0600000084', 'passager', now(), 'valide', false),
  ('0b800000-0000-0000-0000-0000000000a3', 'B8', 'Passager P3', '0600000085', 'passager', now(), 'valide', false),
  ('0b800000-0000-0000-0000-0000000000ad', 'B8', 'Admin', '0600000086', 'passager', now(), 'valide', true);

-- E1 (D1) : aller, 1 place. E2 (D2) : aller-retour, 3 places. E3 (D3).
insert into public.trajets (id, conducteur_id, culte_id, depart_adresse, depart_position, sens, places_total, heure_depart)
values
  ('0b800000-0000-0000-0000-0000000000e1', '0b800000-0000-0000-0000-0000000000d1', '0b800000-0000-0000-0000-0000000000c1',
   'Départ D1', public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller', 1, '09:15'),
  ('0b800000-0000-0000-0000-0000000000e2', '0b800000-0000-0000-0000-0000000000d2', '0b800000-0000-0000-0000-0000000000c1',
   'Départ D2', public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller_retour', 3, '09:15'),
  ('0b800000-0000-0000-0000-0000000000e3', '0b800000-0000-0000-0000-0000000000d3', '0b800000-0000-0000-0000-0000000000c1',
   'Départ D3', public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller', 3, '09:15');

insert into public.trajets_instances (id, trajet_id, date, annule_par_conducteur)
values
  ('0b800000-0000-0000-0000-0000000000f1', '0b800000-0000-0000-0000-0000000000e1', current_date + 7, false),
  ('0b800000-0000-0000-0000-0000000000f2', '0b800000-0000-0000-0000-0000000000e2', current_date + 7, false),
  ('0b800000-0000-0000-0000-0000000000f3', '0b800000-0000-0000-0000-0000000000e2', current_date + 14, true),
  ('0b800000-0000-0000-0000-0000000000f4', '0b800000-0000-0000-0000-0000000000e2', current_date - 7, false),
  ('0b800000-0000-0000-0000-0000000000f5', '0b800000-0000-0000-0000-0000000000e3', current_date + 7, false);

insert into public.demandes_passager (id, passager_id, culte_id, date, sens, pickup_adresse, pickup_position)
values
  ('0b800000-0000-0000-0000-000000000da1', '0b800000-0000-0000-0000-0000000000a1', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 7, 'aller', 'Pickup P1', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da2', '0b800000-0000-0000-0000-0000000000a2', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 7, 'aller', 'Pickup P2', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da3', '0b800000-0000-0000-0000-0000000000a2', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 7, 'retour', 'Pickup P2', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da4', '0b800000-0000-0000-0000-0000000000a2', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 14, 'aller', 'Pickup P2', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da5', '0b800000-0000-0000-0000-0000000000a2', '0b800000-0000-0000-0000-0000000000c1',
   current_date - 7, 'aller', 'Pickup P2', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da6', '0b800000-0000-0000-0000-0000000000d1', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 7, 'aller', 'Pickup D1', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b800000-0000-0000-0000-000000000da7', '0b800000-0000-0000-0000-0000000000a3', '0b800000-0000-0000-0000-0000000000c1',
   current_date + 7, 'aller', 'Pickup P3', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

-- P1 attend déjà la réponse de D2 pour le même aller.
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b800000-0000-0000-0000-0000000001a1', '0b800000-0000-0000-0000-0000000000a1',
        '0b800000-0000-0000-0000-0000000000f2', 'aller', 'pending', 'Pickup P1',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

set local session_replication_role = origin;

create or replace function pg_temp.agir_en(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

create or replace function pg_temp.attendre_erreur(p_sql text, p_code text, p_etape text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm = p_code or sqlstate = p_code then
      raise notice 'B8 % OK : % levée', p_etape, p_code;
      return;
    end if;
    raise;
  end;
  raise exception 'B8 % KO : % attendue, aucune erreur', p_etape, p_code;
end $$;

create or replace function pg_temp.placer(p_demande text, p_instance text) returns text language sql as $$
  select format('select * from public.placer_passager(%L, %L)',
    '0b800000-0000-0000-0000-000000000' || p_demande, '0b800000-0000-0000-0000-0000000000' || p_instance);
$$;

create or replace function pg_temp.verifier_demande(p_demande text, p_statut text, p_trajet text, p_etape text)
returns void language plpgsql as $$
declare d record;
begin
  select statut, matched_trajet_id into d from public.demandes_passager
  where id = ('0b800000-0000-0000-0000-000000000' || p_demande)::uuid;
  if d.statut <> p_statut
     or d.matched_trajet_id is distinct from ('0b800000-0000-0000-0000-0000000000' || p_trajet)::uuid then
    raise exception 'B8 % KO : demande % = %, attendu % / %', p_etape, p_demande, d, p_statut, p_trajet;
  end if;
  raise notice 'B8 % OK : demande % %', p_etape, p_demande, p_statut;
end $$;


-- ─── VÉRIF 1 : pas de doublon actif ─────────────────────────────────────────
select pg_temp.attendre_erreur(
  $q$insert into public.demandes_passager (passager_id, culte_id, date, sens, pickup_adresse, pickup_position)
     select passager_id, culte_id, date, sens, pickup_adresse, pickup_position
     from public.demandes_passager where id = '0b800000-0000-0000-0000-000000000da1'$q$,
  '23505', 'étape 1');


-- ─── VÉRIF 2 : refus ────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '', true);
select pg_temp.attendre_erreur(pg_temp.placer('da1', 'f1'), 'unauthorized', 'étape 2 anonyme');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d3');
select pg_temp.attendre_erreur(pg_temp.placer('da1', 'f5'), 'forbidden', 'étape 2 compte non validé');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000a1');
select pg_temp.attendre_erreur(pg_temp.placer('da1', 'f1'), 'forbidden', 'étape 2 trajet d''un autre');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d1');
select pg_temp.attendre_erreur(pg_temp.placer('da3', 'f1'), 'trajet_incompatible', 'étape 2 sens');
select pg_temp.attendre_erreur(pg_temp.placer('da4', 'f1'), 'trajet_incompatible', 'étape 2 date');
select pg_temp.attendre_erreur(pg_temp.placer('da6', 'f1'), 'own_trip', 'étape 2 propre trajet');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d2');
select pg_temp.attendre_erreur(pg_temp.placer('da4', 'f3'), 'trajet_annule', 'étape 2 trajet annulé');
select pg_temp.attendre_erreur(pg_temp.placer('da5', 'f4'), 'date_passee', 'étape 2 date passée');


-- ─── VÉRIF 3 : D1 choisit P1 ────────────────────────────────────────────────
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d1');
do $$
declare r record; v record;
begin
  select * into r from public.placer_passager(
    '0b800000-0000-0000-0000-000000000da1', '0b800000-0000-0000-0000-0000000000f1');
  if r.nouveau_statut <> 'accepted'
     or r.conducteurs_liberes <> array['0b800000-0000-0000-0000-0000000000d2']::uuid[] then
    raise exception 'B8 étape 3 KO : %', r;
  end if;
  select statut::text as statut, pickup_adresse, traitee_le into v from public.reservations where id = r.reservation_id;
  if v.statut <> 'accepted' or v.pickup_adresse <> 'Pickup P1' or v.traitee_le is null then
    raise exception 'B8 étape 3 KO : réservation %', v;
  end if;
  select statut::text as statut, motif_refus into v from public.reservations where id = '0b800000-0000-0000-0000-0000000001a1';
  if v.statut <> 'cancelled' or v.motif_refus <> 'accepte_ailleurs' then
    raise exception 'B8 étape 3 KO : autre demande %', v;
  end if;
  if (select count(*) from public.messages where reservation_id = r.reservation_id
        and destinataire_id = '0b800000-0000-0000-0000-0000000000a1') <> 1 then
    raise exception 'B8 étape 3 KO : message in-app';
  end if;
  raise notice 'B8 étape 3 OK : réservation acceptée, autre demande libérée, message déposé';
end $$;
select pg_temp.verifier_demande('da1', 'matched', 'e1', 'étape 3');


-- ─── VÉRIF 4 et 5 : déjà prise, puis trajet complet ─────────────────────────
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d2');
select pg_temp.attendre_erreur(pg_temp.placer('da1', 'f2'), 'demande_indisponible', 'étape 4');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d1');
select pg_temp.attendre_erreur(pg_temp.placer('da2', 'f1'), 'instance_full', 'étape 5');
select pg_temp.verifier_demande('da2', 'active', null, 'étape 5');


-- ─── VÉRIF 6 : D1 annule sa date → P1 cherche de nouveau ────────────────────
do $$
begin
  perform * from public.annuler_dates_conducteur(
    array['0b800000-0000-0000-0000-0000000000f1']::uuid[], 'malade');
end $$;
select pg_temp.verifier_demande('da1', 'active', null, 'étape 6');


-- ─── VÉRIF 7 : D2 prend P1, P1 annule → demande annulée ─────────────────────
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d2');
do $$ begin
  perform * from public.placer_passager(
    '0b800000-0000-0000-0000-000000000da1', '0b800000-0000-0000-0000-0000000000f2');
end $$;
select pg_temp.verifier_demande('da1', 'matched', 'e2', 'étape 7 reprise d''une réservation annulée');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000a1');
do $$ begin
  perform * from public.annuler_reservation_passager('0b800000-0000-0000-0000-0000000001a1');
end $$;
select pg_temp.verifier_demande('da1', 'annulee', 'e2', 'étape 7');


-- ─── VÉRIF 8 : un admin propose P2 à D2, D2 accepte ─────────────────────────
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000ad');
do $$
declare r record;
begin
  select * into r from public.placer_passager(
    '0b800000-0000-0000-0000-000000000da2', '0b800000-0000-0000-0000-0000000000f2');
  if r.nouveau_statut <> 'pending' then
    raise exception 'B8 étape 8 KO : %', r;
  end if;
end $$;
select pg_temp.verifier_demande('da2', 'active', null, 'étape 8 proposition');
select pg_temp.attendre_erreur(pg_temp.placer('da2', 'f2'), 'deja_propose', 'étape 8');
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000d2');
update public.reservations set statut = 'accepted'
where passager_id = '0b800000-0000-0000-0000-0000000000a2' and trajet_instance_id = '0b800000-0000-0000-0000-0000000000f2';
select pg_temp.verifier_demande('da2', 'matched', 'e2', 'étape 8 acceptation');


-- ─── VÉRIF 9 et 10 : remise en attente, refus, puis reprise ─────────────────
update public.reservations set statut = 'pending'
where passager_id = '0b800000-0000-0000-0000-0000000000a2' and trajet_instance_id = '0b800000-0000-0000-0000-0000000000f2';
select pg_temp.verifier_demande('da2', 'active', null, 'étape 9');
update public.reservations set statut = 'refused', motif_refus = 'conducteur_refus'
where passager_id = '0b800000-0000-0000-0000-0000000000a2' and trajet_instance_id = '0b800000-0000-0000-0000-0000000000f2';
do $$
declare r record; v record;
begin
  select * into r from public.placer_passager(
    '0b800000-0000-0000-0000-000000000da2', '0b800000-0000-0000-0000-0000000000f2');
  select statut::text as statut, motif_refus into v from public.reservations where id = r.reservation_id;
  if v.statut <> 'accepted' or v.motif_refus is not null then
    raise exception 'B8 étape 10 KO : %', v;
  end if;
end $$;
select pg_temp.verifier_demande('da2', 'matched', 'e2', 'étape 10');


-- ─── VÉRIF 11 : droits ──────────────────────────────────────────────────────
insert into public.demandes_notifications (demande_id, conducteur_id, place_libre)
values ('0b800000-0000-0000-0000-000000000da7', '0b800000-0000-0000-0000-0000000000d2', true);
do $$
begin
  if has_function_privilege('anon', 'public.placer_passager(uuid, uuid)', 'execute') then
    raise exception 'B8 étape 11 KO : anon peut exécuter placer_passager';
  end if;
  if has_table_privilege('anon', 'public.demandes_notifications', 'select')
     or has_table_privilege('authenticated', 'public.demandes_notifications', 'insert') then
    raise exception 'B8 étape 11 KO : droits sur demandes_notifications';
  end if;
end $$;
set local role authenticated;
do $$ begin
  if (select count(*) from public.demandes_notifications) <> 0 then
    raise exception 'B8 étape 11 KO : un conducteur lit le journal des alertes';
  end if;
end $$;
select pg_temp.agir_en('0b800000-0000-0000-0000-0000000000ad');
do $$ begin
  if (select count(*) from public.demandes_notifications
      where demande_id = '0b800000-0000-0000-0000-000000000da7') <> 1 then
    raise exception 'B8 étape 11 KO : l''admin ne lit pas le journal';
  end if;
  raise notice 'B8 étape 11 OK : droits';
end $$;
reset role;

rollback;
