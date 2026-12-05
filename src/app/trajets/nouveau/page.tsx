import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { NouveauTrajetForm } from "./form";
import { profilAVoiture } from "@/lib/onboarding";

export default async function NouveauTrajetPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, prenom, nom, photo_url, is_admin, voiture_modele")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) redirect("/onboarding");
  if (profile.role === "passager") {
    redirect("/dashboard?error=role");
  }

  const { data: cultes } = await supabase
    .from("cultes")
    .select(
      "id, libelle, jour_semaine, jours_semaine, date_debut, date_fin, heure, destination_adresse, destination_position",
    )
    .eq("actif", true)
    .order("heure");

  // Position de l'église (ICC Metz). Source : table eglise. Fallback hardcodé.
  const eglisePos = { lat: 49.146943, lng: 6.175955 };

  // Départ proposé : le lieu « Maison » enregistré, s'il existe.
  const { data: lieux } = await supabase
    .from("saved_places")
    .select("id, label, icon, adresse, lat, lng")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  const domicile = ((lieux ?? []) as unknown as Array<{
    id: string;
    label: string;
    icon: string | null;
    adresse: string;
    lat: number | null;
    lng: number | null;
  }>).find((l) => l.icon === "home" || /maison|domicile/i.test(l.label));
  const departInitial = domicile
    ? {
        id: domicile.id,
        address: domicile.adresse,
        lat: Number(domicile.lat),
        lng: Number(domicile.lng),
      }
    : null;

  // Premier trajet : confettis sobres à la confirmation.
  const { count: nbTrajets } = await supabase
    .from("trajets")
    .select("id", { count: "exact", head: true })
    .eq("conducteur_id", user.id);

  return (
    <>
      <AppHeader
        title="Proposer un trajet"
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
        <p className="mb-6 text-base text-ardoise-doux dark:text-slate-400">
          Merci d&apos;ouvrir ta voiture, {profile.prenom}. Quelques questions et
          ton trajet est visible des frères et sœurs sur ton chemin.
        </p>
        <NouveauTrajetForm
          conducteurId={profile.id}
          cultes={cultes ?? []}
          eglisePos={eglisePos}
          voitureManquante={!profilAVoiture(profile)}
          departInitial={departInitial}
          premierTrajet={(nbTrajets ?? 0) === 0}
        />
      </main>
      <BottomNav peutConduire peutVoyager={profile.role === "les_deux"} />
    </>
  );
}
