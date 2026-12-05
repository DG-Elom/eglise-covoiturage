"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import {
  DETAIL_MAX,
  LIBELLES_MOTIF,
  motifsPour,
  type MotifAnnulation,
  type RoleAnnulation,
} from "@/lib/annulation";

export type ChoixMotif = { motif: MotifAnnulation | null; detail: string | null };

type Props = {
  open: boolean;
  role: RoleAnnulation;
  titre: string;
  /** Phrase sous le titre (ex. « 2 passagers seront prévenus »). */
  description?: string;
  confirmLabel: string;
  loading?: boolean;
  onConfirm: (choix: ChoixMotif) => void;
  onClose: () => void;
};

/**
 * Choix du motif d'annulation en un ou deux gestes : une puce de motif puis
 * « Confirmer ». Conducteur : motif obligatoire. Passager : facultatif
 * (« Confirmer » actif d'emblée). Texte libre facultatif.
 */
export function MotifAnnulationModal(props: Props) {
  if (!props.open) return null;
  return <Inner {...props} />;
}

function Inner({ role, titre, description, confirmLabel, loading, onConfirm, onClose }: Props) {
  const [motif, setMotif] = useState<MotifAnnulation | null>(null);
  const [detail, setDetail] = useState("");
  const backdropRef = useRef<HTMLDivElement>(null);
  const motifs = motifsPour(role);
  const motifRequis = role === "conducteur";
  const peutConfirmer = !loading && (!motifRequis || motif !== null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!peutConfirmer) return;
    onConfirm({ motif, detail: detail.trim() || null });
  }

  return (
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={titre}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      onClick={(e) => {
        if (e.target === backdropRef.current && !loading) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">{titre}</h2>
            {description && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Fermer"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 px-5 py-4">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              Motif {motifRequis ? "" : <span className="font-normal text-slate-400">(facultatif)</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {motifs.map((m) => {
                const actif = motif === m;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setMotif(actif && !motifRequis ? null : m)}
                    className={`rounded-full border px-3 py-1.5 text-xs transition ${
                      actif
                        ? "border-amber-500 bg-amber-50 font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                        : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-500"
                    }`}
                  >
                    {LIBELLES_MOTIF[m]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="motif-detail"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Précision <span className="font-normal text-slate-400">(facultatif)</span>
            </label>
            <textarea
              id="motif-detail"
              value={detail}
              onChange={(e) => setDetail(e.target.value.slice(0, DETAIL_MAX))}
              rows={2}
              placeholder="Un mot pour l'autre personne…"
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Retour
            </button>
            <button
              type="submit"
              disabled={!peutConfirmer}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Annulation…" : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
