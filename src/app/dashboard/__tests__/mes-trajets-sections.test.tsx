import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ConducteurSection, type ConducteurTrajet } from "../conducteur-section";
import { PassagerSection, type PassagerReservation } from "../passager-section";
import { MesDemandesSection, type DemandePassagerRow } from "../mes-demandes-section";
import { confirmToast } from "@/lib/confirm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/confirm", () => ({ confirmToast: vi.fn(async () => false) }));
vi.mock("@/components/avatar", () => ({ Avatar: () => null }));
vi.mock("@/components/passager-tracking", () => ({ PassagerTracking: () => null }));
vi.mock("@/components/passager-route-view", () => ({ PassagerRouteView: () => null }));
vi.mock("@/components/report-button", () => ({ ReportButton: () => null }));
vi.mock("@/components/rate-trip-modal", () => ({ RateTripModal: () => null }));
vi.mock("@/components/send-thanks-modal", () => ({ SendThanksModal: () => null }));
vi.mock("@/components/optimized-route-card", () => ({ OptimizedRouteCard: () => null }));
vi.mock("@/components/conducteur-tracking", () => ({ ConducteurTracking: () => null }));
vi.mock("@/components/motif-annulation-modal", () => ({ MotifAnnulationModal: () => null }));
vi.mock("@/components/profile-rating-badge", () => ({ ProfileRatingBadge: () => null }));

/** Cible tactile de 44 px : bouton du design system ou bouton icône. */
function cible44(el: HTMLElement): boolean {
  return /\b(min-h-11|size-11|min-h-12)\b/.test(el.className);
}

