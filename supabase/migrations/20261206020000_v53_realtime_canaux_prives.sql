-- v53 : canaux Realtime messages, sons du tableau de bord et places restantes
--       passés en canaux PRIVÉS (préalable à la coupure de « Allow public
--       access » dans les réglages Realtime).
--
-- Constat :
--   Après v49, trois canaux restent PUBLICS (postgres_changes) :
--     - `messages-<reservation_id>`   (chat-view.tsx, INSERT sur messages) ;
--     - `dashboard-sound-<user_id>`   (dashboard-sound-listener.tsx, reservations) ;
--     - `places-<trajet_instance_id>` (places-restantes-live.tsx, reservations).
--   Tant qu'ils sont publics, « Allow public access » ne peut pas être coupé
--   sans les rendre muets ; et tant que ce réglage est actif, un client anonyme
--   peut rejoindre n'importe quel canal public (dont `trajet-<id>`, cf. v49).
--
-- Correctif :
--   1. Le code app passe ces trois canaux en `{ config: { private: true } }`
--      dans le même lot.
--   2. Fonction définisseur participe_reservation(text) (search_path fixé, comme
--      peut_suivre_instance() en v49) : l'appelant est le passager de la
--      réservation, ou le conducteur du trajet de l'instance de cette
--      réservation. Elle prend l'identifiant en texte et compare id::text : un
--      topic mal formé ne provoque pas d'erreur de conversion en uuid.
--      Définisseur : la vérification ne dépend pas de la RLS de l'appelant sur
--      reservations / trajets (ni des politiques RESTRICTIVE de v48).
--   3. realtime.messages, SELECT pour authenticated (extension broadcast),
--      filtré par realtime.topic() :
--        - `messages-<reservation_id>`   : participe_reservation(<id>) ;
--        - `dashboard-sound-<user_id>`   : topic = 'dashboard-sound-' || auth.uid() ;
--        - `places-<trajet_instance_id>` : public.compte_valide() (v48).
--      Aucune politique INSERT : ces canaux ne servent pas à émettre de
--      broadcast depuis le client.
--
-- Portée de ces politiques : elles AUTORISENT LA JONCTION du canal privé
-- (Realtime vérifie un droit de lecture sur realtime.messages pour le topic).
-- Elles ne filtrent pas le contenu reçu : la livraison des changements
-- postgres_changes reste régie par la RLS des tables public.messages et
-- public.reservations, qui ne sont PAS modifiées ici.
--
-- Realtime / publication : d'après les migrations du dépôt, seule `messages`
-- est ajoutée à supabase_realtime (migration_v10_messages_realtime.sql).
-- `reservations` n'y est ajoutée par aucune migration ; si elle n'y figure pas
-- en base, les canaux dashboard-sound et places ne reçoivent aucun changement,
-- privés ou non. Point à vérifier en base, hors de cette migration.
--
-- Limite connue : Realtime évalue la politique à la jonction du canal et la met
-- en cache pour la durée de la connexion. Un membre qui perd le droit (compte
-- suspendu, réservation retirée) garde l'abonnement jusqu'à sa reconnexion ;
-- les lignes reçues restent filtrées par la RLS des tables.
--
-- Les politiques realtime.messages sont posées seulement si la table existe
-- (base sans le schéma Realtime : CI, base locale nue).
--
-- Déploiement, dans cet ordre :
--   1. appliquer v53 AVANT le code de l'app, ou en même temps : un client sur
--      le nouveau code rejoint un canal privé, et sans politique la jonction
--      est refusée (chat, sons et places muets). v53 est sans effet sur les
--      clients restés sur l'ancien code (canaux publics) ;
--   2. déployer le code ;
--   3. EN DERNIER, couper « Allow public access » dans les réglages Realtime du
--      projet Supabase (tableau de bord, hors SQL), puis vérifier chat, sons,
--      places et suivi GPS sur un vrai compte.

-- 1. Fonction d'accès -------------------------------------------------------

create or replace function public.participe_reservation(p_reservation_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from reservations r
    join trajets_instances ti on ti.id = r.trajet_instance_id
    join trajets t on t.id = ti.trajet_id
    where r.id::text = p_reservation_id
      and (r.passager_id = auth.uid() or t.conducteur_id = auth.uid())
  );
$$;

revoke all on function public.participe_reservation(text) from public, anon;
grant execute on function public.participe_reservation(text) to authenticated, service_role;

-- 2. Realtime : canaux privés messages-, dashboard-sound-, places- -----------

do $realtime$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'v53 : realtime.messages absente, politiques de canal privé non posées';
    return;
  end if;

  execute 'drop policy if exists "chat reservation : jonction passager et conducteur" on realtime.messages';
  execute $p$
    create policy "chat reservation : jonction passager et conducteur"
      on realtime.messages
      for select
      to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and realtime.topic() like 'messages-%'
        and public.participe_reservation(substr(realtime.topic(), length('messages-') + 1))
      )
  $p$;

  execute 'drop policy if exists "sons tableau de bord : jonction de son propre canal" on realtime.messages';
  execute $p$
    create policy "sons tableau de bord : jonction de son propre canal"
      on realtime.messages
      for select
      to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and realtime.topic() = 'dashboard-sound-' || auth.uid()::text
      )
  $p$;

  execute 'drop policy if exists "places restantes : jonction membres valides" on realtime.messages';
  execute $p$
    create policy "places restantes : jonction membres valides"
      on realtime.messages
      for select
      to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and realtime.topic() like 'places-%'
        and public.compte_valide()
      )
  $p$;
end
$realtime$;
