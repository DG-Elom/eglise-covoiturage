import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid, parseMotif, statutHttpErreurRpc } from "@/lib/annulation";
import { notifierAutrePartie } from "@/lib/annulation-notify";
import { alerterPlaceLiberee } from "@/lib/demandes-notify";

export const maxDuration = 60;

/**
 * Le passager annule sa réservation (motif facultatif). La RPC v51 vérifie
 * que l'appelant est bien le passager, libère la place (statut cancelled),
 * enregistre le motif et dépose un message in-app au conducteur ; on envoie
 * ensuite e-mail + push au conducteur, puis on lui signale qui attend encore
 * une place ce jour-là.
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

  const body = (await req.json().catch(() => ({}))) as { motif?: unknown; detail?: unknown };
  const parsed = parseMotif("passager", body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("annuler_reservation_passager", {
    p_reservation_id: id,
    p_motif: parsed.value.motif,
    p_detail: parsed.value.detail,
  });
  if (error) {
    const { code, status } = statutHttpErreurRpc(error.message);
    if (status === 500) console.error("[reservations/cancel] rpc", error);
    return NextResponse.json({ error: code }, { status });
  }

  const ids = (data ?? []).map((r) => r.reservation_id);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  const notif = await notifierAutrePartie("annule_par_passager", ids, { appUrl }).catch((e) => {
    console.warn("[reservations/cancel] notification", e);
    return null;
  });

  after(() =>
    alerterPlaceLiberee(ids, { appUrl }).catch((e) =>
      console.error("[reservations/cancel] place libérée", e),
    ),
  );

  return NextResponse.json({ ok: true, annulees: ids.length, notifies: notif?.envoyes ?? 0 });
}
