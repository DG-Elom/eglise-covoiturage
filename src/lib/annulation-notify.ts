import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { formatProgramme } from "@/lib/dates";
import { sendEmail } from "@/lib/email/send";
import {
  emailHoraireModifie,
  emailReservationAnnuleeParPassager,
  emailTrajetAnnuleParConducteur,
} from "@/lib/email/templates";
import { sendPushTo } from "@/lib/push";
import {
  listeDates,
  regrouperParDestinataire,
  textePush,
  type EvenementTrajet,
  type ResaANotifier,
} from "@/lib/annulation-notify-logic";

/**
 * Prévient l'autre partie (e-mail + push) après une RPC v51.
 *
 * Appelé par les routes serveur avec EXACTEMENT les reservation_id rendus par
 * la RPC (qui a déjà vérifié que l'appelant est le conducteur / le passager).
 * Le motif est relu en base, jamais pris dans la requête du client.
 * Le message in-app est déjà déposé par la RPC (table messages).
 */

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type Culte = {
  libelle: string;
  jour_semaine: number | null;
  jours_semaine: number[];
  date_debut: string | null;
  date_fin: string | null;
  heure: string;
};

type LigneBrute = {
  id: string;
  sens: "aller" | "retour";
  passager_id: string;
  motif_annulation: string | null;
  motif_annulation_detail: string | null;
  trajets_instances: {
    date: string;
    trajets: { conducteur_id: string; heure_depart: string; cultes: Culte | null } | null;
  } | null;
};

export type ResultatNotification = { envoyes: number; ignores: number };

export async function notifierAutrePartie(
  evenement: EvenementTrajet,
  reservationIds: string[],
  opts: { appUrl: string; ancienneHeure?: string },
): Promise<ResultatNotification> {
  const ids = [...new Set(reservationIds)];
  if (ids.length === 0) return { envoyes: 0, ignores: 0 };

  const admin = serviceClient();
  if (!admin) {
    console.warn("[annulation-notify] SUPABASE_SERVICE_ROLE_KEY manquant, e-mail/push ignorés");
    return { envoyes: 0, ignores: ids.length };
  }

  const { data, error } = await admin
    .from("reservations")
    .select(
      `id, sens, passager_id, motif_annulation, motif_annulation_detail,
       trajets_instances!inner (
         date,
         trajets!inner (
           conducteur_id, heure_depart,
           cultes ( libelle, jour_semaine, jours_semaine, date_debut, date_fin, heure )
         )
       )`,
    )
    .in("id", ids);
  if (error || !data) {
    console.error("[annulation-notify] lecture réservations", error);
    return { envoyes: 0, ignores: ids.length };
  }

  const lignes = data as unknown as LigneBrute[];
  const cultes = new Map<string, Culte | null>();
  const heures = new Map<string, string>();
  const resas: ResaANotifier[] = [];
  for (const l of lignes) {
    const t = l.trajets_instances?.trajets;
    if (!l.trajets_instances || !t) continue;
    cultes.set(l.id, t.cultes);
    heures.set(l.id, t.heure_depart);
    resas.push({
      id: l.id,
      sens: l.sens,
      passager_id: l.passager_id,
      motif_annulation: l.motif_annulation,
      motif_annulation_detail: l.motif_annulation_detail,
      date: l.trajets_instances.date,
      conducteur_id: t.conducteur_id,
    });
  }

  const groupes = regrouperParDestinataire(evenement, resas);
  const personnes = [...new Set(groupes.flatMap((g) => [g.destinataireId, g.auteurId]))];
  // La vue profiles_public exige une session : elle est vide avec la clé service.
  // On lit profiles et on garde la même discrétion (prénom + initiale).
  const { data: profils } = await admin
    .from("profiles")
    .select("id, prenom, nom")
    .in("id", personnes);
  const profil = new Map(
    (profils ?? []).map((p) => [
      p.id,
      { prenom: p.prenom, nom: p.nom ? `${p.nom.trim().charAt(0).toUpperCase()}.` : "" },
    ]),
  );

  let envoyes = 0;
  let ignores = 0;
  await Promise.allSettled(
    groupes.map(async (g) => {
      const premiere = g.resas[0];
      const culte = cultes.get(premiere.id) ?? null;
      const dest = profil.get(g.destinataireId);
      const auteur = profil.get(g.auteurId);
      const destPrenom = dest?.prenom ?? "";
      const auteurPrenom = auteur?.prenom ?? "Un membre";
      const auteurNom = auteur?.nom ?? "";
      const dates = listeDates(g.resas);
      const programmeLibelle = culte
        ? `${culte.libelle} (${formatProgramme({
            jours_semaine: culte.jours_semaine ?? [],
            date_debut: culte.date_debut,
            date_fin: culte.date_fin,
            jour_semaine: culte.jour_semaine,
          })})`
        : "Trajet";
      const heureCulte = culte?.heure.slice(0, 5) ?? "";
      const nouvelleHeure = (heures.get(premiere.id) ?? "").slice(0, 5);
      const ancienneHeure = (opts.ancienneHeure ?? "").slice(0, 5);

      let tpl: { subject: string; html: string };
      if (evenement === "annule_par_conducteur") {
        tpl = emailTrajetAnnuleParConducteur({
          passagerPrenom: destPrenom,
          passagerNom: dest?.nom ?? "",
          conducteurPrenom: auteurPrenom,
          conducteurNom: auteurNom,
          programmeLibelle,
          date: dates,
          heure: heureCulte,
          sens: premiere.sens,
          pickupAdresse: "",
          departAdresse: "",
          appUrl: opts.appUrl,
          motif: g.motif,
        });
      } else if (evenement === "annule_par_passager") {
        tpl = emailReservationAnnuleeParPassager({
          conducteurPrenom: destPrenom,
          passagerPrenom: auteurPrenom,
          passagerNom: auteurNom,
          programmeLibelle,
          date: dates,
          heure: heureCulte,
          sens: premiere.sens,
          motif: g.motif,
          appUrl: opts.appUrl,
        });
      } else {
        tpl = emailHoraireModifie({
          passagerPrenom: destPrenom,
          conducteurPrenom: auteurPrenom,
          conducteurNom: auteurNom,
          programmeLibelle,
          date: dates,
          sens: premiere.sens,
          ancienneHeure,
          nouvelleHeure,
          appUrl: opts.appUrl,
        });
      }

      const push = textePush(evenement, {
        auteurPrenom,
        dates,
        motif: g.motif,
        ancienneHeure,
        nouvelleHeure,
      });

      const [mail] = await Promise.allSettled([
        (async () => {
          const { data: u } = await admin.auth.admin.getUserById(g.destinataireId);
          const email = u?.user?.email;
          if (!email) return false;
          const r = await sendEmail(email, tpl.subject, tpl.html);
          return "ok" in r;
        })(),
        sendPushTo(g.destinataireId, "trajet_cancelled", {
          title: push.title,
          body: push.body,
          url: `${opts.appUrl}/dashboard`,
        }),
      ]);
      if (mail.status === "fulfilled" && mail.value) envoyes += 1;
      else ignores += 1;
    }),
  );

  return { envoyes, ignores };
}
