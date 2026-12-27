import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prevenirConducteurs } from "@/lib/demandes-notify";
import { createRateLimiter } from "@/lib/rate-limit";
import { parseDemande } from "./_logic";

// Laisse aux alertes le temps de partir après la réponse (after).
export const maxDuration = 60;

const limiter = createRateLimiter({ max: 20, windowMs: 60 * 60 * 1000 });

/**
 * Un passager sans place publie sa demande. Une seule demande active par
 * culte + date + sens (v55) : la republier met à jour l'adresse et la note,
 * sans prévenir les conducteurs une seconde fois.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const corps = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseDemande(corps ?? {});
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  if (!limiter(user.id)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const { culte_id, date, sens, pickup_adresse, pickup_lat, pickup_lng, notes } = parsed.value;

  const { data: dejaPlace } = await supabase
    .from("reservations")
    .select("id, trajets_instances!inner ( date, trajets!inner ( culte_id ) )")
    .eq("passager_id", user.id)
    .eq("sens", sens)
    .eq("statut", "accepted")
    .eq("trajets_instances.date", date)
    .eq("trajets_instances.trajets.culte_id", culte_id)
    .limit(1);
  if (dejaPlace && dejaPlace.length > 0) {
    return NextResponse.json({ error: "deja_une_place" }, { status: 409 });
  }

  const contenu = {
    pickup_adresse,
    pickup_position: `POINT(${pickup_lng} ${pickup_lat})`,
    notes,
  };
  const { data, error } = await supabase
    .from("demandes_passager")
    .insert({ passager_id: user.id, culte_id, date, sens, ...contenu })
    .select("id")
    .single();

  if (error?.code === "23505") {
    const { data: existante, error: majErr } = await supabase
      .from("demandes_passager")
      .update(contenu)
      .eq("passager_id", user.id)
      .eq("culte_id", culte_id)
      .eq("date", date)
      .eq("sens", sens)
      .eq("statut", "active")
      .select("id")
      .maybeSingle();
    if (majErr || !existante) {
      return NextResponse.json({ error: "update_failed" }, { status: 500 });
    }
    return NextResponse.json({ id: existante.id, dejaPubliee: true });
  }
  if (error || !data) {
    return NextResponse.json({ error: error?.message ?? "insert_failed" }, { status: 500 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  after(() =>
    prevenirConducteurs([data.id], { appUrl, prevenirAdmins: true }).catch((e) =>
      console.error("[demandes] alertes", e),
    ),
  );

  return NextResponse.json({ id: data.id, dejaPubliee: false });
}
