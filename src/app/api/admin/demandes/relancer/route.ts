import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { aujourdhuiParis, isUuid } from "@/lib/annulation";
import { prevenirConducteurs } from "@/lib/demandes-notify";

export const maxDuration = 60;

/** Une même demande n'est pas relancée deux fois dans l'heure. */
const DELAI_RELANCE_MS = 60 * 60 * 1000;

/**
 * Admin : prévient de nouveau les conducteurs. `demandeIds` absent = toutes
 * les demandes à placer. On attend l'envoi pour dire combien de conducteurs
 * ont vraiment été joints.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data: profil } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profil?.is_admin) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const corps = (await req.json().catch(() => ({}))) as { demandeIds?: unknown } | null;
  const demandeIds = corps?.demandeIds;
  if (
    demandeIds !== undefined &&
    (!Array.isArray(demandeIds) || demandeIds.length === 0 || !demandeIds.every(isUuid))
  ) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  let requete = supabase
    .from("demandes_passager")
    .select("id")
    .eq("statut", "active")
    .gte("date", aujourdhuiParis())
    .limit(500);
  if (demandeIds) requete = requete.in("id", demandeIds as string[]);
  const { data: demandes, error } = await requete;
  if (error) {
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  const ids = (demandes ?? []).map((d) => d.id);
  if (ids.length === 0) {
    return NextResponse.json({ error: "demande_indisponible" }, { status: 409 });
  }

  const { data: recentes } = await supabase
    .from("demandes_notifications")
    .select("demande_id")
    .in("demande_id", ids)
    .gte("dernier_envoi_le", new Date(Date.now() - DELAI_RELANCE_MS).toISOString());
  const tropTot = new Set((recentes ?? []).map((r) => r.demande_id));
  const aRelancer = ids.filter((id) => !tropTot.has(id));
  if (aRelancer.length === 0) {
    return NextResponse.json({ error: "relance_recente" }, { status: 429 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  const bilan = await prevenirConducteurs(aRelancer, { appUrl });
  return NextResponse.json({ ok: true, ...bilan });
}
