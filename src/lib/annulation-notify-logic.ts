import { resumeMotif } from "@/lib/annulation";

/** Évènement à signaler à l'autre partie (v51). */
export type EvenementTrajet = "annule_par_conducteur" | "annule_par_passager" | "horaire_modifie";

/** Ligne réservation telle que relue en base (client service). */
export type ResaANotifier = {
  id: string;
  sens: "aller" | "retour";
  passager_id: string;
  motif_annulation: string | null;
  motif_annulation_detail: string | null;
  date: string; // YYYY-MM-DD
  conducteur_id: string;
};

export type EnvoiGroupe = {
  destinataireId: string;
  /** Autre partie (auteur de l'évènement). */
  auteurId: string;
  /** Réservations concernées, triées par date. */
  resas: ResaANotifier[];
  motif: string | null;
};

/**
 * Regroupe les réservations par destinataire : un passager ayant plusieurs
 * dates sur un trajet annulé (ou dont l'horaire change) reçoit UN e-mail et
 * UN push, pas un par date.
 */
export function regrouperParDestinataire(
  evenement: EvenementTrajet,
  resas: ResaANotifier[],
): EnvoiGroupe[] {
  const groupes = new Map<string, EnvoiGroupe>();
  const triees = [...resas].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const r of triees) {
    const destinataireId = evenement === "annule_par_passager" ? r.conducteur_id : r.passager_id;
    const auteurId = evenement === "annule_par_passager" ? r.passager_id : r.conducteur_id;
    // Le sens fait partie de la clé : un aller et un retour annulés le même
    // jour donnent deux envois, chacun avec le bon sens.
    const cle = `${destinataireId}:${auteurId}:${r.sens}`;
    let g = groupes.get(cle);
    if (!g) {
      g = {
        destinataireId,
        auteurId,
        resas: [],
        motif: evenement === "horaire_modifie" ? null : resumeMotif(r.motif_annulation, r.motif_annulation_detail),
      };
      groupes.set(cle, g);
    }
    g.resas.push(r);
  }
  return [...groupes.values()];
}

export function formatDateFr(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** « dimanche 7 décembre » ou « dimanche 7 décembre, dimanche 14 décembre ». */
export function listeDates(resas: Pick<ResaANotifier, "date">[]): string {
  return [...new Set(resas.map((r) => r.date.slice(0, 10)))].map(formatDateFr).join(", ");
}

export function textePush(
  evenement: EvenementTrajet,
  g: { auteurPrenom: string; dates: string; motif: string | null; ancienneHeure?: string; nouvelleHeure?: string },
): { title: string; body: string } {
  const motif = g.motif ? ` Motif : ${g.motif}.` : "";
  if (evenement === "annule_par_conducteur") {
    return {
      title: "Trajet annulé",
      body: `${g.auteurPrenom} a annulé le trajet du ${g.dates}.${motif}`,
    };
  }
  if (evenement === "annule_par_passager") {
    return {
      title: "Réservation annulée",
      body: `${g.auteurPrenom} a annulé sa réservation du ${g.dates}. La place est libre.${motif}`,
    };
  }
  return {
    title: "Horaire modifié",
    body: `${g.auteurPrenom} part désormais à ${g.nouvelleHeure ?? "?"} (au lieu de ${g.ancienneHeure ?? "?"}) le ${g.dates}.`,
  };
}
