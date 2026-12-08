import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConducteurTracking } from "./conducteur-tracking";
import { PassagerTracking } from "./passager-tracking";
import { PassagerRouteView } from "./passager-route-view";
import { OptimizedRouteCard } from "./optimized-route-card";
import { SosButton } from "./sos-button";

const canal = { on: () => canal, subscribe: () => canal, unsubscribe: () => undefined, send: () => undefined };
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: () => canal,
    // Requête jamais résolue : le composant reste sur son état de chargement.
    from: () => ({ select: () => ({ eq: () => ({ eq: () => new Promise(() => undefined) }) }) }),
  }),
}));
vi.mock("@/components/map", () => ({ Map: () => null }));
vi.mock("@/components/avatar", () => ({ Avatar: () => null }));
vi.mock("@/lib/mapbox", () => ({
  geocodeAddress: vi.fn(async () => [{ lat: 49.1, lng: 6.1 }]),
  getOptimizedRoute: vi.fn(async () => ({
    orderedIndices: [0, 1, 2],
    geometry: { type: "LineString", coordinates: [[6.1, 49.1], [6.2, 49.2]] },
    legs: [
      { durationSec: 300, distanceKm: 2 },
      { durationSec: 600, distanceKm: 5 },
    ],
    totalDurationSec: 900,
    totalDistanceKm: 7,
  })),
}));

/** Cible tactile de 44 px : bouton du design system ou bouton icône. */
function cible44(el: HTMLElement): boolean {
  return /\b(min-h-11|size-11|min-h-12)\b/.test(el.className);
}
const PETIT = /text-xs|text-\[1[01]px\]/;

afterEach(cleanup);

describe("Suivi du trajet : cibles tactiles et lisibilité", () => {
  it("conducteur : « Démarrer le trajet » est un bouton primaire de 44 px", () => {
    render(<ConducteurTracking trajetInstanceId="i1" />);
    const demarrer = screen.getByRole("button", { name: "Démarrer le trajet" });
    expect(cible44(demarrer)).toBe(true);
    expect(demarrer.className).toContain("bg-emeraude-700");
  });

  it("passager : alerte sonore, partage et SOS font 44 px, sans texte de 12 px ou moins", () => {
    const { container } = render(
      <PassagerTracking
        trajetInstanceId="i1"
        reservationId="r1"
        reservationStatut="accepted"
        pickupAdresse="5 rue des Roses, Metz"
      />,
    );
    for (const nom of [/Activer l'alerte sonore/, /Partager mon trajet en live/, /SOS/]) {
      expect(cible44(screen.getByRole("button", { name: nom })), String(nom)).toBe(true);
    }
    expect(screen.getByRole("status").textContent).toContain("En attente du démarrage du conducteur");
    expect(container.innerHTML).not.toMatch(PETIT);
  });

  it("SOS : la fenêtre est annoncée, se ferme par un bouton de 44 px et reste lisible", () => {
    render(<SosButton emergencyName={null} emergencyPhone={null} />);
    fireEvent.click(screen.getByRole("button", { name: /SOS/ }));
    const fenetre = screen.getByRole("dialog", { name: "Urgence" });
    expect(cible44(screen.getByRole("button", { name: "Fermer" }))).toBe(true);
    expect(screen.getByRole("link", { name: /112/ }).getAttribute("href")).toBe("tel:112");
    expect(fenetre.innerHTML).not.toMatch(PETIT);
  });
});

describe("Itinéraire : lisibilité", () => {
  it("affiche les étapes et l'heure d'arrivée sans texte de 12 px ou moins", async () => {
    const { container } = render(
      <OptimizedRouteCard
        conducteurAdresse="1 rue de la Gare, Metz"
        heureDepart="09:15:00"
        passengers={[
          { reservationId: "r1", prenom: "Marie", nom: "D.", photoUrl: null, pickupAdresse: "5 rue des Roses, Metz" },
        ]}
        eglisePos={{ lat: 49.146943, lng: 6.175955 }}
        egliseLabel="ICC Metz"
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Calcul de l'itinéraire optimal");
    expect(container.innerHTML).not.toMatch(PETIT);
    expect(await screen.findByRole("heading", { name: "Itinéraire optimisé" })).toBeTruthy();
    expect(screen.getByText("Marie")).toBeTruthy();
    expect(screen.getByText("15 min · 7.0 km")).toBeTruthy();
    expect(container.innerHTML).not.toMatch(PETIT);
  });

  it("passager : l'attente de l'itinéraire est annoncée et lisible", () => {
    const { container } = render(
      <PassagerRouteView
        trajetInstanceId="i1"
        conducteurAdresse="1 rue de la Gare, Metz"
        heureDepart="09:15:00"
        myReservationId="r1"
        myPrenom="Elom"
        myNom="G."
        myPhotoUrl={null}
        myPickupAdresse="5 rue des Roses, Metz"
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Chargement de l'itinéraire");
    expect(container.innerHTML).not.toMatch(PETIT);
  });
});
