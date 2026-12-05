import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid, parseHeure, statutHttpErreurRpc } from "@/lib/annulation";
import { notifierAutrePartie } from "@/lib/annulation-notify";

/**
 * Le conducteur change l'heure de départ de son trajet. La RPC v51 relit
 * l'ancienne heure en base, met à jour, et dépose un message in-app aux
 * passagers pending/accepted des dates futures ; on leur envoie ensuite
 * e-mail + push. Aucun envoi si l'heure n'a pas changé.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

  const body = (await req.json().catch(() => ({}))) as { heure?: unknown };
  const heure = parseHeure(body.heure);
  if (!heure) {
    return NextResponse.json({ error: "heure_invalide" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("modifier_horaire_trajet", {
    p_trajet_id: id,
    p_heure: heure,
  });
  if (error) {
    const { code, status } = statutHttpErreurRpc(error.message);
    if (status === 500) console.error("[trajets/horaire] rpc", error);
    return NextResponse.json({ error: code }, { status });
  }

  const rows = data ?? [];
  const ids = rows.map((r) => r.reservation_id);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  const notif = await notifierAutrePartie("horaire_modifie", ids, {
    appUrl,
    ancienneHeure: rows[0]?.ancienne_heure,
  }).catch((e) => {
    console.warn("[trajets/horaire] notification", e);
    return null;
  });

  return NextResponse.json({ ok: true, prevenus: ids.length, notifies: notif?.envoyes ?? 0 });
}
