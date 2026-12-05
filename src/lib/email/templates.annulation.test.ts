import { describe, it, expect } from "vitest";
import {
  escapeHtml,
  emailTrajetAnnuleParConducteur,
  emailReservationAnnuleeParPassager,
  emailHoraireModifie,
} from "./templates";

const commun = {
  passagerPrenom: "Léa",
  passagerNom: "M.",
  conducteurPrenom: "Paul",
  conducteurNom: "D.",
  programmeLibelle: "Culte (dimanche)",
  date: "dimanche 7 décembre",
  heure: "10:00",
  sens: "aller" as const,
  pickupAdresse: "",
  departAdresse: "",
  appUrl: "https://exemple.test",
};

describe("escapeHtml", () => {
  it("neutralise les balises", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;",
    );
  });
});

describe("emailTrajetAnnuleParConducteur", () => {
  it("affiche le motif échappé", () => {
    const { subject, html } = emailTrajetAnnuleParConducteur({
      ...commun,
      motif: "Autre — <b>panne</b>",
    });
    expect(subject).toBe("Trajet annulé pour le dimanche 7 décembre");
    expect(html).toContain("Motif");
    expect(html).toContain("&lt;b&gt;panne&lt;/b&gt;");
    expect(html).not.toContain("<b>panne</b>");
  });

  it("sans motif : pas de ligne Motif (rétro-compatible)", () => {
    const { html } = emailTrajetAnnuleParConducteur(commun);
    expect(html).not.toContain(">Motif<");
  });
});

describe("emailReservationAnnuleeParPassager", () => {
  it("prévient le conducteur que la place est libre", () => {
    const { subject, html } = emailReservationAnnuleeParPassager({
      conducteurPrenom: "Paul",
      passagerPrenom: "Léa",
      passagerNom: "M.",
      programmeLibelle: "Culte",
      date: "dimanche 7 décembre",
      heure: "10:00",
      sens: "retour",
      motif: "Malade",
      appUrl: "https://exemple.test",
    });
    expect(subject).toBe("Léa a annulé sa réservation du dimanche 7 décembre");
    expect(html).toContain("Bonjour Paul");
    expect(html).toContain("place est de nouveau libre");
    expect(html).toContain("Malade");
    expect(html).toContain("https://exemple.test/dashboard");
  });
});

describe("emailHoraireModifie", () => {
  it("donne l'ancien et le nouvel horaire", () => {
    const { subject, html } = emailHoraireModifie({
      passagerPrenom: "Léa",
      conducteurPrenom: "Paul",
      conducteurNom: "D.",
      programmeLibelle: "Culte",
      date: "dimanche 7 décembre",
      sens: "aller",
      ancienneHeure: "08:30",
      nouvelleHeure: "09:00",
      appUrl: "https://exemple.test",
    });
    expect(subject).toBe("Nouvel horaire de départ pour le dimanche 7 décembre");
    expect(html).toContain("08:30");
    expect(html).toContain("09:00");
  });
});
