import type { TopConducteur } from "@/app/api/top-conducteurs/route";

/*
 * Remerciements des conducteurs (page « Merci » /classement et bloc du tableau
 * de bord). On remercie, on ne compare pas : pas de rang, pas de médaille, et
 * jamais de « 0 » affiché.
 */

/** Phrase complète, pour la page « Merci ». Passagers emmenés d'abord, sinon trajets proposés. */
export function phraseMerci(c: TopConducteur): string {
  const p = c.passagersTransportes;
  if (p > 0) return `Merci d'avoir emmené ${p} personne${p > 1 ? "s" : ""} ce mois-ci`;
  const t = c.trajetsProposes;
  if (t > 0) return `Merci d'avoir proposé ${t} trajet${t > 1 ? "s" : ""}`;
  return "Merci d'avoir ouvert ta voiture";
}

/** Version courte, sous le prénom dans le bloc du tableau de bord. */
export function merciCourt(c: TopConducteur): string {
  const p = c.passagersTransportes;
  if (p > 0) return `${p} personne${p > 1 ? "s" : ""} emmenée${p > 1 ? "s" : ""}`;
  const t = c.trajetsProposes;
  if (t > 0) return `${t} trajet${t > 1 ? "s" : ""} proposé${t > 1 ? "s" : ""}`;
  return "Merci !";
}

/** Tri alphabétique par prénom : l'ordre affiché ne dit rien du score. */
export function ordreAlphabetique<T extends { prenom: string }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => a.prenom.localeCompare(b.prenom, "fr", { sensitivity: "base" }));
}
