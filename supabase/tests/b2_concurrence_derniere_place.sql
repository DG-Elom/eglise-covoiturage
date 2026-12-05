-- ============================================================================
-- Test de concurrence B2 : réservations simultanées sur la dernière place
-- ============================================================================
--
-- BASE LOCALE UNIQUEMENT (supabase start). Ne jamais lancer sur la prod :
-- le script crée puis supprime des profils, un trajet et des réservations.
--
-- Ce fichier n'est PAS un script à exécuter d'une traite : la concurrence
-- exige deux connexions. Ouvre deux terminaux psql sur la base locale :
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres"   # A
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres"   # B
--
-- puis copie-colle les blocs dans l'ordre, dans la session indiquée.
-- Les blocs « [A ou B] VÉRIF » lèvent une exception si le résultat est faux.
--
-- Ce qui est vérifié (migrations v45 + v46) :
--   1. Cas de l'audit : 2 places, 1 acceptée, 2 demandes simultanées sur la
--      dernière place → B attend le COMMIT de A, puis lève instance_full.
--      SANS verrou : B ne bloque pas, les deux passent → 3 actives sur 2.
--   2. Réactivation simultanée (cancelled → pending, refused → accepted) sur
--      la dernière place → même attente, même instance_full.
--   3. Acceptations conducteur simultanées sur une instance surréservée
--      (3 pending pour 2 places, état hérité du bug B1) → B attend A, puis
--      auto_refuse_when_full refuse la 3e demande ; jamais 3 acceptées.
--      SANS verrou v46 : B ne bloque pas, la 3e reste pending et peut être
--      acceptée ensuite → 3 acceptées sur 2 places.
--
-- Preuve discriminante : à chaque étape « B bloque », la commande de B doit
-- rester suspendue tant que A n'a pas fait COMMIT. Si elle rend la main tout
-- de suite, le verrou ne fonctionne pas.
-- ============================================================================


-- ─── [A] 0. Fixtures ────────────────────────────────────────────────────────
-- session_replication_role = replica : seulement pour les fixtures (évite la
-- FK profiles → auth.users et les triggers de trajets/instances). Remis à
-- DEFAULT avant toute réservation pour que les triggers testés s'exécutent.

set session_replication_role = replica;

insert into public.cultes (id, libelle, jour_semaine, heure, actif)
values ('0b200000-0000-0000-0000-0000000000c1', 'Culte test B2', 0, '10:00', true);

insert into public.profiles (id, nom, prenom, telephone, role, charte_acceptee_at)
values
  ('0b200000-0000-0000-0000-0000000000d0', 'B2', 'Conducteur', '0600000000', 'conducteur', now()),
  ('0b200000-0000-0000-0000-0000000000a1', 'B2', 'P1', '0600000001', 'passager', now()),
  ('0b200000-0000-0000-0000-0000000000a2', 'B2', 'P2', '0600000002', 'passager', now()),
  ('0b200000-0000-0000-0000-0000000000a3', 'B2', 'P3', '0600000003', 'passager', now()),
  ('0b200000-0000-0000-0000-0000000000a4', 'B2', 'P4', '0600000004', 'passager', now());

insert into public.trajets (id, conducteur_id, culte_id, depart_adresse, depart_position, sens, places_total)
values (
  '0b200000-0000-0000-0000-0000000000e1',
  '0b200000-0000-0000-0000-0000000000d0',
  '0b200000-0000-0000-0000-0000000000c1',
  'Départ test B2',
  public.st_geogfromtext('SRID=4326;POINT(6.1760 49.1180)'),
  'aller',
  2
);

insert into public.trajets_instances (id, trajet_id, date)
values ('0b200000-0000-0000-0000-0000000000f1', '0b200000-0000-0000-0000-0000000000e1', current_date + 7);

set session_replication_role = default;

-- P1 déjà acceptée : il reste 1 place.
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b200000-0000-0000-0000-0000000001a1', '0b200000-0000-0000-0000-0000000000a1',
        '0b200000-0000-0000-0000-0000000000f1', 'aller', 'accepted', 'Pickup P1',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));


-- ─── Scénario 1 : deux demandes simultanées sur la dernière place ──────────

-- [A]
begin;
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b200000-0000-0000-0000-0000000001a2', '0b200000-0000-0000-0000-0000000000a2',
        '0b200000-0000-0000-0000-0000000000f1', 'aller', 'pending', 'Pickup P2',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
-- (ne pas valider tout de suite)

-- [B]  → doit BLOQUER (attente du verrou de l'instance tenu par A)
set lock_timeout = '30s';
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b200000-0000-0000-0000-0000000001a3', '0b200000-0000-0000-0000-0000000000a3',
        '0b200000-0000-0000-0000-0000000000f1', 'aller', 'pending', 'Pickup P3',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

-- [A]
commit;
-- → B rend la main avec : ERROR:  instance_full
--   (Variante : faire ROLLBACK au lieu de COMMIT dans A → l'INSERT de B passe.)

-- [A] VÉRIF scénario 1 : exactement 2 actives (P1 accepted, P2 pending)
do $$
declare n int;
begin
  select count(*) into n from public.reservations
  where trajet_instance_id = '0b200000-0000-0000-0000-0000000000f1'
    and statut in ('pending', 'accepted');
  if n <> 2 then
    raise exception 'B2 scénario 1 KO : % réservations actives pour 2 places', n;
  end if;
  raise notice 'B2 scénario 1 OK : 2 actives / 2 places';
end $$;


-- ─── Scénario 2 : réactivations simultanées sur la dernière place ──────────

-- [A] Préparation : P2 annule (libère 1 place), P4 a une résa refusée.
update public.reservations set statut = 'cancelled', cancelled_le = now()
where id = '0b200000-0000-0000-0000-0000000001a2';
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b200000-0000-0000-0000-0000000001a4', '0b200000-0000-0000-0000-0000000000a4',
        '0b200000-0000-0000-0000-0000000000f1', 'aller', 'refused', 'Pickup P4',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));

