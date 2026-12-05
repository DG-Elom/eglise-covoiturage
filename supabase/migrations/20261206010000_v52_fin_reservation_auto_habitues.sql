-- v52 : plus de réservation automatique des habitués.
--
-- Règle voulue : chaque occurrence d'un trajet récurrent s'ouvre à tous,
-- premier arrivé premier servi ; aucune place n'est réservée d'office.
--
-- Avant : l'option « Recevoir auto chaque semaine » créait une ligne dans
-- subscriptions ; à chaque nouvelle instance de trajet, le trigger
-- trg_subscription_autores (AFTER INSERT ON trajets_instances) appelait
-- apply_subscription_to_instance, qui insérait d'office une réservation
-- 'pending' pour chaque abonné, avant que les autres passagers ne voient
-- l'occurrence.
--
-- Correctif :
--   1. Suppression du trigger et de sa fonction : plus aucune réservation
--      n'est créée à la création d'une instance.
--   2. Suppression de apply_subscription_to_instance : SECURITY DEFINER avec
--      GRANT à anon/authenticated, elle restait appelable en RPC et
--      permettait de rejouer la réservation d'office.
--   3. Plus d'écriture côté client dans subscriptions (INSERT/UPDATE révoqués
--      pour anon et authenticated) ; l'UI et la route /api/subscriptions sont
--      retirées dans le même commit.
--
-- Données : AUCUNE suppression ni modification. La table subscriptions, ses
-- lignes (historique des abonnements) et ses politiques restent en place,
-- simplement inertes. Les réservations déjà créées par l'ancien mécanisme
-- ne sont pas touchées (indiscernables d'une demande manuelle, et une
-- annulation déclencherait des notifications).
--
-- Réservation manuelle : inchangée, chaque passager réserve lui-même chaque
-- occurrence (POST /api/reservations).

drop trigger if exists trg_subscription_autores on public.trajets_instances;

drop function if exists public.trg_fn_subscription_autores();

drop function if exists public.apply_subscription_to_instance(uuid, uuid);

revoke insert, update on table public.subscriptions from anon, authenticated;
