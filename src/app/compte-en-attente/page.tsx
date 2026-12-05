import { redirect } from "next/navigation";
import { Bell, HandHeart, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { compteEstValide } from "@/lib/compte-statut";
import { LogoutButton } from "@/app/dashboard/logout-button";
import { Card } from "@/components/ui";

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

  const etapes = [
    {
      icone: ShieldCheck,
      titre: "Un responsable vérifie ton inscription",
      texte: "C'est ce qui protège les membres de l'église. En général, ça prend peu de temps.",
    },
    {
      icone: Bell,
      titre: "Ensuite, tu as accès à tout",
      texte: "Reconnecte-toi : tu verras les trajets vers le culte et tu pourras réserver ou proposer une place.",
    },
    {
      icone: HandHeart,
      titre: "Ça traîne un peu ?",
      texte: "Parles-en à un responsable du covoiturage à la fin du culte.",
    },
  ];

  return (
    <main className="flex min-h-dvh items-center justify-center bg-creme px-5 py-10 dark:bg-slate-950">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div
            className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-or-100 text-or-texte dark:bg-slate-800 dark:text-or"
            aria-hidden="true"
          >
            <HandHeart className="size-8" strokeWidth={2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">
            Merci {profile.prenom}, bienvenue !
          </h1>
          <p className="mt-2 text-base text-ardoise-pale dark:text-slate-400">
            Ton inscription est bien enregistrée. Ton compte est en attente de validation.
          </p>
        </div>

        <Card className="p-5">
          <h2 className="text-base font-semibold text-ardoise dark:text-slate-100">Ce qui se passe maintenant</h2>
          <ol className="mt-4 space-y-4">
            {etapes.map(({ icone: Icone, titre, texte }) => (
              <li key={titre} className="flex gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emeraude-50 text-emeraude-700 dark:bg-emeraude-900/30 dark:text-emeraude-400"
                  aria-hidden="true"
                >
                  <Icone className="size-5" strokeWidth={2} />
                </span>
                <div>
                  <p className="text-base font-semibold text-ardoise dark:text-slate-100">{titre}</p>
                  <p className="text-base text-ardoise-doux dark:text-slate-300">{texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <div className="flex justify-center">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
