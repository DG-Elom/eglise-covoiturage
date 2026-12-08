"use client";

import { useState } from "react";
import { AlertTriangle, Phone, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui";

export function SosButton({
  emergencyName,
  emergencyPhone,
}: {
  emergencyName?: string | null;
  emergencyPhone?: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="danger"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label="SOS, numéros d'urgence"
      >
        <AlertTriangle className="size-4" aria-hidden="true" />
        SOS
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="titre-sos"
            className="w-full max-w-sm rounded-carte bg-white p-5 shadow-flottante dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                id="titre-sos"
                className="flex items-center gap-2 text-lg font-bold text-erreur-texte dark:text-red-300"
              >
                <AlertTriangle className="size-5" aria-hidden="true" />
                Urgence
              </h2>
              <IconButton aria-label="Fermer" onClick={() => setOpen(false)} icon={<X className="size-5" />} />
            </div>
            <p className="mt-2 text-base text-ardoise-doux dark:text-slate-300">
              En cas de danger immédiat, appelle directement les services d&apos;urgence.
            </p>

            <div className="mt-4 space-y-2">
              <SosLink
                tel="112"
                label="112"
                sublabel="Numéro d'urgence européen"
                tone="red"
              />
              <SosLink
                tel="17"
                label="17"
                sublabel="Police / Gendarmerie"
                tone="slate"
              />
              <SosLink
                tel="15"
                label="15"
                sublabel="SAMU"
                tone="slate"
              />
              <SosLink
                tel="18"
                label="18"
                sublabel="Pompiers"
                tone="slate"
              />
              {emergencyPhone && (
                <SosLink
                  tel={emergencyPhone}
                  label={emergencyName ?? "Contact perso"}
                  sublabel={emergencyPhone}
                  tone="emerald"
                />
              )}
            </div>

            {!emergencyPhone && (
              <p className="mt-4 text-sm text-ardoise-pale dark:text-slate-400">
                Tu n&apos;as pas configuré de contact d&apos;urgence. Va dans ton
                profil pour en ajouter un.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SosLink({
  tel,
  label,
  sublabel,
  tone,
}: {
  tel: string;
  label: string;
  sublabel: string;
  tone: "red" | "slate" | "emerald";
}) {
  const cls =
    tone === "red"
      ? "border-red-300 bg-red-50 text-red-900 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100 dark:hover:bg-red-900/40"
      : tone === "emerald"
        ? "border-emeraude-300 bg-emeraude-50 text-emeraude-900 hover:bg-emeraude-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100 dark:hover:bg-emerald-900/40"
        : "border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-100 dark:hover:bg-slate-700";
  return (
    <a
      href={`tel:${tel}`}
      className={`flex min-h-14 items-center gap-3 rounded-bouton border p-3 transition motion-safe:active:scale-[0.98] ${cls}`}
    >
      <Phone className="size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold leading-tight">{label}</p>
        <p className="text-sm">{sublabel}</p>
      </div>
    </a>
  );
}
