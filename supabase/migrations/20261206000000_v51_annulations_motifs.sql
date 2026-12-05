-- v51 : annulations conducteur / passager avec motif, et changement d'horaire
-- notifié (audit P0).
--
-- Constat : le conducteur annulait une date (ou tout le trajet) sans motif par
-- des UPDATE directs depuis le navigateur ; l'annulation par un passager ne
-- prévenait pas le conducteur ; un changement d'heure de départ ne prévenait
-- personne.
--
-- Ce fichier :
--   1. Colonnes de motif :
--        reservations.annulee_par ('passager' | 'conducteur'),
--        reservations.motif_annulation (code), reservations.motif_annulation_detail
--        (texte libre ≤ 500) ;
--        trajets_instances.motif_annulation existe déjà (texte libre, jamais
--        rempli par l'app) : on y écrit désormais le code ; ajout de
--        motif_annulation_detail et annulee_le.
--   2. Codes de motif (miroir de src/lib/annulation.ts) :
--        conducteur (obligatoire) : imprevu_personnel, vehicule_indisponible,
--          malade, changement_horaire, autre ;
--        passager (facultatif) : imprevu_personnel, malade,
--          changement_programme, autre_solution, autre.
--   3. RPC SECURITY DEFINER (search_path figé), réservées à `authenticated` :
--        annuler_reservation_passager(resa, motif?, detail?)
--        annuler_dates_conducteur(instances[], motif, detail?)
--        annuler_trajet_conducteur(trajet, motif, detail?)   -- dates futures + actif=false
--        modifier_horaire_trajet(trajet, heure)
--      Chacune vérifie que auth.uid() est bien le passager / le conducteur,
--      annule (ou modifie), enregistre le motif, dépose un message in-app dans
--      le fil de la réservation (table messages) pour l'autre partie, et rend
--      la liste (reservation_id, destinataire_id) à notifier par e-mail + push
--      côté serveur Next (SQL ne sait pas envoyer d'e-mail ni de push).
--      Idempotentes : une résa déjà annulée n'est ni ré-annulée ni re-notifiée.
--
-- Verrous : les RPC conducteur verrouillent d'abord les lignes trajets_instances
-- (FOR UPDATE, ordre des id), comme check_instance_capacity (v45) pour un
-- INSERT. Une acceptation concurrente (v46 : ligne reservations puis instance)
-- peut finir en deadlock détecté (40P01) : Postgres annule l'une des deux,
-- l'utilisateur relance ; jamais d'état incohérent.
--
-- Effet de bord connu, NON modifié ici : trg_empty_seat_alert se déclenche sur
-- chaque accepted → cancelled, y compris quand c'est le conducteur qui annule
-- la date (l'alerte « place libre » part alors pour un trajet annulé). Déjà le
-- cas avant v51.
--
-- RLS inchangée : les politiques UPDATE existantes restent (admin, flux
-- accept/refuse). Les RPC passent outre la RLS mais pas les triggers
-- (garde de transition, capacité, own_trip).
--
-- Test manuel (base locale) : supabase/tests/b7_annulations_motifs.sql.

-- ---------------------------------------------------------------------------
-- 1. Colonnes
-- ---------------------------------------------------------------------------

alter table public.reservations
  add column if not exists annulee_par text,
  add column if not exists motif_annulation text,
  add column if not exists motif_annulation_detail text;

alter table public.reservations
  drop constraint if exists reservations_annulee_par_check;
alter table public.reservations
  add constraint reservations_annulee_par_check
  check (annulee_par is null or annulee_par in ('passager', 'conducteur'));

alter table public.reservations
  drop constraint if exists reservations_motif_annulation_check;
alter table public.reservations
  add constraint reservations_motif_annulation_check
  check (
    motif_annulation is null
    or motif_annulation in (
      'imprevu_personnel', 'vehicule_indisponible', 'malade',
      'changement_horaire', 'changement_programme', 'autre_solution', 'autre'
    )
  );

alter table public.reservations
  drop constraint if exists reservations_motif_annulation_detail_check;
alter table public.reservations
  add constraint reservations_motif_annulation_detail_check
  check (motif_annulation_detail is null or char_length(motif_annulation_detail) <= 500);

alter table public.trajets_instances
  add column if not exists motif_annulation_detail text,
  add column if not exists annulee_le timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Motifs : validation et libellés (miroir de src/lib/annulation.ts)
-- ---------------------------------------------------------------------------

create or replace function public.motif_annulation_valide(p_role text, p_motif text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case p_role
    when 'conducteur' then p_motif in (
      'imprevu_personnel', 'vehicule_indisponible', 'malade', 'changement_horaire', 'autre')
    when 'passager' then p_motif in (
      'imprevu_personnel', 'malade', 'changement_programme', 'autre_solution', 'autre')
    else false
  end;
$$;

create or replace function public.libelle_motif_annulation(p_motif text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_motif
    when 'imprevu_personnel' then 'Imprévu personnel'
    when 'vehicule_indisponible' then 'Véhicule indisponible'
    when 'malade' then 'Malade'
    when 'changement_horaire' then 'Changement d''horaire'
    when 'changement_programme' then 'Changement de programme'
    when 'autre_solution' then 'J''ai trouvé une autre solution'
    when 'autre' then 'Autre'
    else null
  end;
$$;

-- Détail libre : espaces retirés, vide → null, plus de 500 caractères → erreur.
create or replace function public.normaliser_detail_annulation(p_detail text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := nullif(btrim(coalesce(p_detail, '')), '');
begin
  if v is not null and char_length(v) > 500 then
    raise exception 'detail_trop_long' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Passager : annuler sa réservation
-- ---------------------------------------------------------------------------

create or replace function public.annuler_reservation_passager(
  p_reservation_id uuid,
  p_motif text default null,
  p_detail text default null
)
returns table (reservation_id uuid, destinataire_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_motif text := nullif(btrim(coalesce(p_motif, '')), '');
  v_detail text;
  v_resa record;
  v_texte text;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if v_motif is not null and not motif_annulation_valide('passager', v_motif) then
    raise exception 'motif_invalide' using errcode = '22023';
  end if;
  v_detail := normaliser_detail_annulation(p_detail);

  select r.id, r.passager_id, r.statut, t.conducteur_id, ti.date
    into v_resa
  from reservations r
  join trajets_instances ti on ti.id = r.trajet_instance_id
  join trajets t on t.id = ti.trajet_id
  where r.id = p_reservation_id
  for update of r;

  -- Résa d'un autre : même réponse qu'une résa inexistante (pas d'oracle).
  if not found or v_resa.passager_id is distinct from v_uid then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- Déjà annulée : rien à faire, personne à re-notifier.
  if v_resa.statut = 'cancelled' then
    return;
  end if;
  if v_resa.statut not in ('pending', 'accepted') then
    raise exception 'invalid_statut' using errcode = 'P0001',
      detail = v_resa.statut::text;
  end if;
  -- Pas d'annulation rétroactive d'un trajet passé (historique, stats,
  -- fausse alerte « place libre » au conducteur).
  if v_resa.date < (now() at time zone 'Europe/Paris')::date then
    raise exception 'date_passee' using errcode = 'P0001';
  end if;

  update reservations
     set statut = 'cancelled',
         cancelled_le = now(),
         annulee_par = 'passager',
         motif_annulation = v_motif,
         motif_annulation_detail = v_detail
   where id = v_resa.id;

  v_texte := format('J''ai annulé ma réservation du %s.', to_char(v_resa.date, 'DD/MM/YYYY'));
  if v_motif is not null then
    v_texte := v_texte || format(' Motif : %s.', libelle_motif_annulation(v_motif));
  end if;
  if v_detail is not null then
    v_texte := v_texte || ' ' || v_detail;
  end if;

  insert into messages (reservation_id, expediteur_id, destinataire_id, contenu)
  values (v_resa.id, v_uid, v_resa.conducteur_id, v_texte);

  reservation_id := v_resa.id;
  destinataire_id := v_resa.conducteur_id;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Conducteur : annuler une ou plusieurs dates
-- ---------------------------------------------------------------------------

create or replace function public.annuler_dates_conducteur(
  p_instance_ids uuid[],
  p_motif text,
  p_detail text default null
)
returns table (reservation_id uuid, destinataire_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_motif text := nullif(btrim(coalesce(p_motif, '')), '');
  v_detail text;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_r record;
  v_texte text;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if v_motif is null or not motif_annulation_valide('conducteur', v_motif) then
    raise exception 'motif_invalide' using errcode = '22023';
  end if;
  v_detail := normaliser_detail_annulation(p_detail);

  if p_instance_ids is null or cardinality(p_instance_ids) = 0 then
    return;
  end if;

  -- Toutes les instances doivent exister et appartenir à un trajet de l'appelant.
  if exists (
    select 1
    from unnest(p_instance_ids) as x(id)
    left join trajets_instances ti on ti.id = x.id
    left join trajets t on t.id = ti.trajet_id
    where t.conducteur_id is distinct from v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Verrou des instances (ordre stable) : sérialise avec les nouvelles
  -- demandes (check_instance_capacity verrouille la même ligne).
  perform 1 from trajets_instances
   where id = any(p_instance_ids)
   order by id
   for update;

  if exists (
    select 1 from trajets_instances
    where id = any(p_instance_ids) and date < v_today
  ) then
    raise exception 'date_passee' using errcode = 'P0001';
  end if;

  update trajets_instances
     set annule_par_conducteur = true,
         motif_annulation = v_motif,
         motif_annulation_detail = v_detail,
         annulee_le = now()
   where id = any(p_instance_ids)
     and annule_par_conducteur is not true;

  -- Résas actives (y compris sur une instance déjà marquée annulée) :
  -- annulées et notifiées une seule fois.
  for v_r in
    update reservations r
       set statut = 'cancelled',
           cancelled_le = now(),
           annulee_par = 'conducteur',
           motif_annulation = v_motif,
           motif_annulation_detail = v_detail
      from trajets_instances ti
     where ti.id = r.trajet_instance_id
       and r.trajet_instance_id = any(p_instance_ids)
       and r.statut in ('pending', 'accepted')
    returning r.id, r.passager_id, ti.date
  loop
    v_texte := format(
      'J''ai dû annuler le trajet du %s. Motif : %s.',
      to_char(v_r.date, 'DD/MM/YYYY'),
      libelle_motif_annulation(v_motif)
    );
    if v_detail is not null then
      v_texte := v_texte || ' ' || v_detail;
    end if;

    insert into messages (reservation_id, expediteur_id, destinataire_id, contenu)
    values (v_r.id, v_uid, v_r.passager_id, v_texte);

    reservation_id := v_r.id;
    destinataire_id := v_r.passager_id;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Conducteur : annuler tout le trajet (dates futures + désactivation)
-- ---------------------------------------------------------------------------

create or replace function public.annuler_trajet_conducteur(
  p_trajet_id uuid,
  p_motif text,
  p_detail text default null
)
returns table (reservation_id uuid, destinataire_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_ids uuid[];
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not exists (
    select 1 from trajets where id = p_trajet_id and conducteur_id = v_uid
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(array_agg(id order by id), '{}')
    into v_ids
  from trajets_instances
  where trajet_id = p_trajet_id
    and date >= v_today;

  -- Valide aussi le motif quand il n'y a aucune date future.
  return query
    select a.reservation_id, a.destinataire_id
    from annuler_dates_conducteur(v_ids, p_motif, p_detail) a;

  update trajets set actif = false where id = p_trajet_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Conducteur : changer l'heure de départ (passagers prévenus)
-- ---------------------------------------------------------------------------

create or replace function public.modifier_horaire_trajet(
  p_trajet_id uuid,
  p_heure time
)
returns table (reservation_id uuid, destinataire_id uuid, ancienne_heure time)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_old time;
  v_r record;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_heure is null then
    raise exception 'heure_invalide' using errcode = '22023';
  end if;

  select heure_depart into v_old
  from trajets
  where id = p_trajet_id and conducteur_id = v_uid
  for update;

  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_old = p_heure then
    return;
  end if;

  update trajets set heure_depart = p_heure where id = p_trajet_id;

  for v_r in
    select r.id, r.passager_id, ti.date
    from reservations r
    join trajets_instances ti on ti.id = r.trajet_instance_id
    where ti.trajet_id = p_trajet_id
      and ti.date >= v_today
      and ti.annule_par_conducteur is not true
      and r.statut in ('pending', 'accepted')
    order by ti.date, r.id
  loop
    insert into messages (reservation_id, expediteur_id, destinataire_id, contenu)
    values (
      v_r.id, v_uid, v_r.passager_id,
      format(
        'Changement d''horaire pour le trajet du %s : départ à %s au lieu de %s.',
        to_char(v_r.date, 'DD/MM/YYYY'),
        to_char(p_heure, 'HH24:MI'),
        to_char(v_old, 'HH24:MI')
      )
    );

    reservation_id := v_r.id;
    destinataire_id := v_r.passager_id;
    ancienne_heure := v_old;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Droits : jamais anon (les GRANT par défaut donnent ALL à anon).
-- ---------------------------------------------------------------------------

revoke all on function public.annuler_reservation_passager(uuid, text, text) from public, anon;
revoke all on function public.annuler_dates_conducteur(uuid[], text, text) from public, anon;
revoke all on function public.annuler_trajet_conducteur(uuid, text, text) from public, anon;
revoke all on function public.modifier_horaire_trajet(uuid, time) from public, anon;

grant execute on function public.annuler_reservation_passager(uuid, text, text) to authenticated, service_role;
grant execute on function public.annuler_dates_conducteur(uuid[], text, text) to authenticated, service_role;
grant execute on function public.annuler_trajet_conducteur(uuid, text, text) to authenticated, service_role;
grant execute on function public.modifier_horaire_trajet(uuid, time) to authenticated, service_role;
