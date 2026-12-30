import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid, parseInstanceIds, parseMotif, statutHttpErreurRpc } from "@/lib/annulation";
import { notifierAutrePartie } from "@/lib/annulation-notify";
import { alerterDemandesRouvertes } from "@/lib/demandes-notify";

export const maxDuration = 60;

/**
 * Le conducteur annule des dates de son trajet (instanceIds) ou tout le trajet
 * (instanceIds absent : dates futures annulées + trajet désactivé). Motif
 * obligatoire. Les RPC v51 vérifient la propriété, annulent atomiquement,
 * enregistrent le motif et déposent un message in-app à chaque passager ;
 * on envoie ensuite e-mail + push aux passagers concernés. Ceux qui avaient
 * publié une demande cherchent de nouveau (v55) : les autres conducteurs sont
 * prévenus.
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

  const body = (await req.json().catch(() => ({}))) as {
    motif?: unknown;
    detail?: unknown;
    instanceIds?: unknown;
  };
  const motif = parseMotif("conducteur", body);
  if (!motif.ok) {
    return NextResponse.json({ error: motif.error }, { status: 400 });
  }
  const instances = parseInstanceIds(body.instanceIds);
  if (!instances.ok) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  // parseMotif("conducteur") garantit un motif non nul.
  const pMotif = motif.value.motif as string;

  let rows: { reservation_id: string }[] | null;
  let rpcError: { message: string } | null;
  if (instances.value) {
    // Les instances doivent appartenir à CE trajet (la RPC vérifie le conducteur).
    const { data: inst, error: instErr } = await supabase
      .from("trajets_instances")
      .select("id")
      .eq("trajet_id", id)
      .in("id", instances.value);
    if (instErr) {
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
    if ((inst ?? []).length !== instances.value.length) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    const res = await supabase.rpc("annuler_dates_conducteur", {
      p_instance_ids: instances.value,
      p_motif: pMotif,
      p_detail: motif.value.detail,
    });
    rows = res.data;
    rpcError = res.error;
  } else {
    const res = await supabase.rpc("annuler_trajet_conducteur", {
      p_trajet_id: id,
      p_motif: pMotif,
      p_detail: motif.value.detail,
    });
    rows = res.data;
    rpcError = res.error;
  }

  if (rpcError) {
    const { code, status } = statutHttpErreurRpc(rpcError.message);
    if (status === 500) console.error("[trajets/cancel] rpc", rpcError);
    return NextResponse.json({ error: code }, { status });
  }

  const ids = (rows ?? []).map((r) => r.reservation_id);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  const notif = await notifierAutrePartie("annule_par_conducteur", ids, { appUrl }).catch((e) => {
    console.warn("[trajets/cancel] notification", e);
    return null;
  });

  after(() =>
    alerterDemandesRouvertes(ids, { appUrl }).catch((e) =>
      console.error("[trajets/cancel] demandes rouvertes", e),
    ),
  );

  return NextResponse.json({ ok: true, annulees: ids.length, notifies: notif?.envoyes ?? 0 });
}
