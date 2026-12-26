-- v54 (ex-v45, jamais fusionnée) : alerte Supabase du 01/12/2026 « RLS désactivée » sur public.spatial_ref_sys.
-- Table système de PostGIS (définitions de projections EPSG, aucune donnée de l app),
-- propriétaire supabase_admin : le rôle postgres ne peut pas y activer la RLS.
-- Le risque réel : anon et authenticated pouvaient écrire, vider ou supprimer la table,
-- ce qui casserait PostGIS. On les remet en lecture seule (la lecture reste nécessaire).
revoke insert, update, delete, truncate, references, trigger
  on table public.spatial_ref_sys from anon, authenticated;

-- Retour arrière :
-- grant insert, update, delete, truncate, references, trigger
--   on table public.spatial_ref_sys to anon, authenticated;

-- Contrôle après application (lecture seule) :
--   1) droits restants : seul SELECT doit apparaître pour anon et authenticated
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'spatial_ref_sys' and grantee in ('anon', 'authenticated');
--   2) autres tables de public sans RLS : aucune ligne attendue
-- select relname from pg_class where relnamespace = 'public'::regnamespace
--   and relkind = 'r' and not relrowsecurity and relname <> 'spatial_ref_sys';
