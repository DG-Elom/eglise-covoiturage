import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { lirePoint } from "@/lib/geo-point";

export const runtime = "nodejs";

type DemandeRow = {
  id: string;
  passager_id: string;
  culte_id: string;
  date: string;
  sens: "aller" | "retour";
  pickup_position: unknown;
};

/**
 * Trajets avec une place pour cette demande, le jour demandé. Même source que
 * la recherche (RPC trajets_compatibles) : places restantes réelles, date
 * exacte, conducteurs suspendus exclus.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  // Lecture de la demande (RLS : owner ou admin). Si invisible -> 404.
  const { data: demande, error: demandeErr } = await supabase
    .from("demandes_passager")
    .select("id, passager_id, culte_id, date, sens, pickup_position")
    .eq("id", id)
    .maybeSingle();

  if (demandeErr) {
    return NextResponse.json({ error: "Erreur de chargement" }, { status: 500 });
  }
  if (!demande) {
    return NextResponse.json({ error: "Demande introuvable" }, { status: 404 });
  }

  const d = demande as DemandeRow;

  // Garde explicite : propriétaire de la demande OU admin.
  if (d.passager_id !== user.id) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile?.is_admin) {
      return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    }
  }

  const pickup = lirePoint(d.pickup_position);
  if (!pickup) {
    return NextResponse.json({ suggestions: [] });
  }

  const { data: trajets, error: trajetsErr } = await supabase.rpc("trajets_compatibles", {
    p_passager_lat: pickup.lat,
    p_passager_lng: pickup.lng,
    p_culte_id: d.culte_id,
    p_sens: d.sens,
    p_date: d.date,
  });
  if (trajetsErr) {
    return NextResponse.json({ error: "Erreur de chargement" }, { status: 500 });
  }

  const suggestions = (trajets ?? [])
    .filter((t) => t.conducteur_id !== d.passager_id)
    .slice(0, 3)
    .map((t) => ({
      trajet_id: t.trajet_id,
      detour_km: t.detour_km,
      depart_adresse: t.depart_adresse,
      heure_depart: t.heure_depart,
      places_restantes: t.places_restantes,
      conducteur_prenom: t.conducteur_prenom,
      // Infos pour démarrer une réservation depuis le parcours existant.
      culte_id: d.culte_id,
      date: d.date,
      demande_sens: d.sens,
    }));

  return NextResponse.json({ suggestions });
}
