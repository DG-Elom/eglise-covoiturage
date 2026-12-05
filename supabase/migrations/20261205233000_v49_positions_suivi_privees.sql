-- v49 : positions GPS de suivi lisibles seulement par le conducteur et ses
--       passagers acceptés (audit P0, B5).
--
-- Constat :
--   a. La politique « lecture publique positions » (FOR SELECT USING (true)) sur
--      track_positions, avec GRANT ALL à anon, permettait une lecture REST
--      anonyme de la dernière position de chaque conducteur avec la seule clé
--      publique.
--   b. Le suivi en direct passe par Realtime Broadcast sur le canal
--      `trajet-<trajet_instance_id>`, ouvert en canal PUBLIC : la RLS ne
--      s'applique pas aux canaux publics, toute personne munie de la clé
--      publique et d'un identifiant d'instance recevait les positions en direct.
--
-- Correctif :
--   1. Fonctions définisseur (search_path fixé, comme membre_lie() en v48) :
--        - conducteur_de_instance(text) : l'appelant est le conducteur du
--          trajet de cette instance ;
--        - peut_suivre_instance(text) : conducteur de l'instance, ou passager
--          avec une réservation 'accepted' sur cette instance.
--      Elles prennent l'identifiant en texte et comparent id::text : un topic
--      Realtime mal formé ne provoque pas d'erreur de conversion en uuid.
--      Définisseur : la vérification ne dépend pas de la RLS de l'appelant sur
--      reservations / trajets (ni des politiques RESTRICTIVE de v48).
--   2. track_positions : suppression de « lecture publique positions »,
--      REVOKE ALL à anon. Lecture authentifiée réservée à peut_suivre_instance.
--      L'écriture reste la politique existante « conducteur peut upsert sa
--      position » (inchangée). Pas d'accès admin : aucun n'était prévu.
--   3. realtime.messages (canaux PRIVÉS, topic `trajet-<uuid>`, extension
--      broadcast) : réception (SELECT, nécessaire aussi pour rejoindre le
--      canal) pour peut_suivre_instance ; envoi (INSERT) pour le seul
--      conducteur de l'instance. Le code app passe les deux composants de suivi
--      en `private: true` dans le même lot.
--   4. Le lien de partage /track/<token> ne lit plus la table en anonyme : la
--      route serveur /api/track/position/[token] vérifie le jeton signé, la
--      réservation (passager du jeton, statut 'accepted'), puis lit la position
--      en service_role.
--
-- Realtime / publication : track_positions n'est pas ajoutée à
-- supabase_realtime par les migrations du dépôt (seule `messages` l'est, v10).
-- Si elle y figurait en base, postgres_changes respecte la RLS ci-dessus.
--
-- PRÉREQUIS BLOQUANT côté projet Supabase (tableau de bord, hors SQL) :
-- désactiver « Allow public access » dans les réglages Realtime, pour refuser
-- tout canal public. Sans ce réglage, un client anonyme peut encore rejoindre un
-- canal PUBLIC `trajet-<id>` : il n'y reçoit plus les positions du code à jour,
-- mais rien n'empêche d'y publier ni d'y écouter un client resté sur l'ancien
-- code. B5 n'est fermé qu'avec ce réglage, à vérifier après déploiement.
--
-- Limite connue : Realtime évalue la politique de réception à la jonction du
-- canal. Un passager dont la réservation cesse d'être 'accepted' pendant qu'il
-- est abonné continue de recevoir les positions jusqu'à sa reconnexion.
--
-- Les politiques realtime.messages sont posées seulement si la table existe
-- (base sans le schéma Realtime : CI, base locale nue).
--
-- Déploiement : appliquer v49 en même temps que le code de l'app (B5). Sans le
-- code, les composants restent sur le canal public (suivi muet pour les
-- passagers une fois « public access » coupé) et la route du lien lit
-- track_positions sous la clé anon (404).

-- 1. Fonctions d'accès ------------------------------------------------------

create or replace function public.conducteur_de_instance(p_instance_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from trajets_instances ti
    join trajets t on t.id = ti.trajet_id
    where ti.id::text = p_instance_id
      and t.conducteur_id = auth.uid()
  );
$$;

create or replace function public.peut_suivre_instance(p_instance_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    public.conducteur_de_instance(p_instance_id)
    or exists (
      select 1
      from reservations r
      where r.trajet_instance_id::text = p_instance_id
        and r.passager_id = auth.uid()
        and r.statut = 'accepted'
    )
  );
$$;

revoke all on function public.conducteur_de_instance(text) from public, anon;
revoke all on function public.peut_suivre_instance(text) from public, anon;
grant execute on function public.conducteur_de_instance(text) to authenticated, service_role;
grant execute on function public.peut_suivre_instance(text) to authenticated, service_role;

-- 2. track_positions --------------------------------------------------------

drop policy if exists "lecture publique positions" on public.track_positions;

revoke all on table public.track_positions from anon;

drop policy if exists "conducteur et passagers acceptes lisent la position"
  on public.track_positions;
create policy "conducteur et passagers acceptes lisent la position"
  on public.track_positions
  for select
  to authenticated
  using (public.peut_suivre_instance(trajet_instance_id::text));

-- 3. Realtime : canaux privés trajet-<uuid> ----------------------------------

do $realtime$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'v49 : realtime.messages absente, politiques de canal privé non posées';
    return;
  end if;

  execute 'drop policy if exists "suivi trajet : reception conducteur et passagers acceptes" on realtime.messages';
  execute $p$
    create policy "suivi trajet : reception conducteur et passagers acceptes"
      on realtime.messages
      for select
      to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and realtime.topic() like 'trajet-%'
        and public.peut_suivre_instance(substr(realtime.topic(), length('trajet-') + 1))
      )
  $p$;

  execute 'drop policy if exists "suivi trajet : envoi par le conducteur" on realtime.messages';
  execute $p$
    create policy "suivi trajet : envoi par le conducteur"
      on realtime.messages
      for insert
      to authenticated
      with check (
        realtime.messages.extension = 'broadcast'
        and realtime.topic() like 'trajet-%'
        and public.conducteur_de_instance(substr(realtime.topic(), length('trajet-') + 1))
      )
  $p$;
end
$realtime$;
