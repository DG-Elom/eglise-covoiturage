"use client";

import { useRef, useState } from "react";
import { Star, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/avatar";
import { Button, IconButton, Textarea } from "@/components/ui";

type Props = {
  reservationId: string;
  otherName: string;
  otherAvatarUrl: string | null;
  otherPrenom: string;
  onClose: () => void;
  onDone: () => void;
};

export function RateTripModal({
  reservationId,
  otherName,
  otherAvatarUrl,
  otherPrenom,
  onClose,
  onDone,
}: Props) {
  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  function handleBackdropClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === backdropRef.current) onClose();
  }

  async function submit() {
    if (stars === 0) {
      toast.error("Choisis une note avant d'envoyer");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservation_id: reservationId,
          stars,
          comment: comment.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(data.error ?? "Erreur lors de l'envoi");
        setLoading(false);
        return;
      }
      toast.success("Note envoyée !");
      onDone();
    } catch {
      toast.error("Erreur réseau");
      setLoading(false);
    }
  }

  const displayStars = hovered || stars;

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Note ton trajet avec ${otherPrenom}`}
        className="w-full max-w-sm rounded-carte bg-white text-ardoise shadow-flottante dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="flex items-start justify-between gap-3 border-b border-creme-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <Avatar
              photoUrl={otherAvatarUrl}
              prenom={otherPrenom}
              nom={otherName.replace(otherPrenom, "").trim()}
              size="md"
            />
            <h2>
              <span className="block text-sm font-medium text-ardoise-pale dark:text-slate-400">
                Note ton trajet avec
              </span>
              <span className="block text-lg font-bold text-ardoise dark:text-slate-100">{otherPrenom}</span>
            </h2>
          </div>
          <IconButton aria-label="Fermer" onClick={onClose} icon={<X className="size-5" />} />
        </div>

        <div className="space-y-4 px-5 py-4">
          <div role="group" aria-label="Note sur 5" className="flex justify-center gap-1">
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStars(n)}
                onMouseEnter={() => setHovered(n)}
                onMouseLeave={() => setHovered(0)}
                className="inline-flex size-11 items-center justify-center rounded-full transition-transform motion-safe:hover:scale-110"
                aria-label={`${n} étoile${n > 1 ? "s" : ""}`}
                aria-pressed={stars === n}
              >
                <Star
                  aria-hidden="true"
                  className={`size-8 ${
                    n <= displayStars
                      ? "fill-or text-or-600"
                      : "fill-transparent text-ardoise-pale dark:text-slate-400"
                  }`}
                />
              </button>
            ))}
          </div>

          <div>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={500}
              aria-label={`Un mot pour ${otherPrenom} (facultatif)`}
              placeholder={`Un mot pour ${otherPrenom} ?`}
            />
            <p className="mt-1 text-right text-sm text-ardoise-pale dark:text-slate-400">
              {comment.length}/500
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button variant="fantome" size="sm" onClick={onClose}>
              Plus tard
            </Button>
            <Button onClick={submit} disabled={stars === 0} loading={loading}>
              {!loading && <Star className="size-4" aria-hidden="true" />}
              Envoyer
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
