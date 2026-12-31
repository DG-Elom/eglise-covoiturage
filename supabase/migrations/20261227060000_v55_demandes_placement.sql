-- v55 : demandes passagers — placement par les conducteurs et suivi des alertes.
--
-- Constat : une demande publiée restait « active » quoi qu'il arrive. Un
-- conducteur avec des places libres ne pouvait pas choisir un passager (il
-- devait créer un nouveau trajet), un même besoin pouvait être publié
-- plusieurs fois, une réservation acceptée puis annulée ne rouvrait pas la
-- demande, et rien ne gardait la trace des conducteurs prévenus.
--
-- Ce fichier :
--   1. Doublons : une seule demande active par passager + culte + date + sens.
--      Les anciens doublons passent « annulee » (la plus récente est gardée,
--      rien n'est supprimé), puis un index unique partiel l'impose.
--   2. Rattrapage : une demande active déjà couverte par une réservation
--      acceptée passe « matched ».
--   3. Trigger sur reservations : la demande suit la réservation
--        acceptée                        → matched (+ matched_trajet_id)
--        acceptée puis annulée par le passager → annulee
--        acceptée puis annulée / refusée / remise en attente par le
--        conducteur                      → de nouveau active.
--   4. RPC placer_passager(demande, date de trajet) :
--        conducteur du trajet → réservation acceptée tout de suite ;
--        admin                → réservation en attente : le conducteur
--                               garde le dernier mot.
--   5. Table demandes_notifications : quels conducteurs ont été prévenus,
--      quand et par quel canal (lecture admin, écriture service_role).
--
-- Expiration : une demande dont la date est passée n'a pas de statut propre,
-- elle se déduit de la date (aucun cron nécessaire).
--
-- Verrous : placer_passager verrouille l'instance PUIS la demande, comme le
-- chemin acceptation (instance par le trigger de capacité, demande par le
-- trigger 3). Deux conducteurs qui choisissent la même personne : le second
-- attend, relit la demande et reçoit demande_indisponible. Une acceptation
-- simultanée de la même réservation peut finir en deadlock détecté (40P01) :
-- Postgres annule l'une des deux, l'utilisateur relance.
--
-- À appliquer AVANT le code qui l'utilise ; compatible avec le code précédent.
-- Test manuel (base locale) : supabase/tests/b8_demandes_placement.sql.

-- ---------------------------------------------------------------------------
-- 1. Doublons
-- ---------------------------------------------------------------------------

update public.demandes_passager d
   set statut = 'annulee'
  from (
    select id,
           row_number() over (
             partition by passager_id, culte_id, date, sens
             order by created_at desc, id desc
           ) as rang
    from public.demandes_passager
    where statut = 'active'
  ) x
 where x.id = d.id
   and x.rang > 1;

create unique index if not exists demandes_passager_active_unique
  on public.demandes_passager (passager_id, culte_id, date, sens)
  where statut = 'active';

-- ---------------------------------------------------------------------------
-- 2. Rattrapage des demandes déjà servies
-- ---------------------------------------------------------------------------

update public.demandes_passager d
   set statut = 'matched',
       matched_trajet_id = coalesce(d.matched_trajet_id, t.id)
  from public.reservations r
  join public.trajets_instances ti on ti.id = r.trajet_instance_id
  join public.trajets t on t.id = ti.trajet_id
 where d.statut = 'active'
   and r.statut in ('accepted', 'completed')
   and r.passager_id = d.passager_id
   and r.sens::text = d.sens
   and ti.date = d.date
   and t.culte_id = d.culte_id;

-- ---------------------------------------------------------------------------
-- 3. La demande suit la réservation
-- ---------------------------------------------------------------------------

create or replace function public.synchroniser_demande_passager()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_culte uuid;
  v_date date;
  v_trajet uuid;
  v_demande uuid;
begin
  if TG_OP = 'UPDATE' and NEW.statut is not distinct from OLD.statut then
    return null;
  end if;
  -- Seules l'entrée et la sortie de « accepted » concernent la demande ;
  -- completed / no_show closent le trajet, la demande reste servie.
  if NEW.statut in ('completed', 'no_show') then
    return null;
  end if;
  if NEW.statut <> 'accepted' and (TG_OP = 'INSERT' or OLD.statut <> 'accepted') then
    return null;
  end if;

  select t.culte_id, ti.date, t.id
    into v_culte, v_date, v_trajet
  from trajets_instances ti
  join trajets t on t.id = ti.trajet_id
  where ti.id = NEW.trajet_instance_id;

  if NEW.statut = 'accepted' then
    update demandes_passager
       set statut = 'matched', matched_trajet_id = v_trajet
     where passager_id = NEW.passager_id
       and culte_id = v_culte
       and date = v_date
       and sens = NEW.sens::text
       and statut = 'active';
    return null;
  end if;

  select id into v_demande
  from demandes_passager
  where passager_id = NEW.passager_id
    and culte_id = v_culte
    and date = v_date
    and sens = NEW.sens::text
    and statut = 'matched'
  order by (matched_trajet_id is not distinct from v_trajet) desc, created_at desc
  limit 1
  for update;
  if not found then
    return null;
  end if;

  -- Le passager renonce : sa demande n'a plus lieu d'être.
  if NEW.statut = 'cancelled'
     and (NEW.annulee_par = 'passager'
          or (NEW.annulee_par is null and auth.uid() = NEW.passager_id))
  then
    update demandes_passager set statut = 'annulee' where id = v_demande;
    return null;
  end if;

  -- La place est perdue sans que le passager l'ait voulu : il cherche encore.
  if v_date < (now() at time zone 'Europe/Paris')::date then
    return null;
  end if;
  if exists (
    select 1
    from reservations r
    join trajets_instances ti on ti.id = r.trajet_instance_id
    join trajets t on t.id = ti.trajet_id
    where r.passager_id = NEW.passager_id
      and r.id <> NEW.id
      and r.sens = NEW.sens
      and r.statut = 'accepted'
      and ti.date = v_date
      and t.culte_id = v_culte
  ) then
    return null;
  end if;

  begin
    update demandes_passager
       set statut = 'active', matched_trajet_id = null
     where id = v_demande;
  exception when unique_violation then
    -- Une demande active existe déjà pour ce besoin : elle suffit.
    null;
  end;
  return null;
end;
$$;

revoke all on function public.synchroniser_demande_passager() from public, anon, authenticated;

drop trigger if exists trg_synchroniser_demande_passager on public.reservations;
create trigger trg_synchroniser_demande_passager
  after insert or update of statut on public.reservations
  for each row execute function public.synchroniser_demande_passager();

-- ---------------------------------------------------------------------------
-- 4. Placer un passager
-- ---------------------------------------------------------------------------

create or replace function public.placer_passager(
  p_demande_id uuid,
  p_trajet_instance_id uuid
)
returns table (reservation_id uuid, nouveau_statut text, conducteurs_liberes uuid[])
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(is_admin(), false);
  v_inst record;
  v_demande record;
  v_resa record;
  v_resa_id uuid;
  v_statut statut_reservation;
  v_liberes uuid[] := '{}';
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not (v_admin or compte_valide())
     or exists (select 1 from profiles where id = v_uid and suspended)
  then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select ti.id, ti.date, ti.annule_par_conducteur,
         t.id as trajet_id, t.actif, t.sens::text as sens, t.culte_id, t.conducteur_id
    into v_inst
  from trajets_instances ti
  join trajets t on t.id = ti.trajet_id
  where ti.id = p_trajet_instance_id
  for update of ti;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_inst.conducteur_id is distinct from v_uid and not v_admin then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Le conducteur s'engage lui-même ; un admin ne peut que proposer.
  v_statut := case when v_inst.conducteur_id = v_uid then 'accepted' else 'pending' end;

  select d.* into v_demande
  from demandes_passager d
  where d.id = p_demande_id
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_demande.statut <> 'active'
     or exists (select 1 from profiles where id = v_demande.passager_id and suspended)
  then
    raise exception 'demande_indisponible' using errcode = 'P0001';
  end if;
  if v_demande.date < (now() at time zone 'Europe/Paris')::date then
    raise exception 'date_passee' using errcode = 'P0001';
  end if;
  if v_inst.annule_par_conducteur or not v_inst.actif then
    raise exception 'trajet_annule' using errcode = 'P0001';
  end if;
  if v_inst.date <> v_demande.date
     or v_inst.culte_id <> v_demande.culte_id
     or v_inst.sens not in (v_demande.sens, 'aller_retour')
  then
    raise exception 'trajet_incompatible' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from reservations r
    join trajets_instances ti on ti.id = r.trajet_instance_id
    join trajets t on t.id = ti.trajet_id
    where r.passager_id = v_demande.passager_id
      and r.sens::text = v_demande.sens
      and r.statut = 'accepted'
      and ti.date = v_demande.date
      and t.culte_id = v_demande.culte_id
  ) then
    raise exception 'deja_place' using errcode = 'P0001';
  end if;

  -- Une réservation peut déjà exister sur ce trajet (contrainte unique
  -- passager + instance + sens) : en attente, refusée ou annulée.
  select r.id, r.statut into v_resa
  from reservations r
  where r.passager_id = v_demande.passager_id
    and r.trajet_instance_id = v_inst.id
    and r.sens::text = v_demande.sens
  for update;

  if not found then
    -- Capacité et own_trip : triggers existants (instance_full, own_trip).
    insert into reservations (
      passager_id, trajet_instance_id, sens, statut,
      pickup_adresse, pickup_position, traitee_le
    ) values (
      v_demande.passager_id, v_inst.id, v_demande.sens::sens_reservation, v_statut,
      v_demande.pickup_adresse, v_demande.pickup_position,
      case when v_statut = 'accepted' then now() end
    )
    returning id into v_resa_id;
  elsif v_resa.statut in ('completed', 'no_show') then
    raise exception 'invalid_statut' using errcode = 'P0001', detail = v_resa.statut::text;
  elsif v_resa.statut = 'pending' and v_statut = 'pending' then
    raise exception 'deja_propose' using errcode = 'P0001';
  else
    update reservations
       set statut = v_statut,
           traitee_le = case when v_statut = 'accepted' then now() end,
           demande_le = case when v_resa.statut = 'pending' then demande_le else now() end,
           pickup_adresse = v_demande.pickup_adresse,
           pickup_position = v_demande.pickup_position,
           motif_refus = null,
           cancelled_le = null,
           annulee_par = null,
           motif_annulation = null,
           motif_annulation_detail = null
     where id = v_resa.id;
    v_resa_id := v_resa.id;
  end if;

  if v_statut = 'accepted' then
    -- Même règle que l'acceptation d'une demande directe : les autres
    -- demandes en attente du passager pour ce besoin libèrent leur place.
    with liberees as (
      update reservations r
         set statut = 'cancelled',
             cancelled_le = now(),
             motif_refus = 'accepte_ailleurs'
        from trajets_instances ti
        join trajets t on t.id = ti.trajet_id
       where ti.id = r.trajet_instance_id
         and r.passager_id = v_demande.passager_id
         and r.sens::text = v_demande.sens
         and r.statut = 'pending'
         and r.id <> v_resa_id
         and ti.date = v_demande.date
         and t.culte_id = v_demande.culte_id
      returning t.conducteur_id
    )
    select coalesce(array_agg(distinct l.conducteur_id), '{}') into v_liberes
    from liberees l;

    insert into messages (reservation_id, expediteur_id, destinataire_id, contenu)
    values (
      v_resa_id, v_uid, v_demande.passager_id,
      format(
        'Bonne nouvelle : je peux t''emmener le %s (%s). Ta place est réservée.',
        to_char(v_demande.date, 'DD/MM/YYYY'), v_demande.sens
      )
    );
  end if;

  reservation_id := v_resa_id;
  nouveau_statut := v_statut::text;
  conducteurs_liberes := v_liberes;
  return next;
