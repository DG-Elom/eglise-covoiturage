"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, MapPin, Trash2, Loader2, Car, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { confirmToast } from "@/lib/confirm";
import { Badge, IconButton, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

type DriverSuggestion = {
  trajet_id: string;
  /** Détour du conducteur jusqu'au point de départ ; null si son tracé manque. */
  detour_km: number | null;
  places_restantes: number;
  conducteur_prenom: string;
  culte_id: string;
  date: string;
  demande_sens: "aller" | "retour";
};

/** "1,2 km" en français (virgule décimale). */
function formatKmFr(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

export type DemandePassagerRow = {
  id: string;
  date: string;
  sens: "aller" | "retour";
  pickup_adresse: string;
  statut: "active" | "matched" | "annulee";
  created_at: string;
  culte: { libelle: string; heure: string } | null;
};

const SENS_LABEL: Record<DemandePassagerRow["sens"], string> = {
  aller: "Aller vers le programme",
  retour: "Retour du programme",
};

const STATUT_BADGE: Record<
  DemandePassagerRow["statut"],
  { label: string; tone: "attente" | "succes" | "complet" }
> = {
  active: {
    label: "En attente",
    tone: "attente",
  },
  matched: {
    label: "Conducteur trouvé",
    tone: "succes",
  },
  annulee: {
    label: "Annulée",
    tone: "complet",
  },
};

function formatDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "long",
  });
}

export function MesDemandesSection({
  demandes,
}: {
  demandes: DemandePassagerRow[];
}) {
  return (
    <ul className="mt-3 space-y-3">
      {demandes.map((d) => (
        <DemandeItem key={d.id} demande={d} />
      ))}
    </ul>
  );
}

function DemandeItem({ demande }: { demande: DemandePassagerRow }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const badge = STATUT_BADGE[demande.statut];

  async function annuler() {
    const ok = await confirmToast("Annuler cette demande ?", {
      confirmLabel: "Oui, annuler la demande",
      cancelLabel: "Garder ma demande",
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    const res = await fetch(`/api/demandes/${demande.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Échec de la suppression");
      setDeleting(false);
      return;
    }
    toast.success("Demande annulée");
    startTransition(() => {
      router.refresh();
    });
  }

  const busy = pending || deleting;

  return (
    <li className="rounded-carte border border-creme-200 bg-white p-4 shadow-carte dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-semibold text-ardoise dark:text-slate-100">
              {demande.culte?.libelle ?? "Trajet"}
            </span>
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-ardoise-doux dark:text-slate-300">
            <Calendar className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {formatDate(demande.date)} · {SENS_LABEL[demande.sens]}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{demande.pickup_adresse}</span>
          </div>
          {demande.statut === "active" && (
            <NearestDriver demandeId={demande.id} />
          )}
        </div>
        {demande.statut === "active" && (
          <IconButton
            variant="contour"
            aria-label="Annuler cette demande"
            onClick={() => void annuler()}
            disabled={busy}
            className="hover:bg-erreur-fond hover:text-erreur-texte dark:hover:bg-red-950/40 dark:hover:text-red-300"
            icon={
              busy ? (
                <Loader2 className="size-5 motion-safe:animate-spin" />
              ) : (
                <Trash2 className="size-5" />
              )
            }
          />
        )}
      </div>
    </li>
  );
}

/**
 * Signale au passager une place libre pour sa demande encore active.
 * Charge la suggestion à la volée via l'API et propose un lien pour réserver.
 */
function NearestDriver({ demandeId }: { demandeId: string }) {
  const [loading, setLoading] = useState(true);
  const [best, setBest] = useState<DriverSuggestion | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/demandes/${demandeId}/suggestions`);
        if (!res.ok) return;
        const json = (await res.json()) as { suggestions?: DriverSuggestion[] };
        if (!cancelled) setBest(json.suggestions?.[0] ?? null);
      } catch {
        // suggestion non bloquante : on reste silencieux en cas d'échec réseau
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [demandeId]);

  if (loading) {
    return (
      <div className="mt-2 flex items-center gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
        <Loader2 className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
        <span>Recherche d&apos;un conducteur…</span>
      </div>
    );
  }

  if (!best) {
    return (
      <p className="mt-2 text-sm text-ardoise-pale dark:text-slate-400">
        Pas encore de place ce jour-là. Tu reçois un message dès qu&apos;un conducteur te choisit.
      </p>
    );
  }

  return (
    <div className="mt-2 rounded-bouton border border-emeraude-200 bg-emeraude-50 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/20">
      <div className="flex items-start gap-1.5 text-sm text-emeraude-800 dark:text-emerald-200">
        <Car className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          Une place est libre avec{" "}
          <span className="font-medium">{best.conducteur_prenom}</span>
          {typeof best.detour_km === "number" && ` · à ${formatKmFr(best.detour_km)} de son trajet`}
        </span>
      </div>
      <Link
        href={`/trajets/recherche?culte=${best.culte_id}&date=${best.date}&sens=${best.demande_sens}`}
        className={cn(buttonVariants({ variant: "secondaire", size: "sm" }), "mt-2")}
      >
        Réserver
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
