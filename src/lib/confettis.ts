/**
 * Confettis sobres (premier trajet publié). Rien si l'utilisateur préfère
 * réduire les animations, ou si le canvas n'est pas disponible.
 */
export async function confettisSobres(): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    await confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.6 },
      colors: ["#059669", "#F2C14E", "#F97362"],
      disableForReducedMotion: true,
    });
  } catch {
    // canvas indisponible : la célébration reste textuelle
  }
}

/** Légère vibration de confirmation, si l'appareil le permet. */
export function vibrationLegere(): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate(30);
  }
}
