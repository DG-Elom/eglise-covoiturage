-- v48 : coordonnées des membres visibles seulement entre membres liés,
--       nouveaux comptes à valider par un admin (audit P0, B4).
--
-- Constat : la politique « profils visibles authentifiés » laissait tout compte
-- connecté lire la ligne complète de tous les profils non suspendus
-- (`select telephone from profiles` renvoyait tous les numéros, avec nom,
-- plaque et contact d'urgence). L'inscription était ouverte à tout e-mail /
-- compte Google, sans validation.
--
-- Correctif :
--   1. Colonne profiles.statut_compte ('en_attente' | 'valide'). Les comptes
--      existants passent à 'valide' (défaut posé à l'ajout de la colonne), les
--      nouveaux naissent 'en_attente'.
--   2. Trigger guard_profile_champs_admin : un non-admin ne peut ni s'insérer
--      en 'valide' / admin / suspendu, ni modifier statut_compte, is_admin,
--      suspended, suspended_reason sur son profil (la politique « auto-update »
--      ne restreint pas les colonnes). Passent : is_admin() et auth.uid() null
--      (service role, SQL, migrations).
--   3. Table profiles (ligne complète) : soi-même (même en attente :
--      onboarding, middleware, écran d'attente) et admin (« admin tout »,
--      inchangée). Personne d'autre.
--      Vue profiles_contacts (définisseur) : prénom, nom complet, photo,
--      téléphone, plaque — pour soi, l'admin, et un membre lié si l'appelant
--      est validé (membre_lie()). Jamais le contact d'urgence (reste soi/admin,
--      comme dans profiles_safe), ni is_admin / suspended_reason.
--      Choix « lié » (asymétrique, fondé sur le consentement) :
--        - le CONDUCTEUR voit le passager dès la demande (pending ou accepted) :
--          c'est le passager qui a choisi de le solliciter ;
--        - le PASSAGER ne voit le conducteur qu'une fois accepté (accepted) :
--          sinon des demandes en masse suivies d'annulations suffiraient à
--          récolter les numéros de tous les conducteurs.
--      Lien = réservation 'pending'/'accepted' (conducteur) ou 'accepted'
--      (passager) sur un trajet du conducteur dont la date est au plus tard
--      d'hier ; refused/cancelled/completed et trajets passés ne lient plus.
--   4. Vue profiles_public (définisseur, security_barrier) : champs non
--      sensibles seulement, `nom` réduit à l'initiale (« D. »), pour tout
--      compte validé. Ni téléphone, ni plaque, ni contact d'urgence.
--   5. Politiques RESTRICTIVE « compte validé » (to authenticated) sur trajets,
--      trajets_instances, reservations, demandes_passager, subscriptions,
--      messages : un compte en attente ne lit ni n'écrit rien de ces tables.
--   6. user_stats, user_top_score et trajets_compatibles lisaient profiles sous
--      les droits de l'appelant : ils passent par profiles_public (sinon ils ne
--      verraient plus que soi).
--
-- Déploiement : appliquer v48 en même temps que le code de l'app (B4). Sans le
-- code, les pages membres lisant profiles des autres renverraient du vide ;
-- sans v48, profiles_public / profiles_contacts n'existent pas.
--
-- Hors périmètre (signalés) : trip_ratings « public lit » et thanks publics
-- restent lisibles par tout connecté ; track_positions lisible sans condition ;
-- profiles_safe (vue invoker, inutilisée par l'app) suit désormais la RLS.
--
-- Test manuel (base locale, jamais en prod) :
--   A conducteur validé, B passager validé, C validé sans lien, N nouveau.
--   - C : `select telephone from profiles` → seulement sa ligne ;
--         `select * from profiles_contacts` → seulement sa ligne ;
--         `select * from profiles_public` → tous les validés, nom = initiale.
--   - B fait une demande pending sur un trajet de A (date ≥ hier) :
--         A lit le téléphone de B dans profiles_contacts ; B pas celui de A ;
--         ni l'un ni l'autre ne lit la ligne de l'autre dans profiles.
--     A accepte : B lit le téléphone et la plaque de A (profiles_contacts).
--     Trajet daté d'avant-hier : plus aucun lien.
--   - N (insert onboarding avec statut_compte 'valide', is_admin true) :
--         la ligne est créée en 'en_attente', is_admin false ;
--         `update profiles set statut_compte = 'valide' where id = auth.uid()`
--         → erreur champ_reserve_admin ; select trajets → 0 ligne.
--   - Admin : update statut_compte = 'valide' sur N → N lit les trajets.

-- 1. Statut du compte --------------------------------------------------------
alter table public.profiles
  add column if not exists statut_compte text not null default 'valide';

alter table public.profiles
  alter column statut_compte set default 'en_attente';

alter table public.profiles
  drop constraint if exists profiles_statut_compte_check;
alter table public.profiles
  add constraint profiles_statut_compte_check
  check (statut_compte in ('en_attente', 'valide'));

create index if not exists idx_profiles_statut_compte
  on public.profiles (statut_compte)
  where statut_compte = 'en_attente';

-- 2. Fonctions d'aide (definer : lues depuis des politiques de profiles) -------
create or replace function public.compte_valide()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select statut_compte = 'valide' from profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.membre_lie(p_cible uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from reservations r
    join trajets_instances ti on ti.id = r.trajet_instance_id
    join trajets t on t.id = ti.trajet_id
    where
      -- Lien borné dans le temps : rien ne passe automatiquement les résas
      -- passées en 'completed', donc sans cette borne un 'accepted' ancien
      -- exposerait les coordonnées indéfiniment. Veille du trajet → lendemain.
      ti.date >= current_date - 1
      and (
        -- l'appelant conduit, la cible a demandé ou est acceptée
        (t.conducteur_id = auth.uid() and r.passager_id = p_cible
          and r.statut in ('pending', 'accepted'))
        or
        -- l'appelant est passager accepté, la cible conduit
        (r.passager_id = auth.uid() and t.conducteur_id = p_cible
          and r.statut = 'accepted')
      )
  );
$$;

revoke all on function public.compte_valide() from public, anon;
revoke all on function public.membre_lie(uuid) from public, anon;
grant execute on function public.compte_valide() to authenticated, service_role;
grant execute on function public.membre_lie(uuid) to authenticated, service_role;

-- 3. Garde des champs réservés à l'admin --------------------------------------
create or replace function public.guard_profile_champs_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return NEW;
  end if;

  if TG_OP = 'INSERT' then
    NEW.statut_compte := 'en_attente';
    NEW.is_admin := false;
    NEW.suspended := false;
    NEW.suspended_reason := null;
    return NEW;
  end if;

  if NEW.statut_compte is distinct from OLD.statut_compte
     or NEW.is_admin is distinct from OLD.is_admin
     or NEW.suspended is distinct from OLD.suspended
     or NEW.suspended_reason is distinct from OLD.suspended_reason
  then
    raise exception 'champ_reserve_admin' using errcode = '42501';
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_guard_profile_champs_admin on public.profiles;
create trigger trg_guard_profile_champs_admin
  before insert or update on public.profiles
  for each row execute function public.guard_profile_champs_admin();

-- 4. Lecture de la table profiles : soi seulement (+ admin via « admin tout »)
drop policy if exists "profils visibles authentifiés" on public.profiles;
drop policy if exists "profil lisible soi" on public.profiles;
create policy "profil lisible soi" on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

-- 4 bis. Coordonnées entre membres liés : colonnes de contact seulement ------
-- (jamais contact d'urgence, is_admin, suspended_reason…).
create or replace view public.profiles_contacts
with (security_invoker = false, security_barrier = true)
as
select
  p.id,
  p.prenom,
  p.nom,
  p.photo_url,
  p.telephone,
  p.voiture_plaque
from public.profiles p
where auth.uid() is not null
  and (
    p.id = auth.uid()
    or public.is_admin()
    or (public.compte_valide() and public.membre_lie(p.id))
  );

alter view public.profiles_contacts owner to postgres;
revoke all on public.profiles_contacts from public, anon;
grant select on public.profiles_contacts to authenticated, service_role;

-- 5. Vue publique : champs non sensibles, nom réduit à l'initiale ------------
create or replace view public.profiles_public
with (security_invoker = false, security_barrier = true)
as
select
  p.id,
  p.prenom,
  case
    when coalesce(btrim(p.nom), '') = '' then ''
    else upper(left(btrim(p.nom), 1)) || '.'
  end as nom,
  p.photo_url,
  p.role,
  p.bio,
  p.voiture_modele,
  p.voiture_couleur,
  p.voiture_photo_url,
  p.available_now,
  p.available_until,
  p.suspended,
  p.created_at
from public.profiles p
where auth.uid() is not null
  and (
    p.id = auth.uid()
    or public.is_admin()
    or (public.compte_valide() and p.suspended = false and p.statut_compte = 'valide')
  );

alter view public.profiles_public owner to postgres;
revoke all on public.profiles_public from public, anon;
grant select on public.profiles_public to authenticated, service_role;

-- 6. Comptes non validés : aucun accès aux données de covoiturage ------------
drop policy if exists "compte validé requis" on public.trajets;
create policy "compte validé requis" on public.trajets
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

drop policy if exists "compte validé requis" on public.trajets_instances;
create policy "compte validé requis" on public.trajets_instances
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

drop policy if exists "compte validé requis" on public.reservations;
create policy "compte validé requis" on public.reservations
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

drop policy if exists "compte validé requis" on public.demandes_passager;
create policy "compte validé requis" on public.demandes_passager
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

drop policy if exists "compte validé requis" on public.subscriptions;
create policy "compte validé requis" on public.subscriptions
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

drop policy if exists "compte validé requis" on public.messages;
create policy "compte validé requis" on public.messages
  as restrictive for all to authenticated
  using (public.compte_valide() or public.is_admin())
  with check (public.compte_valide() or public.is_admin());

-- 7. Vues et fonction qui lisaient profiles sous les droits de l'appelant ----
create or replace view public.user_stats with (security_invoker = true) as
 select p.id as user_id,
    count(distinct
        case
            when ((ti.date < current_date) and (r_cond.statut = any (array['accepted'::public.statut_reservation, 'completed'::public.statut_reservation]))) then ti.id
            else null::uuid
        end) as total_trajets_conducteur,
    count(
        case
            when (r_cond.statut = any (array['accepted'::public.statut_reservation, 'completed'::public.statut_reservation])) then 1
            else null::integer
        end) as total_passagers_transportes,
    count(
        case
            when (r_pass.statut = 'completed'::public.statut_reservation) then 1
            else null::integer
        end) as total_trajets_passager,
    coalesce(sum(
        case
            when ((ti30.date >= (current_date - '30 days'::interval)) and (ti30.date < current_date)) then (t30.places_total)::integer
            else 0
        end), (0)::bigint) as places_offertes_30j,
    round(avg(tr.stars), 2) as note_moyenne,
    count(distinct
        case
            when ((date_trunc('month'::text, (ti.date)::timestamp with time zone) = date_trunc('month'::text, (current_date)::timestamp with time zone)) and (r_cond.statut = any (array['accepted'::public.statut_reservation, 'completed'::public.statut_reservation, 'pending'::public.statut_reservation]))) then ti.id
            else null::uuid
        end) as mois_courant_trajets
   from (((((((public.profiles_public p
     left join public.trajets t_cond on ((t_cond.conducteur_id = p.id)))
     left join public.trajets_instances ti on ((ti.trajet_id = t_cond.id)))
     left join public.reservations r_cond on ((r_cond.trajet_instance_id = ti.id)))
     left join public.reservations r_pass on ((r_pass.passager_id = p.id)))
     left join public.trajets_instances ti30 on (((ti30.trajet_id = t_cond.id) and (ti30.date >= (current_date - '30 days'::interval)) and (ti30.date < current_date))))
     left join public.trajets t30 on ((t30.id = ti30.trajet_id)))
     left join public.trip_ratings tr on ((tr.rated_id = p.id)))
  group by p.id;

create or replace view public.user_top_score with (security_invoker = true) as
 with mois as (
         select date_trunc('month'::text, (current_date)::timestamp with time zone) as debut,
            (date_trunc('month'::text, (current_date)::timestamp with time zone) + '1 mon'::interval) as fin
        ), trajets_mois as (
         select t.conducteur_id,
            count(distinct t.id) as nb_trajets_proposes
           from (public.trajets t
             cross join mois)
          where ((t.created_at >= mois.debut) and (t.created_at < mois.fin))
          group by t.conducteur_id
        ), demandes_recues as (
         select t.conducteur_id,
            count(*) as nb_demandes,
            sum(
                case
                    when (r.statut = 'accepted'::public.statut_reservation) then 1
                    else 0
                end) as nb_acceptees,
            sum(
                case
                    when (r.statut = any (array['accepted'::public.statut_reservation, 'completed'::public.statut_reservation])) then 1
                    else 0
                end) as nb_passagers_ok
           from (((public.reservations r
             join public.trajets_instances ti on ((ti.id = r.trajet_instance_id)))
             join public.trajets t on ((t.id = ti.trajet_id)))
             cross join mois)
          where ((r.demande_le >= mois.debut) and (r.demande_le < mois.fin))
          group by t.conducteur_id
        ), detour as (
         select t.conducteur_id,
            coalesce(sum((public.st_distance(t.trajet_ligne, r.pickup_position) / (1000.0)::double precision)), (0)::double precision) as km_detour
           from (((public.reservations r
             join public.trajets_instances ti on ((ti.id = r.trajet_instance_id)))
             join public.trajets t on ((t.id = ti.trajet_id)))
             cross join mois)
          where ((r.statut = any (array['accepted'::public.statut_reservation, 'completed'::public.statut_reservation])) and (r.demande_le >= mois.debut) and (r.demande_le < mois.fin) and (t.trajet_ligne is not null))
          group by t.conducteur_id
        ), reactivite as (
         select t.conducteur_id,
            percentile_cont((0.5)::double precision) within group (order by (((extract(epoch from (r.traitee_le - r.demande_le)) / (60)::numeric))::double precision)) as median_minutes_reponse
           from (((public.reservations r
             join public.trajets_instances ti on ((ti.id = r.trajet_instance_id)))
             join public.trajets t on ((t.id = ti.trajet_id)))
             cross join mois)
          where ((r.traitee_le is not null) and (r.demande_le >= mois.debut) and (r.demande_le < mois.fin))
          group by t.conducteur_id
        )
 select p.id as user_id,
    coalesce(tm.nb_trajets_proposes, (0)::bigint) as trajets_proposes,
    coalesce(dr.nb_demandes, (0)::bigint) as demandes_recues,
    coalesce(dr.nb_acceptees, (0)::bigint) as demandes_acceptees,
    coalesce(dr.nb_passagers_ok, (0)::bigint) as passagers_transportes,
    (coalesce(d.km_detour, (0)::double precision))::numeric(10,2) as km_detour_consenti,
    re.median_minutes_reponse,
        case
            when (coalesce(dr.nb_demandes, (0)::bigint) = 0) then null::double precision
            else ((coalesce(dr.nb_acceptees, (0)::bigint))::double precision / (dr.nb_demandes)::double precision)
        end as taux_acceptation
   from ((((public.profiles_public p
     left join trajets_mois tm on ((tm.conducteur_id = p.id)))
     left join demandes_recues dr on ((dr.conducteur_id = p.id)))
     left join detour d on ((d.conducteur_id = p.id)))
     left join reactivite re on ((re.conducteur_id = p.id)))
  where ((p.suspended = false) and (p.role = any (array['conducteur'::public.role_user, 'les_deux'::public.role_user])));

-- Corps identique à v47, seule la jointure passe par profiles_public.
create or replace function public.trajets_compatibles(
  p_passager_lat double precision,
  p_passager_lng double precision,
  p_culte_id uuid,
  p_sens public.sens_reservation,
  p_date date
)
returns table(
  trajet_id uuid,
  trajet_instance_id uuid,
  conducteur_id uuid,
  conducteur_prenom text,
  conducteur_photo_url text,
  depart_adresse text,
  heure_depart time without time zone,
  places_restantes integer,
  places_total integer,
  detour_km numeric,
  score numeric,
  dans_zone boolean
)
language plpgsql
stable
as $$
declare
  pos_passager geography;
begin
  pos_passager := st_makepoint(p_passager_lng, p_passager_lat)::geography;
  return query
  with instances as (
    select ti.id as instance_id, t.*
    from trajets t
    join trajets_instances ti on ti.trajet_id = t.id
    where t.actif = true
      and t.culte_id = p_culte_id
      and (t.sens::text = p_sens::text or t.sens = 'aller_retour')
      and ti.date = p_date
      and ti.annule_par_conducteur = false
  ),
  comptees as (
    select
      i.*,
      coalesce(public.instance_places_restantes(i.instance_id), 0) as restantes
    from instances i
  )
  select
    c.id,
    c.instance_id,
    c.conducteur_id,
    p.prenom,
    p.photo_url,
    c.depart_adresse,
    c.heure_depart,
    c.restantes::int,
    c.places_total::int,
    round((st_distance(c.trajet_ligne, pos_passager) / 1000)::numeric, 2),
    round((1.0 / (1.0 + st_distance(c.trajet_ligne, pos_passager) / 1000))::numeric, 3),
    (st_distance(c.trajet_ligne, pos_passager) <= (c.rayon_detour_km * 1000))
  from comptees c
  join public.profiles_public p on p.id = c.conducteur_id
  where c.restantes > 0
    and p.suspended = false
  order by dans_zone desc, st_distance(c.trajet_ligne, pos_passager) asc
  limit 20;
end;
$$;

-- PostgREST : prendre en compte la nouvelle vue et les nouvelles fonctions.
notify pgrst, 'reload schema';
