-- ============================================================================
-- Test B9 : pas de réservation acceptée sans l'accord du conducteur (v57)
-- ============================================================================
--
-- BASE LOCALE UNIQUEMENT (supabase start). Tout se passe dans une transaction
-- annulée à la fin : rien ne reste en base.
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--        -v ON_ERROR_STOP=1 -f supabase/tests/b9_reservation_accord_conducteur.sql
--
-- Les requêtes passent par le rôle authenticated : la RLS s'applique comme
-- pour l'API. Chaque étape lève « B9 … KO » si le résultat est faux.
--
--   1. Un passager crée une réservation en attente → passe, avec ou sans
--      statut explicite.
--   2. Il la crée dans tout autre statut → refusé par la RLS.
--   3. Il accepte lui-même sa réservation en attente → refusé par la RLS.
--   4. Il change le passager, le trajet ou le sens → reservation_figee ;
--      le conducteur non plus.
--   5. Les parcours normaux passent : acceptation et refus par le conducteur,
--      nouvelle demande après refus, placer_passager, annulation.
--   6. Un admin peut toujours créer une réservation acceptée et la déplacer.
--
-- Preuve discriminante : sans v57, les étapes 2 et 4 lèvent « … KO ».
-- ============================================================================

begin;

set local session_replication_role = replica;

insert into public.cultes (id, libelle, jour_semaine, heure, actif)
values ('0b900000-0000-0000-0000-0000000000c1', 'Culte test B9', 0, '10:00', true);

insert into public.profiles (id, nom, prenom, telephone, role, charte_acceptee_at, statut_compte, is_admin)
values
  ('0b900000-0000-0000-0000-0000000000d1', 'B9', 'Conducteur D1', '0600000090', 'conducteur', now(), 'valide', false),
  ('0b900000-0000-0000-0000-0000000000a1', 'B9', 'Passager P1', '0600000091', 'les_deux', now(), 'valide', false),
  ('0b900000-0000-0000-0000-0000000000a2', 'B9', 'Passager P2', '0600000092', 'passager', now(), 'valide', false),
  ('0b900000-0000-0000-0000-0000000000ad', 'B9', 'Admin', '0600000093', 'passager', now(), 'valide', true);

