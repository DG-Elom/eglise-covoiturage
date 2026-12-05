-- ============================================================================
-- Test B7 : annulations avec motif et changement d'horaire (v51)
-- ============================================================================
--
-- BASE LOCALE UNIQUEMENT (supabase start). Ne jamais lancer sur la prod :
-- le script crée puis supprime des profils, des trajets et des réservations.
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
--        -v ON_ERROR_STOP=1 -f supabase/tests/b7_annulations_motifs.sql
--
-- auth.uid() est simulé par set_config('request.jwt.claims', …). Chaque bloc
-- « VÉRIF » lève une exception si le résultat est faux et affiche « B7 … OK ».
--
-- Ce qui est vérifié :
--   1. Un tiers ne peut pas annuler la résa d'un passager (not_found).
--   2. Le passager annule avec motif : 1 ligne rendue (destinataire = conducteur),
--      statut cancelled, annulee_par = passager, motif enregistré, message in-app.
--   3. Seconde annulation : 0 ligne (idempotent, pas de double notification).
--   4. Motif réservé au conducteur refusé côté passager (motif_invalide) ;
--      résa d'une date passée non annulable (date_passee).
--   5. Conducteur sans motif → motif_invalide ; tiers → forbidden ;
--      date passée → date_passee.
--   6. Changement d'heure : passagers actifs des dates futures rendus avec
--      l'ancienne heure + message ; même heure → 0 ligne.
--   7. Annulation d'une date : seules les résas actives rendues, instance
--      marquée annulée avec motif.
--   8. Annulation du trajet : dates futures annulées, trajet inactif.
--   9. anon n'a pas EXECUTE sur les RPC.
-- ============================================================================

set session_replication_role = replica;

insert into public.cultes (id, libelle, jour_semaine, heure, actif)
values ('0b700000-0000-0000-0000-0000000000c1', 'Culte test B7', 0, '10:00', true);

insert into public.profiles (id, nom, prenom, telephone, role, charte_acceptee_at)
values
  ('0b700000-0000-0000-0000-0000000000d1', 'B7', 'Conducteur D', '0600000070', 'conducteur', now()),
  ('0b700000-0000-0000-0000-0000000000a1', 'B7', 'Passager P1', '0600000071', 'passager', now()),
  ('0b700000-0000-0000-0000-0000000000a2', 'B7', 'Passager P2', '0600000072', 'passager', now()),
  ('0b700000-0000-0000-0000-0000000000b1', 'B7', 'Tiers X', '0600000073', 'passager', now());

