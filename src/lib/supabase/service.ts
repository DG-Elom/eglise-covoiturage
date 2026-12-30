import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * Client service_role (hors RLS), réservé au serveur. Null si la clé manque :
 * l'appelant ignore alors l'envoi au lieu d'échouer.
 *
 * Attention : `profiles_public` rend 0 ligne à ce client (la vue exige un
 * utilisateur connecté). Lire `profiles` et ne montrer à un tiers que le
 * prénom et l'initiale (`identitePublique`).
 */
export function creerClientService(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
