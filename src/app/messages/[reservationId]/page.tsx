import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppHeader } from "@/components/app-header";
import { Avatar } from "@/components/avatar";
import { ProfileLink } from "@/components/profile-link";
import { Calendar } from "lucide-react";
import { ChatView, type ChatMessage } from "./chat-view";
import { chargerProfilsAffiches } from "@/lib/profils-publics";

type Props = { params: Promise<{ reservationId: string }> };

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export default async function MessagesPage({ params }: Props) {
  const { reservationId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, prenom, nom, photo_url, is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!profile) redirect("/onboarding");

  const { data: reservation } = await supabase
    .from("reservations")
    .select(
      `id, passager_id, statut,
       trajets_instances!inner (
         date,
         trajets!inner (
           conducteur_id,
           cultes (libelle)
         )
       )`,
    )
    .eq("id", reservationId)
    .maybeSingle();

  if (!reservation) notFound();

  type ResShape = {
    id: string;
    passager_id: string;
    statut: string;
    trajets_instances: {
      date: string;
      trajets: {
        conducteur_id: string;
        cultes: { libelle: string } | { libelle: string }[] | null;
      };
    };
  };
  const r = reservation as unknown as ResShape;

  const conducteurId = r.trajets_instances.trajets.conducteur_id;
  const passagerId = r.passager_id;
  const isPassager = user.id === passagerId;
  const isConducteur = user.id === conducteurId;
  if (!isPassager && !isConducteur) notFound();

  const otherId = isPassager ? conducteurId : passagerId;
  // Identité publique ; nom complet seulement si la RLS le rend (lien actif).
  const profils = await chargerProfilsAffiches(supabase, [otherId]);
  const otherProfile = profils.get(otherId) ?? null;
  if (!otherProfile) notFound();

  const { data: msgs } = await supabase
    .from("messages")
    .select("id, expediteur_id, contenu, envoye_le, lu")
    .eq("reservation_id", reservationId)
    .order("envoye_le", { ascending: true });
  const initialMessages = (msgs ?? []) as ChatMessage[];

  // Marquer comme lus les messages reçus
  if (initialMessages.some((m) => !m.lu && m.expediteur_id !== user.id)) {
    await supabase
      .from("messages")
      .update({ lu: true })
      .eq("reservation_id", reservationId)
      .eq("destinataire_id", user.id);
  }

  const culte = Array.isArray(r.trajets_instances.trajets.cultes)
    ? r.trajets_instances.trajets.cultes[0]
    : r.trajets_instances.trajets.cultes;

  return (
    <>
      <AppHeader
        title={otherProfile.prenom}
        back={{ href: "/dashboard" }}
        user={{
          prenom: profile.prenom,
          nom: profile.nom,
          email: user.email,
          photoUrl: profile.photo_url,
        }}
        isAdmin={!!profile.is_admin}
      />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-4 sm:px-6">
        <div className="mb-3 flex items-center gap-3 rounded-carte border border-creme-200 bg-white p-3 shadow-douce dark:border-slate-800 dark:bg-slate-900">
          <ProfileLink
            userId={otherProfile.id}
            enabled={!!profile.is_admin}
            className="flex min-w-0 items-center gap-3"
          >
            <Avatar
              photoUrl={otherProfile.photo_url}
              prenom={otherProfile.prenom}
              nom={otherProfile.nom}
              size="md"
            />
            <div className="min-w-0">
              <p className="text-base font-semibold text-ardoise dark:text-slate-100">
                {otherProfile.prenom} {otherProfile.nom}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-ardoise-pale dark:text-slate-400">
                <Calendar className="size-4" aria-hidden="true" />
                {culte?.libelle ?? "Trajet"} · {formatDate(r.trajets_instances.date)}
              </p>
            </div>
          </ProfileLink>
        </div>

        <ChatView
          reservationId={reservationId}
          currentUserId={user.id}
          otherUserId={otherId}
          initialMessages={initialMessages}
        />
      </main>
    </>
  );
}
