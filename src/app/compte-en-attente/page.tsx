import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { compteEstValide } from "@/lib/compte-statut";
import { LogoutButton } from "@/app/dashboard/logout-button";

/**
 * Écran affiché tant qu'un admin n'a pas validé le compte (v48, audit B4).
 * Le middleware y redirige les comptes `en_attente` ; la RLS bloque de toute
 * façon l'accès aux trajets, réservations et profils des autres membres.
 */
export default async function CompteEnAttentePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("prenom, statut_compte, is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");
  if (compteEstValide(profile.statut_compte, profile.is_admin)) redirect("/dashboard");

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <Clock className="size-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          Compte en attente de validation
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          Merci {profile.prenom} ! Ton inscription est bien enregistrée. Pour protéger
          les membres de l&apos;église, un responsable doit valider ton compte avant que
          tu puisses voir les trajets et réserver.
        </p>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Tu pourras te reconnecter dès que c&apos;est fait. Si l&apos;attente se prolonge,
          parles-en à un responsable du covoiturage.
        </p>
        <div className="mt-6 flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