-- E1 est conduit par D1, E2 par P1 (qui est aussi passager chez D1).
insert into public.trajets (id, conducteur_id, culte_id, depart_adresse, depart_position, sens, places_total, heure_depart)
values
  ('0b900000-0000-0000-0000-0000000000e1', '0b900000-0000-0000-0000-0000000000d1', '0b900000-0000-0000-0000-0000000000c1',
   'Départ D1', public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller_retour', 4, '09:15'),
  ('0b900000-0000-0000-0000-0000000000e2', '0b900000-0000-0000-0000-0000000000a1', '0b900000-0000-0000-0000-0000000000c1',
   'Départ P1', public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller_retour', 4, '09:15');

insert into public.trajets_instances (id, trajet_id, date)
values
  ('0b900000-0000-0000-0000-0000000000f1', '0b900000-0000-0000-0000-0000000000e1', current_date + 7),
  ('0b900000-0000-0000-0000-0000000000f2', '0b900000-0000-0000-0000-0000000000e2', current_date + 7),
  ('0b900000-0000-0000-0000-0000000000f3', '0b900000-0000-0000-0000-0000000000e1', current_date + 14);

insert into public.demandes_passager (id, passager_id, culte_id, date, sens, pickup_adresse, pickup_position)
values ('0b900000-0000-0000-0000-000000000da2', '0b900000-0000-0000-0000-0000000000a2', '0b900000-0000-0000-0000-0000000000c1',
        current_date + 7, 'retour', 'Pickup P2', public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

set local session_replication_role = origin;

create or replace function pg_temp.agir_en(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', '0b900000-0000-0000-0000-0000000000' || p_uid, 'role', 'authenticated')::text, true);
$$;

-- p_erreur null : la requête doit toucher une ligne. Sinon : message ou code attendu.
create or replace function pg_temp.verifier(p_sql text, p_erreur text, p_etape text)
returns void language plpgsql as $$
declare n int;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
  exception when others then
    if p_erreur is not null and (sqlerrm = p_erreur or sqlstate = p_erreur) then
      raise notice 'B9 % OK : % levée', p_etape, p_erreur;
      return;
    end if;
    raise exception 'B9 % KO : erreur inattendue % %', p_etape, sqlstate, sqlerrm;
  end;
  if p_erreur is not null then
    raise exception 'B9 % KO : % attendue, % ligne(s) écrite(s)', p_etape, p_erreur, n;
  end if;
  if n <> 1 then
    raise exception 'B9 % KO : % ligne(s) au lieu d''une', p_etape, n;
  end if;
  raise notice 'B9 % OK', p_etape;
end $$;

create or replace function pg_temp.creer(p_id text, p_passager text, p_instance text, p_sens text, p_statut text)
returns text language sql as $$
  select format(
    'insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
     values (%L, %L, %L, %L, %L, ''Pickup'', ''SRID=4326;POINT(6.17 49.11)'')',
    '0b900000-0000-0000-0000-0000000001' || p_id, '0b900000-0000-0000-0000-0000000000' || p_passager,
    '0b900000-0000-0000-0000-0000000000' || p_instance, p_sens, p_statut);
$$;

create or replace function pg_temp.modifier(p_id text, p_set text) returns text language sql as $$
  select format('update public.reservations set %s where id = %L', p_set,
    '0b900000-0000-0000-0000-0000000001' || p_id);
$$;

set local role authenticated;


-- ─── VÉRIF 1 : création en attente ──────────────────────────────────────────
select pg_temp.agir_en('a1');
select pg_temp.verifier(pg_temp.creer('01', 'a1', 'f1', 'aller', 'pending'), null, 'étape 1 pending');
select pg_temp.verifier(
  $q$insert into public.reservations (id, passager_id, trajet_instance_id, sens, pickup_adresse, pickup_position)
     values ('0b900000-0000-0000-0000-000000000102', '0b900000-0000-0000-0000-0000000000a1',
             '0b900000-0000-0000-0000-0000000000f1', 'retour', 'Pickup', 'SRID=4326;POINT(6.17 49.11)')$q$,
  null, 'étape 1 statut par défaut');


-- ─── VÉRIF 2 : tout autre statut est refusé à la création ───────────────────
select pg_temp.verifier(pg_temp.creer('03', 'a1', 'f3', 'aller', s), '42501', 'étape 2 ' || s)
from unnest(array['accepted', 'refused', 'cancelled', 'completed', 'no_show']) s;


-- ─── VÉRIF 3 : le passager ne s'accepte pas lui-même ────────────────────────
select pg_temp.verifier(pg_temp.modifier('01', $q$statut = 'accepted'$q$), '42501', 'étape 3');


-- ─── VÉRIF 4 : passager, trajet et sens sont figés ──────────────────────────
select pg_temp.verifier(
  pg_temp.modifier('01', $q$passager_id = '0b900000-0000-0000-0000-0000000000a2',
    trajet_instance_id = '0b900000-0000-0000-0000-0000000000f2', statut = 'accepted'$q$),
  'reservation_figee', 'étape 4 autre passager sur son propre trajet');
select pg_temp.verifier(
  pg_temp.modifier('01', $q$trajet_instance_id = '0b900000-0000-0000-0000-0000000000f3'$q$),
  'reservation_figee', 'étape 4 autre date');
select pg_temp.agir_en('d1');
select pg_temp.verifier(
  pg_temp.modifier('01', $q$passager_id = '0b900000-0000-0000-0000-0000000000a2', statut = 'accepted'$q$),
  'reservation_figee', 'étape 4 conducteur change le passager');
select pg_temp.verifier(
  pg_temp.modifier('02', $q$sens = 'aller'$q$),
  'reservation_figee', 'étape 4 conducteur change le sens');


-- ─── VÉRIF 5 : parcours normaux ─────────────────────────────────────────────
select pg_temp.verifier(pg_temp.modifier('01', $q$statut = 'accepted', traitee_le = now()$q$), null, 'étape 5 acceptation');
select pg_temp.verifier(pg_temp.modifier('02', $q$statut = 'refused', traitee_le = now()$q$), null, 'étape 5 refus');
select pg_temp.agir_en('a1');
select pg_temp.verifier(
  pg_temp.modifier('02', $q$statut = 'pending', motif_refus = null, traitee_le = null, demande_le = now()$q$),
  null, 'étape 5 nouvelle demande après refus');
select pg_temp.verifier(pg_temp.modifier('02', $q$statut = 'cancelled', cancelled_le = now()$q$), null, 'étape 5 annulation');
select pg_temp.agir_en('d1');
select pg_temp.verifier(
  $q$select * from public.placer_passager('0b900000-0000-0000-0000-000000000da2', '0b900000-0000-0000-0000-0000000000f1')
     where nouveau_statut = 'accepted'$q$, null, 'étape 5 placer_passager');


-- ─── VÉRIF 6 : l'admin garde la main ────────────────────────────────────────
select pg_temp.agir_en('ad');
select pg_temp.verifier(pg_temp.creer('06', 'a2', 'f3', 'aller', 'accepted'), null, 'étape 6 création acceptée');
select pg_temp.verifier(
  pg_temp.modifier('06', $q$trajet_instance_id = '0b900000-0000-0000-0000-0000000000f1'$q$), null, 'étape 6 déplacement');

reset role;
rollback;
