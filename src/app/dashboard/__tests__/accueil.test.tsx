import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProchainsCultes, type CulteAVenir } from "../prochains-cultes";
import { RemerciementsSection } from "../remerciements-section";

const dimanche: CulteAVenir = {
  id: "c-dim",
  libelle: "Culte du dimanche",
  jourLabel: "dimanche 13 décembre",
  date: "2026-12-13",
  heure: "10h00",
  estEvenement: false,
  places: 4,
  trajets: 2,
  jeConduis: false,
  offreConnue: true,
};
const priere: CulteAVenir = {
  ...dimanche,
  id: "c-priere",
  libelle: "Soirée de prière",
  jourLabel: "Demain",
  date: "2026-12-10",
  heure: "19h00",
  places: 0,
  trajets: 0,
};

describe("ProchainsCultes", () => {
  it("met le prochain culte en avant avec l'offre et un lien direct présélectionné", () => {
    render(<ProchainsCultes cultes={[dimanche, priere]} peutConduire={false} peutVoyager />);
    expect(screen.getByRole("heading", { name: "Culte du dimanche" })).toBeTruthy();
    expect(screen.getByText("4 places libres · 2 trajets proposés")).toBeTruthy();
    const trouver = screen.getByRole("link", { name: "Trouver une place pour Culte du dimanche, dimanche 13 décembre" });
    expect(trouver.getAttribute("href")).toBe("/trajets/recherche?culte=c-dim&date=2026-12-13");
    expect(screen.getByText("Pas encore de trajet proposé")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Proposer des places/ })).toBeNull();
  });

  it("propose des places au conducteur, sauf s'il conduit déjà ce jour-là", () => {
    render(
      <ProchainsCultes cultes={[{ ...dimanche, jeConduis: true }, priere]} peutConduire peutVoyager={false} />,
    );
    expect(screen.getByText("Tu conduis")).toBeTruthy();
    const liens = screen.getAllByRole("link", { name: /Proposer des places/ });
    expect(liens).toHaveLength(1);
    expect(liens[0].getAttribute("href")).toBe("/trajets/nouveau?culte=c-priere&date=2026-12-10");
    expect(screen.queryByRole("link", { name: /Trouver une place/ })).toBeNull();
  });

  it("ne dit pas « pas encore de trajet » au conducteur qui est seul à conduire", () => {
    render(
      <ProchainsCultes
        cultes={[{ ...dimanche, jeConduis: true, trajets: 0, places: 0 }]}
        peutConduire
        peutVoyager={false}
      />,
    );
    expect(screen.getByText("Ton trajet est le seul proposé pour l'instant")).toBeTruthy();
    expect(screen.queryByText("Pas encore de trajet proposé")).toBeNull();
  });

  it("masque l'offre quand la lecture des places a échoué, sans annoncer 0 place", () => {
    render(
      <ProchainsCultes cultes={[{ ...dimanche, offreConnue: false }]} peutConduire={false} peutVoyager />,
    );
    expect(screen.queryByText(/libres?|proposés?|complet/)).toBeNull();
    expect(screen.getByRole("link", { name: /Trouver une place/ })).toBeTruthy();
  });

  it("affiche un état vide chaleureux sans culte programmé", () => {
    render(<ProchainsCultes cultes={[]} peutConduire peutVoyager />);
    expect(screen.getByText("Pas de culte programmé pour l'instant")).toBeTruthy();
  });
});

describe("RemerciementsSection", () => {
  it("ne montre rien sans compteur ni remerciement", () => {
    const { container } = render(<RemerciementsSection personnesAmenees={0} mercis={[]} userId="u1" />);
    expect(container.innerHTML).toBe("");
  });

  it("montre le compteur et les remerciements reçus", () => {
    render(
      <RemerciementsSection
        personnesAmenees={12}
        userId="u1"
        mercis={[
          {
            id: "t1",
            message: "Merci pour dimanche !",
            created_at: "2026-12-06T10:00:00Z",
            auteur: { id: "a1", prenom: "Gracia", nom: "D.", photo_url: null },
          },
        ]}
      />,
    );
    expect(screen.getByText("Tu as amené 12 personnes au culte")).toBeTruthy();
    expect(screen.getByText("Gracia te dit merci")).toBeTruthy();
    expect(screen.getByText("« Merci pour dimanche ! »")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Voir tous mes remerciements" }).getAttribute("href")).toBe("/u/u1");
  });
});
