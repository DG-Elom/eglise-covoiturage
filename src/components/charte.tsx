export const CHARTE_TEXT = [
  "Je m'engage à être ponctuel·le et à prévenir au moins 2h à l'avance en cas d'annulation.",
  "Je m'engage à respecter les autres membres : politesse, écoute, discrétion.",
  "En tant que conducteur, je dispose d'une assurance auto valide qui couvre le transport occasionnel de passagers.",
  "Je comprends que la paroisse n'est pas responsable des incidents survenant durant les trajets.",
  "Je m'engage à utiliser cette plateforme uniquement à des fins de covoiturage vers les cultes.",
];

/** Résumé en 3 lignes montré à l'inscription ; la charte complète reste à un tap. */
export const CHARTE_COURTE = [
  "Je suis ponctuel·le et je préviens au moins 2 h avant si j'annule.",
  "Je respecte les autres : politesse, écoute, discrétion.",
  "Conducteur, j'ai une assurance valide ; la paroisse n'est pas responsable des incidents de trajet.",
];

export function CharteText() {
  return (
    <div className="space-y-3 rounded-bouton border border-creme-300 bg-creme-50 p-4 text-base dark:border-slate-700 dark:bg-slate-800/60">
      <h3 className="font-semibold text-ardoise dark:text-slate-100">Charte d&apos;engagement</h3>
      <ol className="space-y-2 text-ardoise-doux dark:text-slate-300">
        {CHARTE_TEXT.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 font-semibold text-emeraude-700 dark:text-emeraude-400" aria-hidden="true">
              {i + 1}.
            </span>
            <span>{line}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
