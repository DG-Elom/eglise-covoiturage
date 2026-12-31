"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, Hourglass, MapPin, Phone, RotateCcw, Send, Trash2, X } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { Badge, Button, Card, IconButton, type BadgeTone } from "@/components/ui";
import { confirmToast } from "@/lib/confirm";
import { displayName } from "@/lib/display-name";
import { formatDistance } from "@/lib/distance";
import { humanizeApiError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { grouper, ongletDe, type DemandeAdmin, type Onglet } from "./_logic";

const ONGLETS: Array<{ value: Onglet; label: string; vide: string }> = [
  { value: "a_placer", label: "À placer", vide: "Personne n'attend de place. Tout le monde est servi." },
  { value: "placee", label: "Placées", vide: "Aucune demande placée pour l'instant." },
  { value: "passee", label: "Passées sans place", vide: "Aucune demande n'est restée sans place." },
  { value: "annulee", label: "Annulées", vide: "Aucune demande annulée." },
];

const STATUT: Record<Onglet, { label: string; tone: BadgeTone }> = {
  a_placer: { label: "À placer", tone: "attente" },
  placee: { label: "Placée", tone: "succes" },
  passee: { label: "Sans place", tone: "erreur" },
  annulee: { label: "Annulée", tone: "complet" },
};

const SENS_LABEL = { aller: "Aller", retour: "Retour" } as const;
const NB_OFFRES = 3;

function formatJour(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatMoment(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

type Bilan = { conducteurs: number; emails: number; pushs: number };

async function relancer(demandeIds?: string[]): Promise<boolean> {
  try {
    const res = await fetch("/api/admin/demandes/relancer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(demandeIds ? { demandeIds } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<Bilan> & { error?: string };
    if (!res.ok) {
      toast.error(humanizeApiError(data.error));
      return false;
    }
    if (!data.conducteurs) {
      toast.error("Aucun conducteur n'a pu être joint (ni e-mail, ni notification).");
      return false;
    }
    toast.success(
      `${pluriel(data.conducteurs, "conducteur")} prévenu${data.conducteurs > 1 ? "s" : ""} : ${pluriel(data.emails ?? 0, "e-mail")}, ${pluriel(data.pushs ?? 0, "notification")}.`,
    );
    return true;
  } catch {
    toast.error("Pas de connexion. Vérifie ton réseau et réessaie.");
    return false;
  }
}

export function DemandesListe({
  demandes,
  aujourdhui,
}: {
  demandes: DemandeAdmin[];
  aujourdhui: string;
}) {
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("a_placer");
  const [relance, setRelance] = useState(false);

  const parOnglet = useMemo(() => {
    const res: Record<Onglet, DemandeAdmin[]> = { a_placer: [], placee: [], passee: [], annulee: [] };
    for (const d of demandes) res[ongletDe(d, aujourdhui)].push(d);
    return res;
  }, [demandes, aujourdhui]);

  const aPlacer = parOnglet.a_placer;
  const avecOffre = aPlacer.filter((d) => d.offres.length > 0).length;
  const jamaisSignalees = aPlacer.filter((d) => d.alertes.conducteurs === 0).length;
  const groupes = grouper(parOnglet[onglet], onglet !== "a_placer");

  async function toutRelancer() {
    const ok = await confirmToast(
      `Prévenir les conducteurs pour ${aPlacer.length > 1 ? `les ${aPlacer.length} demandes` : "la demande"} à placer ? Chacun reçoit un seul message.`,
      { confirmLabel: "Prévenir" },
    );
    if (!ok) return;
    setRelance(true);
    if (await relancer()) router.refresh();
    setRelance(false);
  }

  return (
    <div className="space-y-5">
      {aPlacer.length > 0 && (
        <Card className="space-y-3">
          <p className="text-lg font-bold text-ardoise dark:text-slate-100">
            {aPlacer.length > 1
              ? `${aPlacer.length} demandes attendent une place`
              : "1 demande attend une place"}
          </p>
          <ul className="space-y-1 text-base text-ardoise-doux dark:text-slate-300">
            <li>
              {avecOffre === 0
                ? "Aucune voiture n'a encore de place."
                : `${avecOffre} ${avecOffre > 1 ? "peuvent" : "peut"} être placée${avecOffre > 1 ? "s" : ""} tout de suite dans une voiture qui a de la place.`}
            </li>
            {jamaisSignalees > 0 && (
              <li>
                {jamaisSignalees === 1
                  ? "1 demande n'a encore été signalée à aucun conducteur."
                  : `${jamaisSignalees} demandes n'ont encore été signalées à aucun conducteur.`}
              </li>
            )}
          </ul>
          <Button onClick={() => void toutRelancer()} loading={relance} className="w-full sm:w-auto">
            {!relance && <BellRing className="size-4" aria-hidden="true" />}
            Prévenir les conducteurs
          </Button>
        </Card>
      )}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer les demandes">
        {ONGLETS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={onglet === value}
            onClick={() => setOnglet(value)}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-pastille px-4 text-sm font-medium transition",
              onglet === value
                ? "bg-ardoise text-white dark:bg-emeraude-600"
                : "border border-creme-300 bg-white text-ardoise-doux hover:bg-creme-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
            )}
          >
            {label} <span className="tabular-nums opacity-75">{parOnglet[value].length}</span>
          </button>
        ))}
      </div>

      {groupes.length === 0 ? (
        <Card className="text-center text-base text-ardoise-pale dark:text-slate-400">
          {ONGLETS.find((o) => o.value === onglet)?.vide}
        </Card>
      ) : (
        groupes.map((g) => (
          <section key={g.cle} aria-labelledby={`groupe-${g.cle}`} className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2
                id={`groupe-${g.cle}`}
                className="text-lg font-bold text-ardoise first-letter:uppercase dark:text-slate-100"
              >
                {formatJour(g.date)}
              </h2>
              <span className="text-base text-ardoise-pale dark:text-slate-400">
                {g.culte?.libelle ?? "Programme"}
                {g.culte?.heure ? `, ${g.culte.heure.slice(0, 5)}` : ""}
              </span>
              <span className="flex gap-2">
                <Badge tone="neutre">{pluriel(g.demandes.length, "demande")}</Badge>
                {onglet === "a_placer" && (
                  <Badge tone={g.placesLibres > 0 ? "succes" : "complet"}>
                    {g.placesLibres > 0
                      ? `${pluriel(g.placesLibres, "place")} libre${g.placesLibres > 1 ? "s" : ""}`
                      : "Aucune place libre"}
                  </Badge>
                )}
              </span>
            </div>
            <ul className="grid gap-3 lg:grid-cols-2">
              {g.demandes.map((d) => (
                <DemandeCarte key={d.id} demande={d} onglet={onglet} aujourdhui={aujourdhui} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function DemandeCarte({
  demande,
  onglet,
  aujourdhui,
}: {
  demande: DemandeAdmin;
  onglet: Onglet;
  aujourdhui: string;
}) {
  const router = useRouter();
  const [enCours, setEnCours] = useState<string | null>(null);
  const [toutesOffres, setToutesOffres] = useState(false);
  const p = demande.passager;
  const nom = p ? displayName(p.prenom, p.nom) : "Membre";
  const statut = STATUT[onglet];
  const offres = toutesOffres ? demande.offres : demande.offres.slice(0, NB_OFFRES);

  async function executer(cle: string, action: () => Promise<boolean>) {
    setEnCours(cle);
    const ok = await action();
    setEnCours(null);
    if (ok) router.refresh();
  }

  async function proposer(offre: DemandeAdmin["offres"][number]) {
    const ok = await confirmToast(
      `Proposer ${nom} à ${offre.conducteur} ? La personne reçoit un message et peut accepter ou refuser.`,
      { confirmLabel: "Proposer" },
    );
    if (!ok) return;
    await executer(offre.trajet_instance_id, async () => {
      try {
        const res = await fetch(`/api/demandes/${demande.id}/placer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trajet_instance_id: offre.trajet_instance_id }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; statut?: string };
        if (!res.ok) {
          toast.error(humanizeApiError(data.error));
          return res.status === 409;
        }
        toast.success(
          data.statut === "accepted"
            ? `${nom} a sa place dans ta voiture.`
            : `Proposition envoyée à ${offre.conducteur}.`,
        );
        return true;
      } catch {
        toast.error("Pas de connexion. Vérifie ton réseau et réessaie.");
        return false;
      }
    });
  }

  async function changerStatut(nouveau: "active" | "annulee") {
    const ok = await confirmToast(
      nouveau === "annulee"
        ? `Annuler la demande de ${nom} ? Les conducteurs ne la verront plus.`
        : `Remettre la demande de ${nom} à placer ?`,
      nouveau === "annulee"
        ? { confirmLabel: "Annuler la demande", cancelLabel: "Garder", destructive: true }
        : { confirmLabel: "Remettre à placer" },
    );
    if (!ok) return;
    await executer("statut", async () => {
      const { error } = await createClient()
        .from("demandes_passager")
        .update({ statut: nouveau })
        .eq("id", demande.id);
      if (error) toast.error(humanizeApiError(error));
      else toast.success(nouveau === "annulee" ? "Demande annulée" : "Demande remise à placer");
      return !error;
    });
  }

  async function supprimer() {
    const ok = await confirmToast(`Supprimer définitivement la demande de ${nom} ?`, {
      confirmLabel: "Supprimer",
      cancelLabel: "Garder",
      destructive: true,
    });
    if (!ok) return;
    await executer("supprimer", async () => {
      const { error } = await createClient().from("demandes_passager").delete().eq("id", demande.id);
      if (error) toast.error(humanizeApiError(error));
      else toast.success("Demande supprimée");
      return !error;
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-carte border border-creme-200 bg-white p-4 shadow-carte dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <Avatar userId={p?.id} photoUrl={p?.photo_url ?? null} prenom={p?.prenom} nom={p?.nom ?? ""} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-semibold text-ardoise dark:text-slate-100">{nom}</span>
            <Badge tone="neutre">{SENS_LABEL[demande.sens]}</Badge>
            <Badge tone={statut.tone}>{statut.label}</Badge>
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-ardoise-doux dark:text-slate-300">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {demande.pickup_adresse}
          </p>
          {demande.notes && (
            <p className="mt-1 text-sm italic text-ardoise-pale dark:text-slate-400">« {demande.notes} »</p>
          )}
          <p className="mt-1 text-sm text-ardoise-pale dark:text-slate-400">
            Demandée le {formatMoment(demande.created_at)}
          </p>
        </div>
      </div>

      {onglet === "placee" && (
        <p className="text-sm text-ardoise-doux dark:text-slate-300">
          {demande.conducteur ? (
            <>
              Avec <span className="font-semibold">{demande.conducteur}</span>
            </>
          ) : (
            "Marquée placée à la main : aucun conducteur enregistré."
          )}
        </p>
      )}

      {onglet === "a_placer" && (
        <div className="space-y-2">
          <p className="flex items-start gap-1.5 text-sm text-ardoise-pale dark:text-slate-400">
            <BellRing className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {demande.alertes.dernier
              ? `${pluriel(demande.alertes.conducteurs, "conducteur")} prévenu${demande.alertes.conducteurs > 1 ? "s" : ""}, dernier envoi le ${formatMoment(demande.alertes.dernier)}`
              : "Aucun conducteur prévenu pour l'instant"}
          </p>
          {demande.enAttenteDe.length > 0 && (
            <p className="flex items-start gap-1.5 text-sm font-medium text-attente-texte dark:text-orange-300">
              <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              On attend la réponse de {demande.enAttenteDe.join(", ")}
            </p>
          )}
          {offres.map((o) => (
            <Button
              key={o.trajet_instance_id}
              variant="secondaire"
              size="sm"
              fullWidth
              className="justify-start py-2 text-left"
              onClick={() => void proposer(o)}
              loading={enCours === o.trajet_instance_id}
              disabled={enCours !== null}
            >
              {enCours !== o.trajet_instance_id && (
                <Send className="size-4 shrink-0 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
              )}
              <span className="min-w-0">
                Proposer à {o.conducteur}
                <span className="block font-normal text-ardoise-pale dark:text-slate-400">
                  {pluriel(o.places_restantes, "place")}
                  {o.distance_km !== null && `, à ${formatDistance(o.distance_km)}`}
                </span>
              </span>
            </Button>
          ))}
          {demande.offres.length > offres.length && (
            <Button variant="fantome" size="sm" fullWidth onClick={() => setToutesOffres(true)}>
              Voir {pluriel(demande.offres.length - offres.length, "autre")} conducteur
              {demande.offres.length - offres.length > 1 ? "s" : ""}
            </Button>
          )}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2">
        {p?.telephone && (
          <a
            href={`tel:${p.telephone}`}
            aria-label={`Appeler ${nom}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-bouton px-3 text-sm font-semibold text-emeraude-texte hover:bg-creme-100 dark:text-emeraude-300 dark:hover:bg-slate-800"
          >
            <Phone className="size-4" aria-hidden="true" />
            Appeler
          </a>
        )}
        {onglet === "a_placer" && (
          <Button
            variant="fantome"
            size="sm"
            onClick={() => void executer("relance", () => relancer([demande.id]))}
            loading={enCours === "relance"}
            disabled={enCours !== null}
          >
            {enCours !== "relance" && <BellRing className="size-4" aria-hidden="true" />}
            Relancer
          </Button>
        )}
        {onglet === "placee" && !demande.conducteur && demande.date >= aujourdhui && (
          <Button
            variant="fantome"
            size="sm"
            onClick={() => void changerStatut("active")}
            disabled={enCours !== null}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Remettre à placer
          </Button>
        )}
        <span className="ml-auto flex gap-1">
          {onglet === "a_placer" && (
            <IconButton
              aria-label={`Annuler la demande de ${nom}`}
              icon={<X className="size-5" />}
              onClick={() => void changerStatut("annulee")}
              disabled={enCours !== null}
            />
          )}
          <IconButton
            aria-label={`Supprimer la demande de ${nom}`}
            icon={<Trash2 className="size-5" />}
            className="hover:bg-erreur-fond hover:text-erreur-texte dark:hover:bg-red-950/40 dark:hover:text-red-300"
            onClick={() => void supprimer()}
            disabled={enCours !== null}
          />
        </span>
      </div>
    </li>
  );
}
