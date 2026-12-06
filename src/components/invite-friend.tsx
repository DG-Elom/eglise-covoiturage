"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Share2, Sparkles, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  buildReferralMessage,
  buildWhatsAppShareUrl,
} from "@/lib/referral";
import { Badge, Button, Card } from "@/components/ui";

type ReferralInfo = {
  code: string;
  link: string;
  parrainages_reussis: number;
  ambassadeur: boolean;
};

export function InviteFriend({ prenom }: { prenom?: string }) {
  const [info, setInfo] = useState<ReferralInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/referral")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((data: ReferralInfo) => {
        if (!cancelled) setInfo(data);
      })
      .catch(() => {
        if (!cancelled) setInfo(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyLink() {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.link);
      setCopied(true);
      toast.success("Lien copié");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Le lien n'a pas pu être copié. Réessaie.");
    }
  }

  function shareWhatsApp() {
    if (!info) return;
    const message = buildReferralMessage(info.link, prenom);
    window.open(buildWhatsAppShareUrl(message), "_blank", "noopener,noreferrer");
  }

  if (loading) {
    return (
      <Card className="flex items-center justify-center" aria-busy="true">
        <Loader2 className="size-5 text-ardoise-pale motion-safe:animate-spin" aria-hidden="true" />
        <span className="sr-only">Chargement de ton lien d&apos;invitation</span>
      </Card>
    );
  }

  if (!info) {
    return (
      <Card className="text-base text-ardoise-pale dark:text-slate-400">
        L&apos;invitation n&apos;est pas disponible pour l&apos;instant. Réessaie plus tard.
      </Card>
    );
  }

  return (
    <Card className="space-y-3 border-emeraude-100 bg-emeraude-50 dark:border-emerald-900/50 dark:bg-emerald-950/20">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ardoise dark:text-slate-100">
          <UserPlus className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
          Inviter un proche
        </h2>
        {info.ambassadeur && (
          <Badge tone="or">
            <Sparkles className="size-4" aria-hidden="true" />
            Ambassadeur
          </Badge>
        )}
      </div>

      <p className="text-base text-ardoise-doux dark:text-slate-300">
        Partage ton lien : d&apos;autres frères et sœurs pourront venir au culte avec nous.
        {info.parrainages_reussis > 0 && (
          <>
            {" "}
            <span className="font-semibold text-emeraude-texte dark:text-emeraude-300">
              {info.parrainages_reussis} personne
              {info.parrainages_reussis > 1 ? "s" : ""} déjà inscrite
              {info.parrainages_reussis > 1 ? "s" : ""} grâce à toi. Merci !
            </span>
          </>
        )}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={shareWhatsApp} className="flex-1">
          <Share2 className="size-5" aria-hidden="true" />
          Inviter sur WhatsApp
        </Button>
        <Button variant="secondaire" onClick={() => void copyLink()}>
          {copied ? <Check className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
          {copied ? "Copié !" : "Copier le lien"}
        </Button>
      </div>
    </Card>
  );
}
