import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis, isUuid } from "@/lib/annulation";
import { chargerDemandesOuvertes } from "@/lib/demandes-ouvertes";
import { lirePoint } from "@/lib/geo-point";
import { placesRestantes, type Offre, type SensTrajet } from "@/lib/placement";

/** Le conducteur : qui attend une place sur les dates de ce trajet ? */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data: trajet } = await supabase
    .from("trajets")
    .select(
      `id, culte_id, sens, places_total, heure_depart, depart_position,
       trajets_instances ( id, date, annule_par_conducteur, reservations ( statut ) )`,
    )
    .eq("id", id)
    .eq("conducteur_id", user.id)
    .eq("actif", true)
    .maybeSingle();
  if (!trajet) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const t = trajet as unknown as {
    culte_id: string;
    sens: SensTrajet;
    places_total: number;
    heure_depart: string;
    depart_position: unknown;
    trajets_instances: Array<{
      id: string;
      date: string;
      annule_par_conducteur: boolean;
      reservations: Array<{ statut: string }>;
    }>;
  };
  const aujourdhui = aujourdhuiParis();
  const offres: Offre[] = t.trajets_instances
    .filter((i) => !i.annule_par_conducteur && i.date >= aujourdhui)
    .map((i) => ({
      trajet_instance_id: i.id,
      conducteur_id: user.id,
      culte_id: t.culte_id,
      date: i.date,
      sens: t.sens,
      heure_depart: t.heure_depart,
      places_restantes: placesRestantes(t.places_total, i.reservations ?? []),
      position: lirePoint(t.depart_position),
    }));

  const demandes = await chargerDemandesOuvertes(supabase, user.id, offres);
  return NextResponse.json({
    demandes: demandes.filter((d) => d.possibilite.type === "place"),
  });
}
