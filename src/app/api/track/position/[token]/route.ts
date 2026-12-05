import { NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { verifyTrackToken } from "@/lib/track-token";

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/**
 * Position du conducteur pour le lien de partage /track/<token>.
 *
 * Le visiteur du lien n'est pas connecté : track_positions n'est plus lisible
 * en anonyme (migration v49). La route vérifie donc elle-même le droit d'accès
 * — jeton signé non expiré, réservation du passager du jeton toujours
 * 'accepted' — puis lit la position en service_role. Elle ne renvoie que la
 * position et le prénom du conducteur.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;

  const claims = await verifyTrackToken(token);
  if (!claims) return jsonError("invalid_or_expired_token", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return jsonError("service_unavailable", 503);

  const admin = createServiceClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: reservation, error: resError } = await admin
    .from("reservations")
    .select(
      `trajet_instance_id, passager_id, statut,
       trajets_instances!inner (
         trajets!inner (
           profiles!trajets_conducteur_id_fkey (
             prenom
           )
         )
       )`,
    )
    .eq("id", claims.reservationId)
    .maybeSingle();

  if (resError || !reservation) return jsonError("reservation_not_found", 404);

  // Le lien ne vaut que pour le passager qui l'a émis et tant que sa
  // réservation reste acceptée (annulation ou refus = lien coupé).
  if (
    reservation.passager_id !== claims.passagerId ||
    reservation.statut !== "accepted"
  ) {
    return jsonError("reservation_not_accepted", 403);
  }

  const inst = Array.isArray(reservation.trajets_instances)
    ? reservation.trajets_instances[0]
    : reservation.trajets_instances;

  const trajetData = inst
    ? Array.isArray((inst as { trajets: unknown }).trajets)
      ? (inst as { trajets: unknown[] }).trajets[0]
      : (inst as { trajets: unknown }).trajets
    : null;

  const trajet = trajetData as {
    profiles: { prenom: string } | { prenom: string }[] | null;
  } | null;

  const profilesRaw = trajet?.profiles ?? null;
  const profile = Array.isArray(profilesRaw) ? profilesRaw[0] : profilesRaw;
  const conducteurPrenom = profile?.prenom ?? "Conducteur";

  const { data: posRow } = await admin
    .from("track_positions")
    .select("lat, lng, updated_at")
    .eq("trajet_instance_id", reservation.trajet_instance_id)
    .maybeSingle();

  if (!posRow) return jsonError("position_not_available", 404);

  return NextResponse.json(
    {
      lat: posRow.lat,
      lng: posRow.lng,
      updatedAt: posRow.updated_at,
      conducteurPrenom,
      etaMinutes: null,
    },
    { headers: NO_STORE },
  );
}
