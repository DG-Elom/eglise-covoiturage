import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { pickTopAlternatives, isInstanceFullError, type TrajetAlternative } from "@/lib/capacity";
import type { Database } from "@/lib/supabase/types";
import { excludeOwnTrips, isOwnTrip, isOwnTripError } from "@/lib/own-trip";

type Body = {
  trajet_instance_id: string;
  sens: "aller" | "retour";
  pickup_adresse: string;
  pickup_lat: number;
  pickup_lng: number;
  passager_lat?: number;
  passager_lng?: number;
  culte_id?: string;
  date?: string;
};

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as Body;
  const {
    trajet_instance_id,
    sens,
    pickup_adresse,
    pickup_lat,
    pickup_lng,
    passager_lat,
    passager_lng,
    culte_id,
    date,
  } = body;

  if (
    !trajet_instance_id ||
    !sens ||
    !pickup_adresse ||
    typeof pickup_lat !== "number" ||
    typeof pickup_lng !== "number"
  ) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  // Un conducteur ne réserve pas sur son propre trajet. Vérifié avant la
  // capacité (sinon un trajet plein répondrait instance_full + alternatives).
  // Si la RLS masque l'instance, le trigger v50 (own_trip) reste la garde.
  const { data: instance } = await supabase
    .from("trajets_instances")
    .select("trajets!inner ( conducteur_id )")
    .eq("id", trajet_instance_id)
    .maybeSingle();
  const conducteurId = (
    instance as unknown as { trajets: { conducteur_id: string } | null } | null
  )?.trajets?.conducteur_id;
  if (isOwnTrip(conducteurId, user.id)) {
    return ownTripResponse();
  }

  // Vérifie la capacité avant l'insert (optimistic check — le trigger BEFORE INSERT re-vérifie)
  // instance_places_restantes est définie en v29, pas encore dans les types générés → unknown
  const { data: remaining, error: rpcError } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: Record<string, string>,
    ) => Promise<{ data: number | null; error: { message: string } | null }>
  )("instance_places_restantes", { p_instance_id: trajet_instance_id });

  if (rpcError) {
    console.error("[reservations] places_restantes RPC failed:", {
      trajet_instance_id,
      rpcError,
    });
    return NextResponse.json({ error: rpcError.message }, { status: 500 });
  }

  if (remaining !== null && remaining <= 0) {
    return buildInstanceFullResponse(
      supabase,
      user.id,
      passager_lat,
      passager_lng,
      culte_id,
      sens,
      date,
    );
  }

  // Re-demande : la contrainte UNIQUE(passager_id, trajet_instance_id, sens)
  // empeche un INSERT si l'utilisateur a deja une reservation sur ce trajet/sens.
  // On lit l'existante : refused/cancelled => on la remet en pending (re-demande
  // autorisee), pending/accepted/completed => on renvoie un message clair.
  const { data: existing, error: existingErr } = await supabase
    .from("reservations")
    .select("id, statut")
    .eq("passager_id", user.id)
    .eq("trajet_instance_id", trajet_instance_id)
    .eq("sens", sens)
    .maybeSingle();

  if (existingErr) {
    console.error("[reservations] lookup existing failed:", {
      passager_id: user.id,
      trajet_instance_id,
      sens,
      existingErr,
    });
    return NextResponse.json({ error: existingErr.message }, { status: 500 });
  }

  if (existing) {
    if (existing.statut === "pending" || existing.statut === "accepted") {
      return NextResponse.json(
        {
          error: "already_requested",
          message:
            existing.statut === "accepted"
              ? "Tu as déjà une réservation acceptée pour ce trajet."
              : "Tu as déjà une demande en attente pour ce trajet.",
          id: existing.id,
        },
        { status: 409 },
      );
    }
    // completed / no_show = course terminée : pas de re-demande possible.
    // (Cohérent avec le trigger v41 qui interdit toute sortie d'un état terminal.)
    if (existing.statut === "completed" || existing.statut === "no_show") {
      return NextResponse.json(
        {
          error: "course_terminee",
          message: "Cette course est déjà terminée, elle ne peut pas être redemandée.",
          id: existing.id,
        },
        { status: 409 },
      );
    }
    // refused / cancelled => on reset en pending
    // IMPORTANT : le trigger BEFORE INSERT (check_instance_capacity) ne se
    // declenche pas sur un UPDATE. Sans ce check explicite, une re-demande
    // pourrait ramener une reservation en pending alors que l'instance est
    // deja pleine d'autres reservations actives => conducteur recevrait des
    // demandes en surnombre.
    if (remaining !== null && remaining <= 0) {
      return buildInstanceFullResponse(
        supabase,
        user.id,
        passager_lat,
        passager_lng,
        culte_id,
        sens,
        date,
      );
    }
    const { data: updated, error: updateErr } = await supabase
      .from("reservations")
      .update({
        statut: "pending",
        pickup_adresse,
        pickup_position: `POINT(${pickup_lng} ${pickup_lat})`,
        motif_refus: null,
        traitee_le: null,
        cancelled_le: null,
        demande_le: new Date().toISOString(),
      } as never)
      .eq("id", existing.id)
      .select("id")
      .single();

    if (updateErr) {
      if (isOwnTripError(updateErr)) return ownTripResponse();
      if (isInstanceFullError(updateErr)) {
        return buildInstanceFullResponse(
          supabase,
          user.id,
          passager_lat,
          passager_lng,
          culte_id,
          sens,
          date,
        );
      }
      console.error("[reservations] re-request UPDATE failed:", {
        existing_id: existing.id,
        previous_statut: existing.statut,
        updateErr,
      });
      return NextResponse.json({ error: updateErr.message }, { status: 500 });
    }
    if (!updated) {
      console.error("[reservations] re-request UPDATE returned no row:", {
        existing_id: existing.id,
      });
      return NextResponse.json({ error: "update_failed" }, { status: 500 });
    }
    return NextResponse.json({ id: updated.id, resubmitted: true });
  }

  // Insert — le trigger BEFORE INSERT sécurise la race condition
  const { data, error } = await supabase
    .from("reservations")
    .insert({
      passager_id: user.id,
      trajet_instance_id,
      sens,
      pickup_adresse,
      pickup_position: `POINT(${pickup_lng} ${pickup_lat})`,
    })
    .select("id")
    .single();

  if (error) {
    if (isOwnTripError(error)) return ownTripResponse();
    if (isInstanceFullError(error)) {
      return buildInstanceFullResponse(
        supabase,
        user.id,
        passager_lat,
        passager_lng,
        culte_id,
        sens,
        date,
      );
    }
    console.error("[reservations] INSERT failed:", {
      passager_id: user.id,
      trajet_instance_id,
      sens,
      error,
    });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    console.error("[reservations] INSERT returned no row:", {
      passager_id: user.id,
      trajet_instance_id,
    });
    return NextResponse.json({ error: "insert_failed" }, { status: 500 });
  }

  return NextResponse.json({ id: data.id });
}

