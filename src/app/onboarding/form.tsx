"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Car, HandHeart, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CHARTE_COURTE, CharteText } from "@/components/charte";
import { Button, Card, Field, Input } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  ROLE_OPTIONS,
  erreursIdentite,
  profilAInserer,
  raisonBlocageFinal,
  type Identite,
  type Role,
} from "@/lib/onboarding";

const ICONES_ROLE: Record<Role, typeof Car> = {
  passager: HandHeart,
  conducteur: Car,
  les_deux: Users,
};

/**
 * Écrans 2 et 3 de l'inscription (l'écran 1 est /login). Les champs sont
 * contrôlés : l'écran 2 disparaît quand on passe au 3, ses valeurs restent.
 */
export function OnboardingForm({
  userId,
  defaultPhotoUrl = null,
  defaultPrenom = "",
  defaultNom = "",
}: {
  userId: string;
  defaultPhotoUrl?: string | null;
  defaultPrenom?: string;
  defaultNom?: string;
}) {
  const router = useRouter();
  const [etape, setEtape] = useState<"identite" | "role">("identite");
  const [identite, setIdentite] = useState<Identite>({
    prenom: defaultPrenom,
    nom: defaultNom,
    telephone: "",
  });
  const [erreurs, setErreurs] = useState<Partial<Record<keyof Identite, string>>>({});
  const [role, setRole] = useState<Role | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [blocage, setBlocage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function maj(champ: keyof Identite, valeur: string) {
    setIdentite((prev) => ({ ...prev, [champ]: valeur }));
    if (erreurs[champ]) setErreurs((prev) => ({ ...prev, [champ]: undefined }));
  }

  function continuer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trouvees = erreursIdentite(identite);
    setErreurs(trouvees);
    if (Object.keys(trouvees).length > 0) return;
    setEtape("role");
  }

  async function terminer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raison = raisonBlocageFinal(role, accepted);
    setBlocage(raison);
    if (raison || !role) return;

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .insert(profilAInserer(userId, identite, role, defaultPhotoUrl));
    setLoading(false);
    if (error) {
      toast.error("Ton inscription n'a pas pu être enregistrée. Réessaie dans un instant.");
      return;
    }
    // Un nouveau compte naît « en attente » (v48) : la page d'attente explique
    // la suite et renvoie d'elle-même au tableau de bord si le compte est validé.
    router.push("/compte-en-attente");
    router.refresh();
  }

  if (etape === "identite") {
    return (
      <form onSubmit={continuer} noValidate className="space-y-6">
        <Etape numero={2} titre="Qui es-tu ?" sousTitre="Pour que les autres sachent qui les conduit ou qui ils emmènent." />
        <Card className="space-y-4 p-5">
          <Field id="prenom" label="Prénom" error={erreurs.prenom}>
            <Input
              id="prenom"
              name="prenom"
              autoComplete="given-name"
              value={identite.prenom}
              onChange={(e) => maj("prenom", e.target.value)}
              aria-invalid={!!erreurs.prenom}
            />
          </Field>
          <Field id="nom" label="Nom" error={erreurs.nom}>
            <Input
              id="nom"
              name="nom"
              autoComplete="family-name"
              value={identite.nom}
              onChange={(e) => maj("nom", e.target.value)}
              aria-invalid={!!erreurs.nom}
            />
          </Field>
          <Field
            id="telephone"
            label="Téléphone"
            hint="10 chiffres, par exemple 06 12 34 56 78. Il n'est montré qu'à tes covoitureurs."
            error={erreurs.telephone}
          >
            <Input
              id="telephone"
              name="telephone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="06 12 34 56 78"
              value={identite.telephone}
              onChange={(e) => maj("telephone", e.target.value)}
              aria-invalid={!!erreurs.telephone}
            />
          </Field>
        </Card>
        <Button type="submit" size="lg" fullWidth>
          Continuer
          <ArrowRight className="size-5" aria-hidden="true" />
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={terminer} noValidate className="space-y-6">
      <Etape numero={3} titre="Comment viens-tu au culte ?" sousTitre="Tu pourras changer d'avis à tout moment dans ton profil." />

      <fieldset className="space-y-3">
        <legend className="sr-only">Comment viens-tu au culte ?</legend>
        {ROLE_OPTIONS.map((option) => {
          const Icone = ICONES_ROLE[option.value];
          const actif = role === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-16 cursor-pointer items-center gap-4 rounded-carte border-2 bg-white p-4 transition focus-within:ring-2 focus-within:ring-emeraude-700/40 dark:bg-slate-900",
                actif
                  ? "border-emeraude-700 bg-emeraude-50 dark:border-emeraude-400 dark:bg-emeraude-900/30"
                  : "border-creme-300 hover:border-emeraude-300 dark:border-slate-700",
              )}
            >
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={actif}
                onChange={() => {
                  setRole(option.value);
                  setBlocage(null);
                }}
                className="sr-only"
              />
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-full",
                  actif
                    ? "bg-emeraude-700 text-white"
                    : "bg-creme-200 text-ardoise-doux dark:bg-slate-800 dark:text-slate-300",
                )}
                aria-hidden="true"
              >
                <Icone className="size-5" strokeWidth={2} />
              </span>
              <span>
                <span className="block text-base font-semibold text-ardoise dark:text-slate-100">{option.titre}</span>
                <span className="block text-sm text-ardoise-pale dark:text-slate-400">{option.detail}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <Card className="space-y-3 p-5">
        <h2 className="text-base font-semibold text-ardoise dark:text-slate-100">Notre charte, en bref</h2>
        <ul className="space-y-2 text-base text-ardoise-doux dark:text-slate-300">
          {CHARTE_COURTE.map((ligne) => (
            <li key={ligne} className="flex gap-2">
              <span className="text-emeraude-700 dark:text-emeraude-400" aria-hidden="true">•</span>
              <span>{ligne}</span>
            </li>
          ))}
        </ul>
        <details className="text-sm">
          <summary className="cursor-pointer py-2 font-medium text-emeraude-700 dark:text-emeraude-400">
            Lire la charte complète
          </summary>
          <div className="mt-2">
            <CharteText />
          </div>
        </details>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-bouton bg-creme-100 px-3 py-2 dark:bg-slate-800">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              setBlocage(null);
            }}
            className="size-5 shrink-0 accent-emeraude-700"
          />
          <span className="text-base text-ardoise dark:text-slate-100">J&apos;accepte la charte d&apos;engagement.</span>
        </label>
      </Card>

      {blocage && (
        <p role="alert" className="rounded-bouton bg-attente-fond px-3 py-2 text-base text-attente-texte dark:bg-slate-800 dark:text-corail-200">
          {blocage}
        </p>
      )}

      <div className="flex gap-3">
        <Button
          variant="secondaire"
          size="lg"
          onClick={() => setEtape("identite")}
          aria-label="Revenir à l'écran précédent"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Button>
        <Button type="submit" size="lg" fullWidth loading={loading}>
          Terminer mon inscription
        </Button>
      </div>
    </form>
  );
}

function Etape({ numero, titre, sousTitre }: { numero: number; titre: string; sousTitre: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-emeraude-700 dark:text-emeraude-400">Étape {numero} sur 3</p>
      <div className="mt-2 flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={cn("h-1.5 flex-1 rounded-full", n <= numero ? "bg-emeraude-700 dark:bg-emeraude-400" : "bg-creme-300 dark:bg-slate-700")}
          />
        ))}
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">{titre}</h1>
      <p className="mt-1 text-base text-ardoise-pale dark:text-slate-400">{sousTitre}</p>
    </div>
  );
}
