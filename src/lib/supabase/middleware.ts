import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/types";
import { redirectionStatutCompte } from "@/lib/compte-statut";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey || url.includes("xxx")) {
    return response;
  }

  const supabase = createServerClient<Database>(
    url,
    anonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const target = request.nextUrl.clone();
  const isAuthRoute =
    target.pathname.startsWith("/login") || target.pathname.startsWith("/auth");
  const isOnboarding = target.pathname.startsWith("/onboarding");
  const isPublicRoute =
    target.pathname === "/" ||
    isAuthRoute ||
    target.pathname.startsWith("/lancement") ||
    target.pathname.startsWith("/legal") ||
    target.pathname.startsWith("/track/") ||
    target.pathname.startsWith("/api/track/position/") ||
    target.pathname.startsWith("/api/internal/") ||
    target.pathname.startsWith("/u/");

  if (!user && !isPublicRoute) {
    target.pathname = "/login";
    return NextResponse.redirect(target);
  }

  if (user && isAuthRoute && target.pathname !== "/auth/callback") {
    target.pathname = "/dashboard";
    return NextResponse.redirect(target);
  }

  if (user && !isPublicRoute && !isOnboarding) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, statut_compte, is_admin")
      .eq("id", user.id)
      .maybeSingle();

    // Erreur de lecture (ex. code déployé avant la migration v48) : ne pas
    // confondre avec « pas de profil », sinon tout le monde part en onboarding.
    // La RLS reste la garde des données.
    if (profileError) {
      console.error("[middleware] lecture profil", profileError.message);
      return response;
    }

    if (!profile) {
      target.pathname = "/onboarding";
      return NextResponse.redirect(target);
    }

    // Compte pas encore validé par un admin → écran d'attente (la RLS bloque
    // de toute façon les données ; ceci évite des pages vides).
    const destination = redirectionStatutCompte(
      target.pathname,
      profile.statut_compte,
      profile.is_admin,
    );
    if (destination) {
      target.pathname = destination;
      target.search = "";
      return NextResponse.redirect(target);
    }
  }

  return response;
}
