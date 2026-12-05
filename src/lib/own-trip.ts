/**
 * Un conducteur ne réserve pas sur son propre trajet.
 *
 * La base le refuse (trigger v50, exception « own_trip ») ; ces helpers servent
 * à ne pas proposer la réservation côté UI et à reconnaître l'erreur quand
 * elle remonte de Postgres.
 */

/** Vrai si le trajet appartient à l'utilisateur connecté. */
export function isOwnTrip(
  conducteurId: string | null | undefined,
  userId: string | null | undefined,
): boolean {
  return !!conducteurId && !!userId && conducteurId === userId;
}

/** Retire de la liste les trajets dont l'utilisateur est le conducteur. */
export function excludeOwnTrips<T extends { conducteur_id: string }>(
  trajets: T[],
  userId: string | null | undefined,
): T[] {
  return trajets.filter((t) => !isOwnTrip(t.conducteur_id, userId));
}

/** Reconnaît l'erreur levée par le trigger own_trip (code ou message). */
export function isOwnTripError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  return (
    err.code === "own_trip" ||
    (typeof err.message === "string" && err.message.includes("own_trip"))
  );
}
