"use client";

import { useEffect, useState, type ComponentType } from "react";

export type MapMarker = {
  lat: number;
  lng: number;
  color?: string;
  label?: string;
};

export type MapCircle = {
  lat: number;
  lng: number;
  radiusKm: number;
};

export type MapRoute = {
  coordinates: [number, number][]; // [lng, lat][]
  corridorKm?: number; // largeur de la zone de matching (visuelle)
};

export type MapProps = {
  center?: [number, number];
  zoom?: number;
  markers?: MapMarker[];
  circle?: MapCircle;
  route?: MapRoute;
  onClick?: (lng: number, lat: number) => void;
  className?: string;
};

export const DEFAULT_CLASS = "h-96 w-full rounded-xl overflow-hidden";

// mapbox-gl pèse environ 470 Ko compressés : il n'est chargé que lorsqu'une carte s'affiche.
export function Map(props: MapProps) {
  const [Canvas, setCanvas] = useState<ComponentType<MapProps> | null>(null);

  useEffect(() => {
    void import("./map-canvas").then((m) => setCanvas(() => m.MapCanvas));
  }, []);

  if (!Canvas) return <div className={props.className ?? DEFAULT_CLASS} />;
  return <Canvas {...props} />;
}