insert into public.trajets (id, conducteur_id, culte_id, depart_adresse, depart_position, sens, places_total, heure_depart)
values ('0b700000-0000-0000-0000-0000000000e1', '0b700000-0000-0000-0000-0000000000d1',
        '0b700000-0000-0000-0000-0000000000c1', 'Départ D',
        public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'), 'aller', 3, '09:15');

insert into public.trajets_instances (id, trajet_id, date)
values
  ('0b700000-0000-0000-0000-0000000000f0', '0b700000-0000-0000-0000-0000000000e1', current_date - 7),
  ('0b700000-0000-0000-0000-0000000000f1', '0b700000-0000-0000-0000-0000000000e1', current_date + 7),
  ('0b700000-0000-0000-0000-0000000000f2', '0b700000-0000-0000-0000-0000000000e1', current_date + 14);

insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values
  ('0b700000-0000-0000-0000-0000000001a1', '0b700000-0000-0000-0000-0000000000a1',
   '0b700000-0000-0000-0000-0000000000f1', 'aller', 'accepted', 'Pickup P1',
   public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b700000-0000-0000-0000-0000000001a2', '0b700000-0000-0000-0000-0000000000a2',
   '0b700000-0000-0000-0000-0000000000f1', 'aller', 'pending', 'Pickup P2',
   public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)')),
  ('0b700000-0000-0000-0000-0000000001a3', '0b700000-0000-0000-0000-0000000000a1',
   '0b700000-0000-0000-0000-0000000000f2', 'aller', 'pending', 'Pickup P1 bis',
   public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

set session_replication_role = default;

create or replace function pg_temp.agir_en(p_uid text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, false);
$$;

create or replace function pg_temp.attendre_erreur(p_sql text, p_code text, p_etape text)
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm = p_code then
      raise notice 'B7 % OK : % levée', p_etape, p_code;
      return;
    end if;
    raise;
  end;
  raise exception 'B7 % KO : % attendue, aucune erreur', p_etape, p_code;
end $$;


-- ─── VÉRIF 1 : un tiers ne peut pas annuler la résa de P1 ───────────────────
select pg_temp.agir_en('0b700000-0000-0000-0000-0000000000b1');
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_reservation_passager('0b700000-0000-0000-0000-0000000001a1', 'malade')$q$,
  'not_found', 'étape 1');


-- ─── VÉRIF 2 et 3 : P1 annule avec motif, puis rejoue ───────────────────────
select pg_temp.agir_en('0b700000-0000-0000-0000-0000000000a1');
do $$
declare n int; d uuid; r record; m int;
begin
  select count(*), max(destinataire_id::text)::uuid into n, d
  from public.annuler_reservation_passager('0b700000-0000-0000-0000-0000000001a1', 'malade', ' fièvre ');
  if n <> 1 or d <> '0b700000-0000-0000-0000-0000000000d1' then
    raise exception 'B7 étape 2 KO : % ligne(s), destinataire %', n, d;
  end if;
  select statut::text as statut, annulee_par, motif_annulation, motif_annulation_detail into r
  from public.reservations where id = '0b700000-0000-0000-0000-0000000001a1';
  if r.statut <> 'cancelled' or r.annulee_par <> 'passager' or r.motif_annulation <> 'malade'
     or r.motif_annulation_detail <> 'fièvre' then
    raise exception 'B7 étape 2 KO : %', r;
  end if;
  select count(*) into m from public.messages
  where reservation_id = '0b700000-0000-0000-0000-0000000001a1'
    and destinataire_id = '0b700000-0000-0000-0000-0000000000d1'
    and contenu like '%Motif : Malade.%';
  if m <> 1 then
    raise exception 'B7 étape 2 KO : % message(s) in-app au conducteur', m;
  end if;
  raise notice 'B7 étape 2 OK : annulation passager + motif + message';

  select count(*) into n
  from public.annuler_reservation_passager('0b700000-0000-0000-0000-0000000001a1', 'malade');
  if n <> 0 then
    raise exception 'B7 étape 3 KO : seconde annulation rend % ligne(s)', n;
  end if;
  raise notice 'B7 étape 3 OK : idempotent';
end $$;


-- ─── VÉRIF 4b : pas d'annulation rétroactive d'une date passée ──────────────
set session_replication_role = replica;
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b700000-0000-0000-0000-0000000001a0', '0b700000-0000-0000-0000-0000000000a1',
        '0b700000-0000-0000-0000-0000000000f0', 'aller', 'accepted', 'Pickup passé',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
set session_replication_role = default;
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_reservation_passager('0b700000-0000-0000-0000-0000000001a0')$q$,
  'date_passee', 'étape 4b');


-- ─── VÉRIF 4 : motif conducteur refusé côté passager ────────────────────────
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_reservation_passager('0b700000-0000-0000-0000-0000000001a3', 'vehicule_indisponible')$q$,
  'motif_invalide', 'étape 4');


-- ─── VÉRIF 5 : gardes conducteur ────────────────────────────────────────────
select pg_temp.agir_en('0b700000-0000-0000-0000-0000000000d1');
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_dates_conducteur(array['0b700000-0000-0000-0000-0000000000f1']::uuid[], null)$q$,
  'motif_invalide', 'étape 5a');
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_dates_conducteur(array['0b700000-0000-0000-0000-0000000000f0']::uuid[], 'malade')$q$,
  'date_passee', 'étape 5c');
select pg_temp.agir_en('0b700000-0000-0000-0000-0000000000b1');
select pg_temp.attendre_erreur(
  $q$select * from public.annuler_dates_conducteur(array['0b700000-0000-0000-0000-0000000000f1']::uuid[], 'malade')$q$,
  'forbidden', 'étape 5b');
select pg_temp.attendre_erreur(
  $q$select * from public.modifier_horaire_trajet('0b700000-0000-0000-0000-0000000000e1', '08:00')$q$,
  'forbidden', 'étape 5d');


