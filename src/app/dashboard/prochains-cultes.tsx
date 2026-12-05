import Link from "next/link";
import { CalendarHeart, Church, Plus, Search, Users } from "lucide-react";
import { Badge, Card, EmptyState, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { libelleOffre } from "@/lib/accueil";

export type CulteAVenir = {
  id: string;
  libelle: string;
  /** « Aujourd'hui », « Demain », « dimanche 13 décembre ». */
  jourLabel: string;
  date: string;
  heure: string;
  estEvenement: boolean;
  /** Places libres sur les trajets des autres conducteurs ce jour-là. */
  places: number;
  trajets: number;
  /** L'utilisateur conduit déjà pour ce culte à cette date. */
  jeConduis: boolean;
  /** Faux si la lecture des places a échoué : la ligne d'offre est masquée. */
  offreConnue: boolean;
};

function lienTrouver(c: CulteAVenir) {
  return `/trajets/recherche?culte=${c.id}&date=${c.date}`;
}
function lienProposer(c: CulteAVenir) {
  return `/trajets/nouveau?culte=${c.id}&date=${c.date}`;
}

function Actions({
  culte,
  peutConduire,
  peutVoyager,
  fullWidth = false,
}: {
  culte: CulteAVenir;
  peutConduire: boolean;
  peutVoyager: boolean;
  fullWidth?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", fullWidth && "flex-col sm:flex-row")}>
      {peutVoyager && (
        <Link
          href={lienTrouver(culte)}
          aria-label={`Trouver une place pour ${culte.libelle}, ${culte.jourLabel}`}
          className={buttonVariants({ variant: "primaire", size: "sm", fullWidth })}
        >
          <Search className="size-4" aria-hidden="true" />
          Trouver une place
        </Link>
      )}
      {peutConduire && !culte.jeConduis && (
        <Link
          href={lienProposer(culte)}
          aria-label={`Proposer des places pour ${culte.libelle}, ${culte.jourLabel}`}
          className={buttonVariants({
            variant: peutVoyager ? "secondaire" : "primaire",
            size: "sm",
            fullWidth,
          })}
        >
          <Plus className="size-4" aria-hidden="true" />
          Proposer des places
        </Link>
      )}
    </div>
  );
}

function Offre({ culte }: { culte: CulteAVenir }) {
  if (!culte.offreConnue) return null;
  return (
    <p className="flex items-center gap-1.5 text-base text-ardoise-doux dark:text-slate-300">
      <Users className="size-4 shrink-0 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
      {culte.jeConduis && culte.trajets === 0
        ? "Ton trajet est le seul proposé pour l'instant"
        : libelleOffre(culte)}
    </p>
  );
}

/** Accueil : le prochain culte en grand, puis les suivants en liste. */
export function ProchainsCultes({
  cultes,
  peutConduire,
  peutVoyager,
}: {
  cultes: CulteAVenir[];
  peutConduire: boolean;
  peutVoyager: boolean;
}) {
  if (cultes.length === 0) {
    return (
      <section aria-labelledby="titre-prochains-cultes">
        <h2 id="titre-prochains-cultes" className="sr-only">
          Prochains cultes et événements
        </h2>
        <Card>
          <EmptyState
            icon={<Church className="size-8" strokeWidth={2} />}
            title="Pas de culte programmé pour l'instant"
            description="Les prochains cultes et événements apparaîtront ici dès qu'ils seront annoncés."
          />
        </Card>
      </section>
    );
  }

  const [premier, ...suivants] = cultes;

  return (
    <section aria-labelledby="titre-prochains-cultes" className="space-y-4">
      <h2 id="titre-prochains-cultes" className="sr-only">
        Prochains cultes et événements
      </h2>
      <Card className="relative overflow-hidden border-emeraude-100 bg-gradient-to-br from-emeraude-50 to-white p-5 dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-slate-900">
        <Church
          aria-hidden="true"
          strokeWidth={1.5}
          className="pointer-events-none absolute -right-4 -top-2 size-32 text-emeraude-700/10 dark:text-emeraude-400/10"
        />
        <p className="text-sm font-semibold uppercase tracking-wide text-emeraude-700 dark:text-emeraude-400">
          {premier.estEvenement ? "Prochain événement" : "Prochain culte"}
        </p>
        <h3 className="mt-1 text-xl font-bold text-ardoise dark:text-slate-100">{premier.libelle}</h3>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-ardoise dark:text-slate-100">
          <span className="text-4xl font-extrabold tracking-tight">{premier.heure}</span>
          <span className="text-base font-medium first-letter:uppercase">{premier.jourLabel}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Offre culte={premier} />
          {premier.jeConduis && <Badge tone="succes">Tu conduis</Badge>}
        </div>
        <div className="mt-4">
          <Actions culte={premier} peutConduire={peutConduire} peutVoyager={peutVoyager} fullWidth />
        </div>
      </Card>

      {suivants.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
            <CalendarHeart className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
            Ensuite
          </h3>
          <ul className="space-y-3">
            {suivants.map((c) => (
              <li key={`${c.id}-${c.date}`}>
                <Card className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ardoise dark:text-slate-100">{c.libelle}</p>
                      <p className="text-base text-ardoise-pale first-letter:uppercase dark:text-slate-400">
                        {c.jourLabel} · {c.heure}
                      </p>
                    </div>
                    {c.estEvenement && <Badge tone="or">Événement</Badge>}
                    {c.jeConduis && <Badge tone="succes">Tu conduis</Badge>}
                  </div>
                  <Offre culte={c} />
                  <Actions culte={c} peutConduire={peutConduire} peutVoyager={peutVoyager} />
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