end;
$$;

revoke all on function public.placer_passager(uuid, uuid) from public, anon;
grant execute on function public.placer_passager(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Journal des conducteurs prévenus
-- ---------------------------------------------------------------------------

create table if not exists public.demandes_notifications (
  demande_id uuid not null references public.demandes_passager(id) on delete cascade,
  conducteur_id uuid not null references public.profiles(id) on delete cascade,
  -- Le conducteur avait une place compatible au moment de l'envoi.
  place_libre boolean not null,
  nb_envois int not null default 1,
  premier_envoi_le timestamptz not null default now(),
  dernier_envoi_le timestamptz not null default now(),
  push_le timestamptz,
  email_le timestamptz,
  primary key (demande_id, conducteur_id)
);

create index if not exists idx_demandes_notifications_email
  on public.demandes_notifications (conducteur_id, email_le desc)
  where email_le is not null;

alter table public.demandes_notifications enable row level security;

revoke all on public.demandes_notifications from anon, authenticated;
grant select on public.demandes_notifications to authenticated;
grant select, insert, update, delete on public.demandes_notifications to service_role;

drop policy if exists "admin voit les alertes de demandes" on public.demandes_notifications;
create policy "admin voit les alertes de demandes"
  on public.demandes_notifications for select
  to authenticated
  using (is_admin());
