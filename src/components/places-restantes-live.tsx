"use client";

import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { SeatDots } from "@/components/ui/seat-dots";

export type PlacesColor = "emerald" | "amber" | "red";

export function getPlacesColor(restantes: number): PlacesColor {
  if (restantes === 0) return "red";
  if (restantes === 1) return "amber";
  return "emerald";
}

export function getPlacesLabel(restantes: number, total: number): string {
  if (restantes === 0) return "Complet";
  return `${restantes}/${total} place${restantes > 1 ? "s" : ""}`;
}

type Props = {
  trajetInstanceId: string;
  placesTotal: number;
  initialPlacesRestantes?: number;
  /** Appelé à chaque nouvelle valeur (initiale puis temps réel). */
  onChange?: (restantes: number) => void;
};

const toneMap: Record<PlacesColor, BadgeTone> = {
  emerald: "succes",
  amber: "or",
  red: "complet",
};

export function PlacesRestantesLive({
  trajetInstanceId,
  placesTotal,
  initialPlacesRestantes,
  onChange,
}: Props) {
  const [restantes, setRestantes] = useState<number>(
    initialPlacesRestantes ?? placesTotal,
  );
  const [flash, setFlash] = useState(false);
  const prevRef = useRef(restantes);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    onChangeRef.current?.(restantes);
  }, [restantes]);

  useEffect(() => {
    let cancelled = false;

    async function fetchInitial() {
      if (initialPlacesRestantes !== undefined) return;
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc(
          "instance_places_restantes" as never,
          { p_instance_id: trajetInstanceId } as never,
        );
        if (!cancelled && !error && typeof data === "number") {
          setRestantes(data);
          prevRef.current = data;
        }
      } catch {
        // fallback silencieux
      }
    }

    void fetchInitial();

    const supabase = createClient();
    const channel = supabase
      .channel(`places-${trajetInstanceId}`, { config: { private: true } })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "reservations",
          filter: `trajet_instance_id=eq.${trajetInstanceId}`,
        },
        async () => {
          if (cancelled) return;
          try {
            const { data, error } = await supabase.rpc(
              "instance_places_restantes" as never,
              { p_instance_id: trajetInstanceId } as never,
            );
            if (cancelled || error) return;
            const next = typeof data === "number" ? data : placesTotal;
            if (next < prevRef.current) {
              setFlash(true);
              setTimeout(() => {
                if (!cancelled) setFlash(false);
              }, 800);
            }
            prevRef.current = next;
            setRestantes(next);
          } catch {
            // fallback silencieux
          }
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [trajetInstanceId, placesTotal, initialPlacesRestantes]);

  const color = getPlacesColor(restantes);
  const label = getPlacesLabel(restantes, placesTotal);

  return (
    <Badge
      tone={toneMap[color]}
      title="Mis à jour en temps réel"
      className={cn("transition-colors", flash && "motion-safe:animate-pulse")}
    >
      <Users className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
      <SeatDots
        size="sm"
        total={placesTotal}
        prises={placesTotal - restantes}
        className="ml-0.5"
      />
    </Badge>
  );
}