function ownTripResponse(): NextResponse {
  return NextResponse.json(
    {
      error: "own_trip",
      message: "C'est ton trajet : tu ne peux pas y réserver de place.",
    },
    { status: 403 },
  );
}

async function buildInstanceFullResponse(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  passager_lat: number | undefined,
  passager_lng: number | undefined,
  culte_id: string | undefined,
  sens: string,
  date: string | undefined,
): Promise<NextResponse> {
  let alternatives: TrajetAlternative[] = [];

  if (
    passager_lat !== undefined &&
    passager_lng !== undefined &&
    culte_id &&
    date
  ) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && serviceKey) {
      const admin = createAdminClient<Database>(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: candidates } = await admin.rpc("trajets_compatibles", {
        p_passager_lat: passager_lat,
        p_passager_lng: passager_lng,
        p_culte_id: culte_id,
        p_sens: sens as "aller" | "retour",
        p_date: date,
      });
      if (candidates) {
        // Appel en service_role : auth.uid() est nul côté SQL, les trajets du
        // demandeur sont donc retirés ici.
        alternatives = pickTopAlternatives(
          excludeOwnTrips(
            (candidates as TrajetAlternative[]).filter(
              (c) => c.trajet_instance_id !== undefined,
            ),
            userId,
          ),
        );
      }
    }
  }

  return NextResponse.json(
    { error: "instance_full", alternatives },
    { status: 409 },
  );
}
