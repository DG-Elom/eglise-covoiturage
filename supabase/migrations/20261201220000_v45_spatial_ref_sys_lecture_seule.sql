-- v45 : alerte Supabase du 01/12/2026 « RLS désactivée » sur public.spatial_ref_sys.
-- Table système de PostGIS (définitions de projections EPSG, aucune donnée de l app),
-- propriétaire supabase_admin : le rôle postgres ne peut pas y activer la RLS.
-- Le risque réel : anon et authenticated pouvaient écrire, vider ou supprimer la table,
-- ce qui casserait PostGIS. On les remet en lecture seule (la lecture reste nécessaire).
revoke insert, update, delete, truncate, references, trigger
  on table public.spatial_ref_sys from anon, authenticated;

-- Retour arrière :
-- grant insert, update, delete, truncate, references, trigger
--   on table public.spatial_ref_sys to anon, authenticated;
