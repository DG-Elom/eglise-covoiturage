import { NextResponse, after, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid, statutHttpErreurRpc } from "@/lib/annulation";
import { notifierPlacement } from "@/lib/placement-notify";

export const maxDuration = 60;

/**
 * Attribue une demande passager à une date de trajet (RPC v55, qui porte
 * toutes les vérifications). Le conducteur du trajet prend le passager tout de
 * suite ; un admin propose, et le conducteur accepte ou refuse.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const corps = (await req.json().catch(() => ({}))) as { trajet_instance_id?: unknown } | null;
  if (!isUuid(id) || !isUuid(corps?.trajet_instance_id)) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("placer_passager", {
    p_demande_id: id,
    p_trajet_instance_id: corps.trajet_instance_id,
  });
  const placement = data?.[0];
  if (error || !placement) {
    const { code, status } = statutHttpErreurRpc(error?.message);
    if (status === 500) console.error("[demandes/placer] rpc", error);
    return NextResponse.json({ error: code }, { status });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  after(() =>
    notifierPlacement(placement.reservation_id, {
      appUrl,
      conducteursLiberes: placement.conducteurs_liberes ?? [],
    }).catch((e) => console.error("[demandes/placer] envois", e)),
  );

  return NextResponse.json({
    ok: true,
    reservation_id: placement.reservation_id,
    statut: placement.nouveau_statut,
  });
}
