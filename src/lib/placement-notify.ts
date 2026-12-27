import "server-only";
import { formatDateFr } from "@/lib/annulation-notify-logic";
import { formatProgramme } from "@/lib/dates";
import { sendEmail } from "@/lib/email/send";
import { emailNouvelleReservation, emailReservationAcceptee } from "@/lib/email/templates";
import { sendPushTo } from "@/lib/push";
import { sendSmsTo } from "@/lib/sms/send";
import { creerClientService } from "@/lib/supabase/service";

type Personne = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string;
  voiture_modele: string | null;
  voiture_couleur: string | null;
};

type Ligne = {
  id: string;
  sens: "aller" | "retour";
  statut: string;
  pickup_adresse: string;
  passager_id: string;
  trajets_instances: {
    date: string;
    trajets: {
      conducteur_id: string;
      depart_adresse: string;
      cultes: {
        libelle: string;
        jour_semaine: number | null;
        jours_semaine: number[];
        date_debut: string | null;
        date_fin: string | null;
        heure: string;
      };
    };
  };
};

/**
 * Suites de la RPC placer_passager (v55), à appeler dans `after()` :
 *   - acceptée (le conducteur a choisi) → passager prévenu par e-mail, push et
 *     SMS, comme pour une demande acceptée ;
 *   - en attente (un admin propose) → conducteur prévenu par e-mail et push ;
 *   - conducteurs dont la demande en attente est libérée → push.
 */
export async function notifierPlacement(
  reservationId: string,
  opts: { appUrl: string; conducteursLiberes: string[] },
): Promise<void> {
  const client = creerClientService();
  if (!client) {
    console.warn("[placement-notify] SUPABASE_SERVICE_ROLE_KEY manquant, envois ignorés");
    return;
  }
  const { data, error } = await client
    .from("reservations")
    .select(
      `id, sens, statut, pickup_adresse, passager_id,
       trajets_instances!inner (
         date,
         trajets!inner (
           conducteur_id, depart_adresse,
           cultes!inner ( libelle, jour_semaine, jours_semaine, date_debut, date_fin, heure )
         )
       )`,
    )
    .eq("id", reservationId)
    .single();
  if (error || !data) {
    console.error("[placement-notify] lecture réservation", error?.message);
    return;
  }
  const resa = data as unknown as Ligne;
  const { date, trajets: trajet } = resa.trajets_instances;

  // Conducteur et passager sont liés par cette réservation : nom complet permis (v48).
  const { data: profils } = await client
    .from("profiles")
    .select("id, prenom, nom, telephone, voiture_modele, voiture_couleur")
    .in("id", [resa.passager_id, trajet.conducteur_id]);
  const personnes = new Map(((profils ?? []) as Personne[]).map((p) => [p.id, p]));
  const passager = personnes.get(resa.passager_id);
  const conducteur = personnes.get(trajet.conducteur_id);
  if (!passager || !conducteur) return;

  const acceptee = resa.statut === "accepted";
  const destinataire = acceptee ? passager : conducteur;
  const jour = formatDateFr(date);
  const heure = trajet.cultes.heure.slice(0, 5);
  const programme = `${trajet.cultes.libelle} (${formatProgramme(trajet.cultes)})`;
  const donnees = {
    passagerPrenom: passager.prenom,
    passagerNom: passager.nom,
    conducteurPrenom: conducteur.prenom,
    conducteurNom: conducteur.nom,
    conducteurTelephone: conducteur.telephone,
    voitureModele: conducteur.voiture_modele,
    voitureCouleur: conducteur.voiture_couleur,
    programmeLibelle: programme,
    date: jour,
    heure,
    sens: resa.sens,
    pickupAdresse: resa.pickup_adresse,
    departAdresse: trajet.depart_adresse,
    appUrl: opts.appUrl,
  };
  const mail = acceptee ? emailReservationAcceptee(donnees) : emailNouvelleReservation(donnees);

  const envois: Promise<unknown>[] = [
    (async () => {
      const { data: u } = await client.auth.admin.getUserById(destinataire.id);
      if (u?.user?.email) await sendEmail(u.user.email, mail.subject, mail.html);
    })(),
    acceptee
      ? sendPushTo(passager.id, "decision", {
          title: `${conducteur.prenom} t'emmène`,
          body: `Ta place est réservée pour le ${jour} (${resa.sens}).`,
          url: `${opts.appUrl}/dashboard`,
        })
      : sendPushTo(conducteur.id, "new_request", {
          title: "Peux-tu emmener quelqu'un ?",
          body: `${passager.prenom} cherche une place pour le ${jour} (${resa.sens}). Accepte ou refuse en un clic.`,
          url: `${opts.appUrl}/dashboard`,
        }),
    ...opts.conducteursLiberes.map((id) =>
      sendPushTo(id, "decision", {
        title: "Demande annulée automatiquement",
        body: `${passager.prenom} a trouvé une place avec un autre conducteur pour le ${jour}.`,
        url: `${opts.appUrl}/dashboard`,
      }),
    ),
  ];
  if (acceptee) {
    envois.push(
      sendSmsTo({
        userId: passager.id,
        kind: "decision",
        body: `${conducteur.prenom} t'emmène pour ${programme} le ${jour} à ${heure}. Détails : ${opts.appUrl}/dashboard`,
        dedupKey: `decision:${resa.id}`,
      }),
    );
  }
  for (const r of await Promise.allSettled(envois)) {
    if (r.status === "rejected") console.warn("[placement-notify] envoi", r.reason);
  }
}