-- ─── VÉRIF 6 : changement d'heure ───────────────────────────────────────────
select pg_temp.agir_en('0b700000-0000-0000-0000-0000000000d1');
do $$
declare n int; old time; h time;
begin
  -- Actives sur dates futures : R2 (P2, f1) et R3 (P1, f2). R1 est annulée.
  select count(*), max(ancienne_heure) into n, old
  from public.modifier_horaire_trajet('0b700000-0000-0000-0000-0000000000e1', '09:45');
  select heure_depart into h from public.trajets where id = '0b700000-0000-0000-0000-0000000000e1';
  if n <> 2 or old <> '09:15' or h <> '09:45' then
    raise exception 'B7 étape 6 KO : % ligne(s), ancienne %, nouvelle %', n, old, h;
  end if;
  select count(*) into n
  from public.modifier_horaire_trajet('0b700000-0000-0000-0000-0000000000e1', '09:45');
  if n <> 0 then
    raise exception 'B7 étape 6 KO : même heure rend % ligne(s)', n;
  end if;
  raise notice 'B7 étape 6 OK : passagers prévenus du nouvel horaire';
end $$;


-- ─── VÉRIF 7 : annulation d'une date ────────────────────────────────────────
do $$
declare n int; d uuid; i record;
begin
  select count(*), max(destinataire_id::text)::uuid into n, d
  from public.annuler_dates_conducteur(
    array['0b700000-0000-0000-0000-0000000000f1']::uuid[], 'vehicule_indisponible', 'Panne');
  if n <> 1 or d <> '0b700000-0000-0000-0000-0000000000a2' then
    raise exception 'B7 étape 7 KO : % ligne(s), destinataire %', n, d;
  end if;
  select annule_par_conducteur, motif_annulation, motif_annulation_detail into i
  from public.trajets_instances where id = '0b700000-0000-0000-0000-0000000000f1';
  if not i.annule_par_conducteur or i.motif_annulation <> 'vehicule_indisponible'
     or i.motif_annulation_detail <> 'Panne' then
    raise exception 'B7 étape 7 KO : instance %', i;
  end if;
  if (select annulee_par from public.reservations where id = '0b700000-0000-0000-0000-0000000001a2')
     is distinct from 'conducteur' then
    raise exception 'B7 étape 7 KO : annulee_par';
  end if;
  raise notice 'B7 étape 7 OK : date annulée, passager rendu une fois';
end $$;


-- ─── VÉRIF 8 : annulation du trajet ─────────────────────────────────────────
do $$
declare n int; actif boolean;
begin
  select count(*) into n
  from public.annuler_trajet_conducteur('0b700000-0000-0000-0000-0000000000e1', 'autre');
  select t.actif into actif from public.trajets t where t.id = '0b700000-0000-0000-0000-0000000000e1';
  if n <> 1 or actif then
    raise exception 'B7 étape 8 KO : % ligne(s), actif %', n, actif;
  end if;
  if exists (
    select 1 from public.trajets_instances
    where trajet_id = '0b700000-0000-0000-0000-0000000000e1'
      and date >= current_date and not annule_par_conducteur
  ) then
    raise exception 'B7 étape 8 KO : date future non annulée';
  end if;
  raise notice 'B7 étape 8 OK : trajet annulé et désactivé';
end $$;


-- ─── VÉRIF 9 : pas d'EXECUTE pour anon ──────────────────────────────────────
do $$
begin
  if has_function_privilege('anon', 'public.annuler_reservation_passager(uuid, text, text)', 'execute')
     or has_function_privilege('anon', 'public.annuler_dates_conducteur(uuid[], text, text)', 'execute')
     or has_function_privilege('anon', 'public.annuler_trajet_conducteur(uuid, text, text)', 'execute')
     or has_function_privilege('anon', 'public.modifier_horaire_trajet(uuid, time)', 'execute') then
    raise exception 'B7 étape 9 KO : anon peut exécuter une RPC v51';
  end if;
  raise notice 'B7 étape 9 OK : RPC fermées à anon';
end $$;


-- ─── Nettoyage (DELETE : évite les notifications) ───────────────────────────
select set_config('request.jwt.claims', '', false);
delete from public.messages where reservation_id::text like '0b700000-0000-0000-0000-%';
delete from public.reservations where id::text like '0b700000-0000-0000-0000-%';
delete from public.trajets_instances where trajet_id = '0b700000-0000-0000-0000-0000000000e1';
delete from public.trajets where id = '0b700000-0000-0000-0000-0000000000e1';
delete from public.profiles where id::text like '0b700000-0000-0000-0000-0000000000%';
delete from public.cultes where id = '0b700000-0000-0000-0000-0000000000c1';
