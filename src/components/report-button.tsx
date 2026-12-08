"use client";

import { useId, useRef, useState } from "react";
import { Check, Flag, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, IconButton, Textarea, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

const MOTIFS = [
  "Comportement inapproprié",
  "Pas venu / pas présent",
  "Conduite dangereuse",
  "Hygiène / propreté",
  "Autre",
] as const;

type Props = {
  reservationId: string;
  cibleId: string;
  cibleNom: string;
};

export function ReportButton({ reservationId, cibleId, cibleNom }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [motif, setMotif] = useState<string>(MOTIFS[0]);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const descriptionId = useId();

  function open() {
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
    setMotif(MOTIFS[0]);
    setDescription("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      toast.error("Session expirée");
      return;
    }
    const { error } = await supabase.from("signalements").insert({
      auteur_id: user.id,
      cible_id: cibleId,
      reservation_id: reservationId,
      motif,
      description: description.trim() || null,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Signalement envoyé. Un admin va l'examiner.");
    close();
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        className={cn(
          buttonVariants({ variant: "fantome", size: "sm" }),
          "text-ardoise-pale hover:bg-erreur-fond hover:text-erreur-texte dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-300",
        )}
      >
        <Flag className="size-4" aria-hidden="true" />
        Signaler
      </button>

      <dialog
        ref={dialogRef}
        onClose={close}
        aria-label={`Signaler ${cibleNom}`}
        className="m-auto rounded-carte bg-white p-0 text-ardoise shadow-flottante backdrop:bg-black/40 backdrop:backdrop-blur-sm dark:bg-slate-900 dark:text-slate-100"
      >
        <form onSubmit={submit} className="w-[min(440px,calc(100vw-32px))] space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ardoise dark:text-slate-100">
                Signaler {cibleNom}
              </h2>
              <p className="mt-0.5 text-sm text-ardoise-pale dark:text-slate-400">
                Le signalement reste confidentiel et sera examiné par un admin.
              </p>
            </div>
            <IconButton aria-label="Fermer" onClick={close} icon={<X className="size-5" />} />
          </div>

          <fieldset>
            <legend className="text-base font-medium text-ardoise-doux dark:text-slate-300">Motif</legend>
            <div className="mt-2 space-y-2">
              {MOTIFS.map((m) => (
                <label
                  key={m}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-bouton border px-3 py-2 text-base transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emeraude-700",
                    motif === m
                      ? "border-emeraude-700 bg-emeraude-50 font-semibold text-ardoise dark:border-emeraude-400 dark:bg-emerald-950/40 dark:text-slate-100"
                      : "border-creme-300 hover:bg-creme-100 dark:border-slate-700 dark:hover:bg-slate-800",
                  )}
                >
                  <input
                    type="radio"
                    name="motif"
                    checked={motif === m}
                    onChange={() => setMotif(m)}
                    className="sr-only"
                  />
                  {m}
                  {motif === m && (
                    <Check className="size-5 shrink-0 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                  )}
                </label>
              ))}
            </div>
          </fieldset>

          <Field id={descriptionId} label="Description" optional>
            <Textarea
              id={descriptionId}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Quelques détails pour aider l'admin…"
            />
            <p className="mt-1 text-right text-sm text-ardoise-pale dark:text-slate-400">
              {description.length}/500
            </p>
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondaire" onClick={close} disabled={loading}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" loading={loading}>
              {!loading && <Flag className="size-4" aria-hidden="true" />}
              Envoyer
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