-- [A]
begin;
update public.reservations set statut = 'pending', cancelled_le = null
where id = '0b200000-0000-0000-0000-0000000001a2';   -- cancelled → pending

-- [B]  → doit BLOQUER
update public.reservations set statut = 'accepted'
where id = '0b200000-0000-0000-0000-0000000001a4';   -- refused → accepted

-- [A]
commit;
-- → B rend la main avec : ERROR:  instance_full

-- [A] VÉRIF scénario 2
do $$
declare n int;
begin
  select count(*) into n from public.reservations
  where trajet_instance_id = '0b200000-0000-0000-0000-0000000000f1'
    and statut in ('pending', 'accepted');
  if n <> 2 then
    raise exception 'B2 scénario 2 KO : % réservations actives pour 2 places', n;
  end if;
  if (select statut from public.reservations where id = '0b200000-0000-0000-0000-0000000001a4') <> 'refused' then
    raise exception 'B2 scénario 2 KO : la résa de P4 a été réactivée';
  end if;
  raise notice 'B2 scénario 2 OK : 2 actives / 2 places, P4 toujours refusée';
end $$;


-- ─── Scénario 3 : acceptations conducteur simultanées (instance surréservée)

-- [A] Préparation : 3 places, P1/P2/P3 pending, puis le conducteur réduit à
-- 2 places → 3 demandes actives pour 2 places (état hérité du bug B1).
update public.trajets set places_total = 3 where id = '0b200000-0000-0000-0000-0000000000e1';
update public.reservations set statut = 'pending'
where id = '0b200000-0000-0000-0000-0000000001a1';   -- accepted → pending (neutre)
insert into public.reservations (id, passager_id, trajet_instance_id, sens, statut, pickup_adresse, pickup_position)
values ('0b200000-0000-0000-0000-0000000001a3', '0b200000-0000-0000-0000-0000000000a3',
        '0b200000-0000-0000-0000-0000000000f1', 'aller', 'pending', 'Pickup P3',
        public.st_geogfromtext('SRID=4326;POINT(6.17 49.11)'));
update public.trajets set places_total = 2 where id = '0b200000-0000-0000-0000-0000000000e1';

-- [A]
begin;
update public.reservations set statut = 'accepted', traitee_le = now()
where id = '0b200000-0000-0000-0000-0000000001a1';

-- [B]  → doit BLOQUER (verrou v46 sur l'acceptation)
begin;
update public.reservations set statut = 'accepted', traitee_le = now()
where id = '0b200000-0000-0000-0000-0000000001a2';

-- [A]
commit;
-- → B rend la main : UPDATE 1 (1 acceptée avant lui < 2 places).
--   Son trigger AFTER auto_refuse_when_full voit alors 2 acceptées et refuse
--   la demande de P3 (motif trajet_complet_auto).
--   Un deadlock (40P01) est aussi une issue sûre : refaire le bloc B.

-- [B]
commit;

-- [A] Tentative d'accepter P3 ensuite : doit lever instance_full.
update public.reservations set statut = 'accepted', traitee_le = now()
where id = '0b200000-0000-0000-0000-0000000001a3';
-- → ERROR:  instance_full

-- [A] VÉRIF scénario 3
do $$
declare n_acc int; v_p3 text;
begin
  select count(*) into n_acc from public.reservations
  where trajet_instance_id = '0b200000-0000-0000-0000-0000000000f1'
    and statut = 'accepted';
  select statut::text into v_p3 from public.reservations
  where id = '0b200000-0000-0000-0000-0000000001a3';
  if n_acc > 2 then
    raise exception 'B2 scénario 3 KO : % acceptées pour 2 places', n_acc;
  end if;
  if v_p3 = 'accepted' then
    raise exception 'B2 scénario 3 KO : P3 acceptée au-delà des places';
  end if;
  raise notice 'B2 scénario 3 OK : % acceptées / 2 places, P3 = %', n_acc, v_p3;
end $$;


-- ─── [A] Nettoyage (DELETE, pas d'annulation : accepted → cancelled
--     déclencherait notify_empty_seat et un appel HTTP) ─────────────────────
delete from public.reservations where trajet_instance_id = '0b200000-0000-0000-0000-0000000000f1';
delete from public.trajets_instances where id = '0b200000-0000-0000-0000-0000000000f1';
delete from public.trajets where id = '0b200000-0000-0000-0000-0000000000e1';
delete from public.profiles where id::text like '0b200000-0000-0000-0000-0000000000%';
delete from public.cultes where id = '0b200000-0000-0000-0000-0000000000c1';
