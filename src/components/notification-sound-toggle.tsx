"use client";

import { useSyncExternalStore } from "react";
import { Bell, BellOff } from "lucide-react";
import { Toggle } from "@/components/toggle";
import { isSoundEnabled, playNotifSound, setSoundEnabled, STORAGE_KEY } from "@/lib/notification-sound";

const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
};
const getSnapshot = () => (isSoundEnabled() ? "1" : "0");
const getServerSnapshot = () => "1";

export function NotificationSoundToggle() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const enabled = snapshot === "1";

  function toggle() {
    const next = !enabled;
    setSoundEnabled(next);
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
    if (next) void playNotifSound("notif");
  }

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        {enabled ? (
          <Bell className="mt-0.5 size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
        ) : (
          <BellOff className="mt-0.5 size-5 text-ardoise-pale dark:text-slate-400" aria-hidden="true" />
        )}
        <div>
          <h3 className="text-base font-semibold text-ardoise dark:text-slate-100">Sons de notification</h3>
          <p className="mt-0.5 text-sm text-ardoise-pale dark:text-slate-400">
            Un son court à chaque demande, réponse, message ou rappel.
          </p>
        </div>
      </div>
      <Toggle checked={enabled} onChange={toggle} aria-label="Sons de notification" />
    </div>
  );
}
