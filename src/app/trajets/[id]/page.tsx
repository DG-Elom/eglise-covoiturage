import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { TrajetIntrouvable } from "@/components/trajet-introuvable";

/**
 * /trajets/[id] (lien « Voir ce trajet » de la carte, anciens liens) :
 * le conducteur arrive sur l'édition de son trajet ; sinon un message clair
 * plutôt qu'une page 404 muette (B23). Les passagers réservent depuis la
 * recherche.
 */
export default async function TrajetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: trajet } = await supabase
    .from("trajets")
    .select("id, conducteur_id, actif")
    .eq("id", id)
    .maybeSingle();

  if (trajet && trajet.conducteur_id === user.id && trajet.actif !== false) {
    redirect(`/trajets/${trajet.id}/edit`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("prenom, nom, photo_url, is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  return (
    <>
      <AppHeader
        title="Trajet"
        back={{ href: "/dashboard" }}
        user={{
          prenom: profile.prenom,
          nom: profile.nom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        <TrajetIntrouvable />
      </main>
    </>
  );
}
