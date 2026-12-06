"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  Car,
  Calendar,
  Search,
  Ban,
  CheckCircle2,
  Trash2,
  BarChart3,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";
import { confirmToast } from "@/lib/confirm";
import { formatProgramme } from "@/lib/dates";
import { displayName } from "@/lib/display-name";
import type { TrajetRow } from "./page";
const SENS_LABEL: Record<string, string> = {
  aller: "Aller",
  retour: "Retour",
  aller_retour: "Aller-retour",
};

function instancesFuturesCount(
  instances: TrajetRow["trajets_instances"],
  today: string,
): number {
  return instances.filter((i) => !i.annule_par_conducteur && i.date >= today)
    .length;
}

function SensBadge({ sens }: { sens: TrajetRow["sens"] }) {
  const colors: Record<TrajetRow["sens"], string> = {
    aller:
      "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200",
    retour:
      "bg-violet-100 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200",
    aller_retour:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${colors[sens]}`}
    >
      {SENS_LABEL[sens]}
    </span>
  );
}

function ActifBadge({ actif }: { actif: boolean }) {
  if (actif) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
        <CheckCircle2 className="size-3" />
        Actif
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
      <Ban className="size-3" />
      Inactif
    </span>
  );
}

type SortKey =
  | "conducteur"
  | "depart_adresse"
  | "culte"
  | "heure_depart"
  | "sens"
  | "places_total"
  | "rayon_detour_km"
  | "futures"
  | "actif"
  | "created_at";
type SortDir = "asc" | "desc";

function compareStrings(a: string, b: string): number {
  return a.localeCompare(b, "fr", { sensitivity: "base" });
}

function SortHeader({
  label,
  sortKey,
  align,
  currentSort,
  onToggle,
}: {
  label: React.ReactNode;
  sortKey: SortKey;
  align?: "left" | "center";
  currentSort: { key: SortKey; dir: SortDir };
  onToggle: (key: SortKey) => void;
}) {
  const active = currentSort.key === sortKey;
  const Icon = !active ? ArrowUpDown : currentSort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onToggle(sortKey)}
      className={`inline-flex items-center gap-1 font-medium transition hover:text-slate-900 dark:hover:text-slate-100 ${
        active ? "text-slate-900 dark:text-slate-100" : ""
      } ${align === "center" ? "justify-center" : ""}`}
    >
      {label}
      <Icon className={`size-3 ${active ? "" : "opacity-40"}`} />
    </button>
  );
}

function TrajetActions({
  t,
  isLoading,
  onToggle,
  onDelete,
}: {
  t: TrajetRow;
  isLoading: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Link
        href={`/admin/trajets/${t.id}`}
        title="Statistiques détaillées"
        className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition dark:text-slate-500 dark:hover:bg-blue-950/40 dark:hover:text-blue-400"
      >
        <BarChart3 className="size-4" />
      </Link>
      <button
        type="button"
        onClick={onToggle}
        disabled={isLoading}
        title={t.actif ? "Désactiver" : "Activer"}
        className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-50 transition dark:text-slate-500 dark:hover:bg-amber-950/40 dark:hover:text-amber-300"
      >
        {t.actif ? <Ban className="size-4" /> : <CheckCircle2 className="size-4" />}
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={isLoading}
        title="Supprimer"
        className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition dark:text-slate-500 dark:hover:bg-red-950/40 dark:hover:text-red-400"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

function TrajetCard({
  t,
  futuresCount,
  isLoading,
  onToggle,
  onDelete,
}: {
  t: TrajetRow;
  futuresCount: number;
  isLoading: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex min-w-0 items-start gap-3">
        <Avatar
          userId={t.conducteur?.id}
          photoUrl={t.conducteur?.photo_url}
          prenom={t.conducteur?.prenom}
          nom={t.conducteur?.nom}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-slate-900 dark:text-slate-100">
              {t.conducteur
                ? displayName(t.conducteur.prenom, t.conducteur.nom)
                : "—"}
            </span>
            <ActifBadge actif={t.actif} />
            <SensBadge sens={t.sens} />
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {t.depart_adresse}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.culte ? (
              <>
                {t.culte.libelle} ·{" "}
                {formatProgramme({
                  jours_semaine: t.culte.jours_semaine,
                  date_debut: t.culte.date_debut,
                  date_fin: t.culte.date_fin,
                  jour_semaine: t.culte.jour_semaine,
                })}{" "}
                · {t.heure_depart.slice(0, 5)}
              </>
            ) : (
              t.heure_depart.slice(0, 5)
            )}
          </div>
          <div className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
            {t.places_total} place{t.places_total !== 1 ? "s" : ""} · {t.rayon_detour_km} km ·{" "}
            {futuresCount} future{futuresCount !== 1 ? "s" : ""}
          </div>
        </div>
      </div>
      <TrajetActions
        t={t}
        isLoading={isLoading}
        onToggle={onToggle}
        onDelete={onDelete}
      />
    </li>
  );
}

export function TrajetsTable({ trajets }: { trajets: TrajetRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filterActif, setFilterActif] = useState<"all" | "actif" | "inactif">(
    "all",
  );
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      // Defaut : numerique/date = desc (recent/grand en haut), texte = asc
      const numericKeys: SortKey[] = [
        "places_total",
        "rayon_detour_km",
        "futures",
        "created_at",
      ];
      setSortDir(numericKeys.includes(key) ? "desc" : "asc");
    }
  }

  const filtered = trajets.filter((t) => {
    const q = search.toLowerCase();
    const matchSearch =
      q === "" ||
      t.depart_adresse.toLowerCase().includes(q) ||
      (t.conducteur?.prenom ?? "").toLowerCase().includes(q) ||
      (t.conducteur?.nom ?? "").toLowerCase().includes(q);
    const matchActif =
      filterActif === "all" ||
      (filterActif === "actif" && t.actif) ||
      (filterActif === "inactif" && !t.actif);
    return matchSearch && matchActif;
  });

  const sorted = [...filtered].sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    switch (sortKey) {
      case "conducteur": {
        const an = a.conducteur ? `${a.conducteur.prenom} ${a.conducteur.nom}` : "";
        const bn = b.conducteur ? `${b.conducteur.prenom} ${b.conducteur.nom}` : "";
        return compareStrings(an, bn) * dir;
      }
      case "depart_adresse":
        return compareStrings(a.depart_adresse, b.depart_adresse) * dir;
      case "culte": {
        const al = a.culte?.libelle ?? "";
        const bl = b.culte?.libelle ?? "";
        return compareStrings(al, bl) * dir;
      }
      case "heure_depart":
        return compareStrings(a.heure_depart, b.heure_depart) * dir;
      case "sens":
        return compareStrings(a.sens, b.sens) * dir;
      case "places_total":
        return (a.places_total - b.places_total) * dir;
      case "rayon_detour_km":
        return (a.rayon_detour_km - b.rayon_detour_km) * dir;
      case "futures":
        return (
          instancesFuturesCount(a.trajets_instances, today) -
          instancesFuturesCount(b.trajets_instances, today)
        ) * dir;
      case "actif":
        return ((a.actif ? 1 : 0) - (b.actif ? 1 : 0)) * dir;
      case "created_at":
        return compareStrings(a.created_at, b.created_at) * dir;
      default:
        return 0;
    }
  });

  const currentSort = { key: sortKey, dir: sortDir };

  async function toggleActif(trajet: TrajetRow) {
    const action = trajet.actif ? "Désactiver" : "Activer";
    const ok = await confirmToast(`${action} ce trajet ?`, {
      confirmLabel: action,
      destructive: trajet.actif,
    });
    if (!ok) return;

    setLoadingId(trajet.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("trajets")
      .update({ actif: !trajet.actif } as never)
      .eq("id", trajet.id);
    setLoadingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(trajet.actif ? "Trajet désactivé" : "Trajet activé");
    router.refresh();
  }

  async function deleteTrajet(trajet: TrajetRow) {
    const ok = await confirmToast(
      "Supprimer définitivement ce trajet ? Toutes les instances et réservations associées seront supprimées.",
      { confirmLabel: "Supprimer", destructive: true },
    );
    if (!ok) return;

    setLoadingId(trajet.id);
    const supabase = createClient();
    const { error } = await supabase
      .from("trajets")
      .delete()
      .eq("id", trajet.id);
    setLoadingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Trajet supprimé");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Rechercher par adresse ou conducteur…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-sm placeholder-slate-400 focus:border-emerald-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:placeholder-slate-500 dark:focus:border-emerald-600"
          />
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 overflow-hidden shrink-0">
          {(["all", "actif", "inactif"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setFilterActif(v)}
              className={`px-3 py-2 text-xs transition ${
                filterActif === v
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {v === "all" ? "Tous" : v === "actif" ? "Actifs" : "Inactifs"}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          Aucun trajet trouvé.
        </p>
      ) : (
        <>
        <ul className="space-y-2 sm:hidden">
          {sorted.map((t) => {
            const futuresCount = instancesFuturesCount(t.trajets_instances, today);
            return (
              <TrajetCard
                key={t.id}
                t={t}
                futuresCount={futuresCount}
                isLoading={loadingId === t.id}
                onToggle={() => toggleActif(t)}
                onDelete={() => deleteTrajet(t)}
              />
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block dark:border-slate-700 dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500 uppercase tracking-wide dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                <th className="px-4 py-3">
                  <SortHeader label="Conducteur" sortKey="conducteur" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3">
                  <SortHeader label="Adresse départ" sortKey="depart_adresse" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3">
                  <SortHeader label="Programme" sortKey="culte" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3">
                  <SortHeader label="Heure départ" sortKey="heure_depart" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3">
                  <SortHeader label="Sens" sortKey="sens" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-center">
                  <SortHeader label="Places" sortKey="places_total" align="center" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-center">
                  <SortHeader label="Rayon km" sortKey="rayon_detour_km" align="center" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 text-center">
                  <SortHeader
                    label={
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3" />
                        Futures
                      </span>
                    }
                    sortKey="futures"
                    align="center"
                    currentSort={currentSort}
                    onToggle={toggleSort}
                  />
                </th>
                <th className="px-4 py-3">
                  <SortHeader label="Statut" sortKey="actif" currentSort={currentSort} onToggle={toggleSort} />
                </th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sorted.map((t) => {
                const futuresCount = instancesFuturesCount(
                  t.trajets_instances,
                  today,
                );
                const isLoading = loadingId === t.id;
                return (
                  <tr
                    key={t.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar
                          userId={t.conducteur?.id}
                          photoUrl={t.conducteur?.photo_url}
                          prenom={t.conducteur?.prenom}
                          nom={t.conducteur?.nom}
                          size="sm"
                        />
                        <span className="font-medium whitespace-nowrap">
                          {t.conducteur
                            ? displayName(t.conducteur.prenom, t.conducteur.nom)
                            : "—"}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-48">
                      <span
                        className="block truncate text-slate-600 dark:text-slate-300"
                        title={t.depart_adresse}
                      >
                        {t.depart_adresse}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {t.culte ? (
                        <div>
                          <div className="font-medium">{t.culte.libelle}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {formatProgramme({
                              jours_semaine: t.culte.jours_semaine,
                              date_debut: t.culte.date_debut,
                              date_fin: t.culte.date_fin,
                              jour_semaine: t.culte.jour_semaine,
                            })}{" "}
                            · {t.culte.heure.slice(0, 5)}
                          </div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {t.heure_depart.slice(0, 5)}
                    </td>
                    <td className="px-4 py-3">
                      <SensBadge sens={t.sens} />
                    </td>
                    <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">
                      {t.places_total}
                    </td>
                    <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">
                      {t.rayon_detour_km}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`font-medium ${
                          futuresCount > 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-slate-400"
                        }`}
                      >
                        {futuresCount}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <ActifBadge actif={t.actif} />
                    </td>
                    <td className="px-4 py-3">
                      <TrajetActions
                        t={t}
                        isLoading={isLoading}
                        onToggle={() => toggleActif(t)}
                        onDelete={() => deleteTrajet(t)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
            <Car className="mr-1 inline size-3" />
            {filtered.length} trajet{filtered.length !== 1 ? "s" : ""}
            {filtered.length !== trajets.length
              ? ` / ${trajets.length} au total`
              : ""}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
