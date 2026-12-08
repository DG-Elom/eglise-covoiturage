"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Square } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { shouldUpsert } from "@/lib/track-throttle";
import { Button } from "@/components/ui";
import type { RealtimeChannel } from "@supabase/supabase-js";

const TRACK_THROTTLE_MS = 10_000;

export function ConducteurTracking({
  trajetInstanceId,
}: {
  trajetInstanceId: string;
}) {
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastUpsertTsRef = useRef<number | null>(null);

  function stop() {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (channelRef.current) {
      channelRef.current.unsubscribe();
      channelRef.current = null;
    }
    setActive(false);
  }

  useEffect(() => stop, []);

  function start() {
    if (!navigator.geolocation) {
      toast.error("Géolocalisation non supportée");
      return;
    }
    setStarting(true);
    const supabase = createClient();
    const channel = supabase.channel(`trajet-${trajetInstanceId}`, {
      // Canal privé : seuls le conducteur et ses passagers acceptés y accèdent
      // (politiques realtime.messages, migration v49).
      config: { private: true, broadcast: { self: false } },
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setStarting(false);
        setActive(true);
        toast.success("Position partagée avec les passagers");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setStarting(false);
        toast.error("Échec de la connexion temps réel");
        stop();
      }
    });
    channelRef.current = channel;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        channel.send({
          type: "broadcast",
          event: "pos",
          payload: { lat, lng, accuracy: pos.coords.accuracy, ts: Date.now() },
        });

        const now = Date.now();
        if (!shouldUpsert(lastUpsertTsRef.current, now, TRACK_THROTTLE_MS)) {
          return;
        }
        lastUpsertTsRef.current = now;

        void supabase.auth.getUser().then(({ data }) => {
          const conducteurId = data.user?.id;
          if (!conducteurId) return;
          void supabase.from("track_positions").upsert(
            {
              trajet_instance_id: trajetInstanceId,
              conducteur_id: conducteurId,
              lat,
              lng,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "trajet_instance_id" },
          );
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          toast.error("Autorise la géolocalisation pour partager ta position");
        } else {
          toast.error(`GPS: ${err.message}`);
        }
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  }

  if (active) {
    return (
      <Button
        variant="secondaire"
        size="sm"
        onClick={stop}
        className="text-erreur-texte dark:text-red-400"
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-erreur motion-safe:animate-pulse" />
        <Square className="size-4" aria-hidden="true" />
        Arrêter le partage
      </Button>
    );
  }

  return (
    <Button size="sm" onClick={start} loading={starting}>
      {!starting && <MapPin className="size-4" aria-hidden="true" />}
      Démarrer le trajet
    </Button>
  );
}
