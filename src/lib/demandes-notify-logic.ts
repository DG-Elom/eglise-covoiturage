import { formatDateFr } from "@/lib/annulation-notify-logic";
import { offresPour, type Besoin, type Offre } from "@/lib/placement";

/** Demande active à signaler, telle que relue en base. */
export type DemandeAAlerter = Besoin & {
  id: string;
  /** Prénom et initiale : le conducteur n'est pas encore lié au passager (v48). */
  passager: string;
  culte: string;
  heure: string;
  pickup_adresse: string;
};

export type LigneAlerte = {
  demande: DemandeAAlerter;
  place_libre: boolean;
  distance_km: number | null;
};

export type AlerteConducteur = { conducteur_id: string; lignes: LigneAlerte[] };

/** « Marie D. » : ce qu'un membre non lié a le droit de voir. */
export function identitePublique(prenom: string | null, nom: string | null): string {
  const p = prenom?.trim() || "Un membre";
  const initiale = nom?.trim().charAt(0).toUpperCase();
  return initiale ? `${p} ${initiale}.` : p;
}

/**
 * Qui prévenir pour quelles demandes. Une demande va aux conducteurs qui ont
 * une place ce jour-là ; si personne n'en a, à tous les conducteurs (l'un
 * d'eux peut encore proposer un trajet). Une alerte par conducteur, quel que
 * soit le nombre de demandes. `seulement` vise des conducteurs dont une place
 * vient de se libérer : ils ne reçoivent que ce qu'ils peuvent prendre.
 */
export function planifierAlertes(
  demandes: ReadonlyArray<DemandeAAlerter>,
  offres: ReadonlyArray<Offre>,
  conducteurs: ReadonlySet<string>,
  opts: { exclure?: ReadonlyArray<string>; seulement?: ReadonlyArray<string> } = {},
): AlerteConducteur[] {
  const exclus = new Set(opts.exclure ?? []);
  const joignables = [...conducteurs].filter((id) => !exclus.has(id));
  const parConducteur = new Map<string, LigneAlerte[]>();
  const ajouter = (id: string, ligne: LigneAlerte) => {
    const lignes = parConducteur.get(id) ?? [];
    lignes.push(ligne);
    parConducteur.set(id, lignes);
  };

  const triees = [...demandes].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  for (const demande of triees) {
    // offresPour trie par distance : la première offre d'un conducteur est sa plus proche.
    const avecPlace = new Map<string, number | null>();
    for (const o of offresPour(demande, offres)) {
      if (joignables.includes(o.conducteur_id) && !avecPlace.has(o.conducteur_id)) {
        avecPlace.set(o.conducteur_id, o.distance_km);
      }
    }
    if (avecPlace.size > 0) {
      for (const [id, distance_km] of avecPlace) {
        ajouter(id, { demande, place_libre: true, distance_km });
      }
    } else {
      for (const id of joignables) {
        if (id !== demande.passager_id) {
          ajouter(id, { demande, place_libre: false, distance_km: null });
        }
      }
    }
  }

  const alertes = [...parConducteur].map(([conducteur_id, lignes]) => ({ conducteur_id, lignes }));
  if (!opts.seulement) return alertes;
  const seulement = new Set(opts.seulement);
  return alertes
    .filter((a) => seulement.has(a.conducteur_id))
    .map((a) => ({ ...a, lignes: a.lignes.filter((l) => l.place_libre) }))
    .filter((a) => a.lignes.length > 0);
}

export const DELAI_EMAIL_SANS_PLACE_MS = 24 * 60 * 60 * 1000;

/**
 * Un conducteur qui a une place reçoit toujours l'e-mail. Les autres en
 * reçoivent un par jour au plus, pour ne pas les lasser (le push part quand même).
 */
export function emailAutorise(
  alerte: AlerteConducteur,
  dernierEmail: string | null,
  maintenant: Date,
): boolean {
  if (alerte.lignes.some((l) => l.place_libre)) return true;
  if (!dernierEmail) return true;
  return maintenant.getTime() - new Date(dernierEmail).getTime() >= DELAI_EMAIL_SANS_PLACE_MS;
}

export function texteAlerte(alerte: AlerteConducteur): { title: string; body: string } {
  const [premiere] = alerte.lignes;
  const avecPlace = alerte.lignes.filter((l) => l.place_libre).length;
  if (alerte.lignes.length === 1) {
    const d = premiere.demande;
    const quoi = `${d.sens === "aller" ? "Aller" : "Retour"}, ${d.culte}, ${formatDateFr(d.date)}, depuis ${d.pickup_adresse}.`;
    return {
      title: `${d.passager} cherche une place`,
      body: premiere.place_libre
        ? `${quoi} Tu as de la place : touche pour l'emmener.`
        : `${quoi} Personne n'a encore de place ce jour-là. Peux-tu aider ?`,
    };
  }
  return {
    title: `${alerte.lignes.length} personnes cherchent une place`,
    body:
      avecPlace > 0
        ? `Tu as de la place pour ${avecPlace === alerte.lignes.length ? "elles" : `${avecPlace} d'entre elles`}. Touche pour choisir qui tu emmènes.`
        : "Personne n'a encore de place ces jours-là. Peux-tu proposer un trajet ?",
  };
}
