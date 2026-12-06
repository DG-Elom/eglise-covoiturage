"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Toggle } from "@/components/toggle";
import type { NotifPrefs } from "@/lib/notification-preferences";

type AllPrefs = NotifPrefs & { sms_enabled: boolean };

type KindConfig = {
  kind: keyof AllPrefs;
  label: string;
  description?: string;
  adminOnly?: boolean;
};

const KINDS: KindConfig[] = [
  { kind: "reminder_2h", label: "Rappel 2 h avant le trajet" },
  { kind: "imminent_departure", label: "Rappel 15 min avant le départ" },
  { kind: "new_request", label: "Nouvelle demande de place" },
  { kind: "decision", label: "Réponse à ta demande" },
  { kind: "trajet_cancelled", label: "Trajet annulé ou horaire changé" },
  { kind: "new_message", label: "Nouveau message" },
  { kind: "thanks_received", label: "Mot de remerciement reçu" },
  { kind: "weekly_summary_admin", label: "Résumé de la semaine (admin)", adminOnly: true },
  {
    kind: "engagement_relance",
    label: "Petits coups de pouce pour démarrer",
    description:
      "3 messages au plus, pendant tes 2 premières semaines, pour t'aider à trouver ton premier trajet.",
  },
];

const DEFAULT_PREFS: AllPrefs = {
  reminder_2h: true,
  imminent_departure: true,
  new_request: true,
  decision: true,
  trajet_cancelled: true,
  new_message: true,
  thanks_received: true,
  weekly_summary_admin: true,
  engagement_relance: true,
  sms_enabled: true,
};

type Props = {
  userId: string;
  isAdmin: boolean;
};

export function NotificationPreferences({ userId, isAdmin }: Props) {
  const [prefs, setPrefs] = useState<AllPrefs>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<keyof AllPrefs | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setPrefs({
            reminder_2h: data.reminder_2h,
            imminent_departure: data.imminent_departure,
            new_request: data.new_request,
            decision: data.decision,
            trajet_cancelled: data.trajet_cancelled,
            new_message: data.new_message,
            thanks_received: data.thanks_received,
            weekly_summary_admin: data.weekly_summary_admin,
            engagement_relance: data.engagement_relance ?? true,
            sms_enabled: data.sms_enabled ?? true,
          });
        }
        setLoading(false);
      });
  }, [userId]);

  async function toggle(kind: keyof AllPrefs) {
    const next = !prefs[kind];
    setPrefs((prev) => ({ ...prev, [kind]: next }));
    setSaving(kind);

    const supabase = createClient();
    const row = { user_id: userId, [kind]: next } as unknown as {
      user_id: string;
    } & Record<keyof AllPrefs, boolean>;
    const { error } = await supabase
      .from("notification_preferences")
      .upsert(row, { onConflict: "user_id" });

    setSaving(null);

    if (error) {
      setPrefs((prev) => ({ ...prev, [kind]: !next }));
      toast.error("Ton choix n'a pas été enregistré. Réessaie.");
    } else {
      toast.success(next ? "Activé" : "Désactivé", { duration: 1500 });
    }
  }

  const visibleKinds = KINDS.filter((k) => !k.adminOnly || isAdmin);

  const smsEnabled = prefs.sms_enabled;
  const smsSaving = saving === "sms_enabled";

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-ardoise dark:text-slate-100">Sur ton téléphone</h3>

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {visibleKinds.map((k) => (
              <div key={k.kind} className="h-6 rounded bg-creme-200 motion-safe:animate-pulse dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          <ul className="space-y-4">
            {visibleKinds.map(({ kind, label, description }) => {
              const enabled = prefs[kind];
              const isSaving = saving === kind;
              return (
                <li key={kind} className="flex items-start justify-between gap-4">
                  <div className="flex flex-col">
                    <span className="text-base text-ardoise-doux dark:text-slate-300">{label}</span>
                    {description && (
                      <span className="mt-0.5 max-w-xs text-sm text-ardoise-pale dark:text-slate-400">
                        {description}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5">
                    <Toggle
                      checked={enabled}
                      disabled={isSaving}
                      onChange={() => void toggle(kind)}
                      aria-label={label}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t border-creme-200 pt-5 dark:border-slate-800">
        <h3 className="text-base font-semibold text-ardoise dark:text-slate-100">Par SMS</h3>
        {loading ? (
          <div className="h-6 rounded bg-creme-200 motion-safe:animate-pulse dark:bg-slate-800" />
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-base text-ardoise-doux dark:text-slate-300">
                SMS pour l&apos;essentiel
              </span>
              <span className="mt-0.5 max-w-xs text-sm text-ardoise-pale dark:text-slate-400">
                Demande acceptée et rappel 2 h avant. Utile quand les notifications ne passent pas (iPhone surtout).
              </span>
            </div>
            <div className="mt-0.5">
              <Toggle
                checked={smsEnabled}
                disabled={smsSaving}
                onChange={() => void toggle("sms_enabled")}
                aria-label="SMS pour l'essentiel"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