function jour(decalage: number): string {
  return new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const marie = { id: "p1", prenom: "Marie", nom: "D.", telephone: "0611223344", photo_url: null };

function trajet(instances: ConducteurTrajet["trajets_instances"]): ConducteurTrajet {
  return {
    id: "t1",
    depart_adresse: "1 rue de la Gare, Metz",
    sens: "aller",
    places_total: 3,
    rayon_detour_km: 5,
    heure_depart: "09:15:00",
    cultes: { libelle: "Culte du dimanche", jour_semaine: 0, jours_semaine: [0], heure: "10:00:00" },
    trajets_instances: instances,
  };
}

function resaConducteur(
  statut: ConducteurTrajet["trajets_instances"][number]["reservations"][number]["statut"],
) {
  return {
    id: `r-${statut}`,
    statut,
    sens: "aller" as const,
    pickup_adresse: "5 rue des Roses, Metz",
    demande_le: "2026-12-01T10:00:00Z",
    passager: marie,
  };
}

describe("Je conduis : cibles tactiles et lisibilité", () => {
  it("donne 44 px aux actions d'un passager accepté et une pastille lisible", () => {
    const { container } = render(
      <ConducteurSection
        trajets={[trajet([{ id: "i1", date: jour(5), annule_par_conducteur: false, reservations: [resaConducteur("accepted")] }])]}
        alreadyRatedIds={[]}
        passagerRatings={new Map()}
        myPrenom="Elom"
      />,
    );
    for (const nom of ["0611223344", "SMS", "Discuter"]) {
      expect(cible44(screen.getByRole("link", { name: nom })), nom).toBe(true);
    }
    for (const nom of ["Itinéraire", "Remettre en attente", "Reproduire 4 semaines"]) {
      expect(cible44(screen.getByRole("button", { name: nom })), nom).toBe(true);
    }
    expect(screen.getByRole("button", { name: "Reproduire 4 semaines" }).className).toContain("bg-emeraude-700");
    expect(container.innerHTML).not.toContain("text-xs");
    expect(container.innerHTML).not.toContain("text-[10px]");
  });

  it("donne 44 px à « Effectué » et « Pas venu » sur une date passée", () => {
    render(
      <ConducteurSection
        trajets={[trajet([{ id: "i0", date: jour(-3), annule_par_conducteur: false, reservations: [resaConducteur("accepted")] }])]}
        alreadyRatedIds={[]}
        passagerRatings={new Map()}
        myPrenom="Elom"
      />,
    );
    const replie = screen.getAllByRole("button").find((b) => b.getAttribute("aria-expanded") === "false");
    expect(replie).toBeTruthy();
    expect(cible44(replie!)).toBe(true);
    fireEvent.click(replie!);
    for (const nom of ["Effectué", "Pas venu"]) {
      expect(cible44(screen.getByRole("button", { name: nom })), nom).toBe(true);
    }
  });
});

function resaPassager(statut: PassagerReservation["statut"]): PassagerReservation {
  return {
    id: `r-${statut}`,
    statut,
    sens: "aller",
    pickup_adresse: "5 rue des Roses, Metz",
    demande_le: "2026-12-01T10:00:00Z",
    trajets_instances: {
      id: "i1",
      date: jour(5),
      trajet_id: "t1",
      trajets: {
        depart_adresse: "1 rue de la Gare, Metz",
        heure_depart: "09:15:00",
        cultes: { libelle: "Culte du dimanche", heure: "10:00:00" },
        conducteur: {
          id: "c1",
          prenom: "Paul",
          nom: "M.",
          telephone: "0699887766",
          voiture_modele: "Clio",
          voiture_couleur: "grise",
          voiture_photo_url: null,
          photo_url: null,
        },
      },
    },
  };
}

describe("Mes places réservées : cibles tactiles et lisibilité", () => {
  it("donne 44 px aux contacts du conducteur, à « Noter » et à « Remercier »", () => {
    const { container } = render(
      <PassagerSection
        reservations={[resaPassager("accepted"), resaPassager("pending"), resaPassager("completed")]}
        alreadyRatedIds={[]}
        myPrenom="Elom"
        myNom="G."
        myPhotoUrl={null}
      />,
    );
    for (const nom of ["0699887766", "SMS", "Discuter"]) {
      expect(cible44(screen.getByRole("link", { name: nom })), nom).toBe(true);
    }
    for (const nom of ["Noter ton trajet", "Remercier"]) {
      expect(cible44(screen.getByRole("button", { name: nom })), nom).toBe(true);
    }
    // L'attente utilise le corail du design system, pas l'ambre.
    expect(screen.getByText("En attente de la réponse du conducteur.").className).toContain("corail");
    expect(container.innerHTML).not.toContain("text-xs");
    expect(container.innerHTML).not.toContain("amber");
  });
});

const demande: DemandePassagerRow = {
  id: "d1",
  date: "2026-12-13",
  sens: "aller",
  pickup_adresse: "5 rue des Roses, Metz",
  statut: "active",
  created_at: "2026-12-01T10:00:00Z",
  culte: { libelle: "Culte du dimanche", heure: "10:00:00" },
};

describe("Mes demandes publiées : cibles tactiles et confirmation", () => {
  it("donne 44 px à la corbeille et nomme clairement les deux choix de la confirmation", () => {
    const { container } = render(<MesDemandesSection demandes={[demande]} />);
    const corbeille = screen.getByRole("button", { name: "Annuler cette demande" });
    expect(cible44(corbeille)).toBe(true);
    fireEvent.click(corbeille);
    expect(confirmToast).toHaveBeenCalledWith(
      "Annuler cette demande ?",
      expect.objectContaining({ confirmLabel: "Oui, annuler la demande", cancelLabel: "Garder ma demande" }),
    );
    expect(container.innerHTML).not.toContain("text-xs");
    expect(container.innerHTML).not.toContain("text-[10px]");
  });

  it("donne 44 px au lien « Réserver » d'une place libre", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          suggestions: [
            {
              trajet_id: "t1",
              detour_km: 1.2,
              depart_adresse: "x",
              places_restantes: 2,
              conducteur_prenom: "Paul",
              culte_id: "c1",
              date: "2026-12-13",
              demande_sens: "aller",
            },
          ],
        }),
      })),
    );
    render(<MesDemandesSection demandes={[demande]} />);
    const reserver = await screen.findByRole("link", { name: /Réserver/ });
    expect(cible44(reserver)).toBe(true);
    expect(reserver.getAttribute("href")).toBe("/trajets/recherche?culte=c1&date=2026-12-13&sens=aller");
    expect(screen.getByText(/Une place est libre avec/).textContent).toContain("Paul · à 1,2 km de son trajet");
  });

  it("dit au passager où en est sa demande quand aucune place n'est libre", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ suggestions: [] }) })));
    render(<MesDemandesSection demandes={[demande]} />);
    expect(await screen.findByText(/Pas encore de place ce jour-là/)).toBeTruthy();
  });
});
