import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { BottomNav } from "@/components/bottom-nav";
import { ProfilForm } from "./form";

export default async function ProfilPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, prenom, nom, telephone, role, voiture_modele, voiture_couleur, voiture_plaque, voiture_photo_url, photo_url, bio, is_admin, charte_acceptee_at, emergency_contact_name, emergency_contact_phone",
    )
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  return (
    <>
      <AppHeader
        title="Mon profil"
        back={{ href: "/dashboard" }}
        user={{
          prenom: profile.prenom,
          nom: profile.nom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        {/* Le titre de page (h1) est dans l'en-tête. */}
        <p className="text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">
          Bonjour {profile.prenom}
        </p>
        <p className="mt-1 text-base text-ardoise-pale dark:text-slate-400">
          Tes informations, ta voiture et tes réglages, au même endroit.
        </p>
        <div className="mt-6">
          <ProfilForm profile={profile} email={user.email ?? ""} />
        </div>
      </main>
      <BottomNav
        peutConduire={profile.role === "conducteur" || profile.role === "les_deux"}
        peutVoyager={profile.role !== "conducteur"}
      />
    </>
  );
}
