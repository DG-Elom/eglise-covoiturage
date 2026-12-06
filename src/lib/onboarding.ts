/**
 * Logique pure de l'inscription en 3 écrans (connexion, « Qui es-tu ? »,
 * « Comment viens-tu au culte ? »). La voiture n'est plus demandée ici :
 * elle l'est à la première publication de trajet.
 */

export type Role = "passager" | "conducteur" | "les_deux";

export const ROLE_OPTIONS: { value: Role; titre: string; detail: string }[] = [
  { value: "passager", titre: "Je cherche une place", detail: "Je me fais conduire au culte." },
  { value: "conducteur", titre: "J'ai de la place", detail: "J'emmène des frères et sœurs." },
  { value: "les_deux", titre: "Les deux", detail: "Selon les semaines." },
];

/**
 * Numéro français à 10 chiffres : 06 12 34 56 78, 0612345678, +33 6 12 34 56 78,
 * 0033…, avec ou sans espaces, points ou tirets. Le numéro est stocké tel que saisi
 * (comme avant) ; l'envoi de SMS le normalise (normalizeFrPhone).
 * Chaîne utilisable aussi dans l'attribut HTML `pattern` (tiret échappé pour le drapeau `v`).
 */
export const TELEPHONE_FR_PATTERN = "(\\+33|0033|0)[\\s.\\-]?[1-9]([\\s.\\-]?\\d{2}){4}";
const TELEPHONE_FR = new RegExp(`^${TELEPHONE_FR_PATTERN}$`, "u");

export function telephoneValide(telephone: string): boolean {
  return TELEPHONE_FR.test(telephone.trim());
}

export type Identite = { prenom: string; nom: string; telephone: string };

/** Erreurs de l'écran « Qui es-tu ? », par champ (vide = tout est bon). */
export function erreursIdentite(identite: Identite): Partial<Record<keyof Identite, string>> {
  const erreurs: Partial<Record<keyof Identite, string>> = {};
  if (!identite.prenom.trim()) erreurs.prenom = "Indique ton prénom.";
  if (!identite.nom.trim()) erreurs.nom = "Indique ton nom.";
  if (!identite.telephone.trim()) {
    erreurs.telephone = "Indique ton numéro de téléphone.";
  } else if (!telephoneValide(identite.telephone)) {
    erreurs.telephone = "Ce numéro ne semble pas valide. Exemple : 06 12 34 56 78.";
  }
  return erreurs;
}

/** Pourquoi on ne peut pas encore valider le dernier écran (null = on peut). */
export function raisonBlocageFinal(role: Role | null, charteAcceptee: boolean): string | null {
  if (!role && !charteAcceptee) return "Choisis comment tu viens au culte et coche la charte.";
  if (!role) return "Choisis comment tu viens au culte.";
  if (!charteAcceptee) return "Coche la case de la charte pour continuer.";
  return null;
}

/** Ligne insérée dans `profiles` : jamais de voiture à l'inscription. */
export function profilAInserer(
  userId: string,
  identite: Identite,
  role: Role,
  photoUrl: string | null,
  maintenant: Date = new Date(),
) {
  return {
    id: userId,
    prenom: identite.prenom.trim(),
    nom: identite.nom.trim(),
    telephone: identite.telephone.trim(),
    role,
    photo_url: photoUrl,
    charte_acceptee_at: maintenant.toISOString(),
  };
}

export type Voiture = { modele: string; couleur: string; plaque: string };

/** Un conducteur « a une voiture » dès qu'il a renseigné au moins le modèle. */
export function profilAVoiture(profil: { voiture_modele: string | null }): boolean {
  return !!profil.voiture_modele?.trim();
}

/** Le modèle suffit ; couleur et plaque aident les passagers à reconnaître la voiture. */
export function erreurVoiture(voiture: Voiture): string | null {
  return voiture.modele.trim() ? null : "Indique au moins le modèle de ta voiture.";
}

export function voitureAEnregistrer(voiture: Voiture) {
  return {
    voiture_modele: voiture.modele.trim() || null,
    voiture_couleur: voiture.couleur.trim() || null,
    voiture_plaque: voiture.plaque.trim().toUpperCase() || null,
  };
}
