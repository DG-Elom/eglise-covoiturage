import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Le passager annule sa demande. Elle passe « annulee » au lieu de disparaître :
 * l'admin garde une vue juste de ce qui a été demandé.
 */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { error } = await supabase
    .from("demandes_passager")
    .update({ statut: "annulee" })
    .eq("id", id)
    .eq("passager_id", user.id)
    .eq("statut", "active");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
