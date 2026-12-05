"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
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
          <IconButton
            onClick={onClose}
            disabled={loading}
            aria-label="Fermer"
            icon={<X className="size-5" />}
            className="-mr-2 -mt-1"
          />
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
                    className={`min-h-11 rounded-full border px-4 py-2 text-sm transition ${
                      actif
                        ? "border-corail bg-corail-50 font-semibold text-corail-texte dark:bg-orange-950/40 dark:text-orange-200"
                        : "border-creme-300 bg-white text-ardoise-doux hover:border-ardoise-pale dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-500"
                    }`}
                  >
                    {LIBELLES_MOTIF[m]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <Field id="motif-detail" label="Précision" optional>
            <Textarea
              id="motif-detail"
              value={detail}
              onChange={(e) => setDetail(e.target.value.slice(0, DETAIL_MAX))}
              rows={2}
              placeholder="Un mot pour l'autre personne…"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondaire" onClick={onClose} disabled={loading}>
              Retour
            </Button>
            <Button type="submit" variant="danger" disabled={!peutConfirmer} loading={loading}>
              {loading ? "Annulation…" : confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
