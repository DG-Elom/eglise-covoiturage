type ReservationEmailData = {
  passagerPrenom: string;
  passagerNom: string;
  conducteurPrenom: string;
  conducteurNom: string;
  conducteurTelephone?: string;
  voitureModele?: string | null;
  voitureCouleur?: string | null;
  programmeLibelle: string;
  date: string;
  heure: string;
  sens: "aller" | "retour";
  pickupAdresse: string;
  departAdresse: string;
  appUrl: string;
};

const SENS_LABEL = { aller: "Aller", retour: "Retour" } as const;

function shell(title: string, content: string) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;padding:24px;margin:0;color:#0f172a;">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
<div style="padding:24px 24px 16px;">
<div style="font-size:13px;color:#64748b;margin-bottom:4px;">Covoiturage ICC Metz</div>
<h1 style="margin:0;font-size:20px;">${title}</h1>
</div>
<div style="padding:0 24px 24px;font-size:14px;line-height:1.6;">
${content}
</div>
</div>
<p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:16px;">Cet email t'est envoyé par Covoiturage ICC Metz.</p>
</body></html>`;
}

function infoBox(rows: Array<[string, string]>) {
  return `<table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:8px;margin:16px 0;">
${rows
  .map(
    ([k, v]) =>
      `<tr><td style="padding:8px 12px;color:#64748b;width:140px;">${k}</td><td style="padding:8px 12px;font-weight:500;">${v}</td></tr>`,
  )
  .join("")}
</table>`;
}

function btn(href: string, label: string) {
  return `<p style="margin:20px 0 0;"><a href="${href}" style="display:inline-block;background:#0f172a;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:500;">${label}</a></p>`;
}

export function emailNouvelleReservation(d: ReservationEmailData) {
  const subject = `Nouvelle demande de ${d.passagerPrenom}`;
  const html = shell(
    "Nouvelle demande de covoiturage",
    `<p>Bonjour ${d.conducteurPrenom},</p>
<p><strong>${d.passagerPrenom} ${d.passagerNom}</strong> souhaite rejoindre ton trajet :</p>
${infoBox([
  ["Programme", d.programmeLibelle],
  ["Date", `${d.date} · ${d.heure}`],
  ["Sens", SENS_LABEL[d.sens]],
  ["Pickup", d.pickupAdresse],
])}
<p>Connecte-toi pour accepter ou refuser la demande.</p>
${btn(`${d.appUrl}/dashboard`, "Voir la demande")}`,
  );
  return { subject, html };
}

export function emailReservationAcceptee(d: ReservationEmailData) {
  const subject = `${d.conducteurPrenom} t'emmène`;
  const voiture = d.voitureModele
    ? `${d.voitureModele}${d.voitureCouleur ? ` · ${d.voitureCouleur}` : ""}`
    : "—";
  const html = shell(
    "Ta demande est acceptée 🎉",
    `<p>Bonjour ${d.passagerPrenom},</p>
<p>Bonne nouvelle : <strong>${d.conducteurPrenom} ${d.conducteurNom}</strong> t'emmène !</p>
${infoBox([
  ["Programme", d.programmeLibelle],
  ["Date", `${d.date} · ${d.heure}`],
  ["Sens", SENS_LABEL[d.sens]],
  ["Conducteur", `${d.conducteurPrenom} ${d.conducteurNom}`],
  ["Téléphone", d.conducteurTelephone ?? "—"],
  ["Voiture", voiture],
  ["Pickup", d.pickupAdresse],
])}
${btn(`${d.appUrl}/dashboard`, "Voir le détail")}`,
  );
  return { subject, html };
}

export function emailReservationRefusee(d: ReservationEmailData) {
  const subject = `Demande non retenue`;
  const html = shell(
    "Demande non retenue",
    `<p>Bonjour ${d.passagerPrenom},</p>
<p>${d.conducteurPrenom} ${d.conducteurNom} ne peut pas t'emmener pour le ${d.date}.</p>
<p>Tu peux essayer un autre conducteur sur le même créneau.</p>
${btn(`${d.appUrl}/trajets/recherche`, "Chercher un autre trajet")}`,
  );
  return { subject, html };
}

type BugReportEmailData = {
  auteurPrenom: string;
  auteurNom: string;
  categorie: string;
  description: string;
  pageUrl: string | null;
  date: string;
  appUrl: string;
};

const CATEGORIE_LABEL: Record<string, string> = {
  crash: "L'app plante",
  affichage: "Problème d'affichage",
  fonctionnalite: "Fonctionnalité cassée",
  performance: "Lenteur",
  autre: "Autre",
};

export function emailNouveauBugReport(d: BugReportEmailData) {
  const subject = `[Bug] ${CATEGORIE_LABEL[d.categorie] ?? d.categorie} signalé par ${d.auteurPrenom}`;
  const html = shell(
    "Nouveau bug signalé",
    `<p><strong>${d.auteurPrenom} ${d.auteurNom}</strong> a signalé un bug :</p>
${infoBox([
  ["Reporter", `${d.auteurPrenom} ${d.auteurNom}`],
  ["Catégorie", CATEGORIE_LABEL[d.categorie] ?? d.categorie],
  ["Page", d.pageUrl ?? "—"],
  ["Date", d.date],
])}
<p style="background:#f8fafc;border-radius:8px;padding:12px;font-size:14px;white-space:pre-wrap;">${d.description}</p>
${btn(`${d.appUrl}/admin/bugs`, "Voir les bugs")}`,
  );
  return { subject, html };
}

/** Échappe un texte saisi par un membre (motif libre) avant insertion HTML. */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function emailTrajetAnnuleParConducteur(
  d: ReservationEmailData & { motif?: string | null },
) {
  const subject = `Trajet annulé pour le ${d.date}`;
  const rows: Array<[string, string]> = [
    ["Programme", d.programmeLibelle],
    ["Date", `${d.date} · ${d.heure}`],
    ["Sens", SENS_LABEL[d.sens]],
  ];
  if (d.motif) rows.push(["Motif", escapeHtml(d.motif)]);
  const html = shell(
    "Le conducteur a annulé",
    `<p>Bonjour ${d.passagerPrenom},</p>
<p><strong>${d.conducteurPrenom} ${d.conducteurNom}</strong> ne peut finalement pas conduire le ${d.date}.</p>
${infoBox(rows)}
<p>Tu peux chercher un autre conducteur sur le même créneau.</p>
${btn(`${d.appUrl}/trajets/recherche`, "Chercher un autre trajet")}`,
  );
  return { subject, html };
}

type AnnulationPassagerEmailData = {
  conducteurPrenom: string;
  passagerPrenom: string;
  passagerNom: string;
  programmeLibelle: string;
  date: string;
  heure: string;
  sens: "aller" | "retour";
  motif?: string | null;
  appUrl: string;
};

export function emailReservationAnnuleeParPassager(d: AnnulationPassagerEmailData) {
  const subject = `${d.passagerPrenom} a annulé sa réservation du ${d.date}`;
  const rows: Array<[string, string]> = [
    ["Programme", d.programmeLibelle],
    ["Date", `${d.date} · ${d.heure}`],
    ["Sens", SENS_LABEL[d.sens]],
  ];
  if (d.motif) rows.push(["Motif", escapeHtml(d.motif)]);
  const html = shell(
    "Réservation annulée",
    `<p>Bonjour ${d.conducteurPrenom},</p>
<p><strong>${d.passagerPrenom} ${d.passagerNom}</strong> a annulé sa réservation. La place est de nouveau libre.</p>
${infoBox(rows)}
${btn(`${d.appUrl}/dashboard`, "Voir mes trajets")}`,
  );
  return { subject, html };
}

type HoraireModifieEmailData = {
  passagerPrenom: string;
  conducteurPrenom: string;
  conducteurNom: string;
  programmeLibelle: string;
  date: string;
  sens: "aller" | "retour";
  ancienneHeure: string;
  nouvelleHeure: string;
  appUrl: string;
};

export function emailHoraireModifie(d: HoraireModifieEmailData) {
  const subject = `Nouvel horaire de départ pour le ${d.date}`;
  const html = shell(
    "L'horaire du trajet a changé",
    `<p>Bonjour ${d.passagerPrenom},</p>
<p><strong>${d.conducteurPrenom} ${d.conducteurNom}</strong> a modifié l'heure de départ de ton trajet.</p>
${infoBox([
  ["Programme", d.programmeLibelle],
  ["Date", d.date],
  ["Sens", SENS_LABEL[d.sens]],
  ["Ancien départ", d.ancienneHeure],
  ["Nouveau départ", d.nouvelleHeure],
])}
<p>Si le nouvel horaire ne te convient pas, tu peux annuler ta réservation depuis ton tableau de bord.</p>
${btn(`${d.appUrl}/dashboard`, "Voir ma réservation")}`,
  );
  return { subject, html };
}

type DemandesPassagersEmailData = {
  conducteurPrenom: string;
  demandes: Array<{
    passager: string;
    programme: string;
    date: string;
    heure: string;
    sens: "aller" | "retour";
    pickupAdresse: string;
    distance: string | null;
    placeLibre: boolean;
  }>;
  appUrl: string;
};

/** Alerte aux conducteurs : une ou plusieurs demandes sans conducteur (v55). */
export function emailDemandesPassagers(d: DemandesPassagersEmailData) {
  const nb = d.demandes.length;
  const avecPlace = d.demandes.some((x) => x.placeLibre);
  const subject =
    nb === 1
      ? `${d.demandes[0].passager} cherche une place le ${d.demandes[0].date}`
      : `${nb} personnes cherchent une place`;
  const cartes = d.demandes
    .map((x) => {
      const rows: Array<[string, string]> = [
        ["Qui", escapeHtml(x.passager)],
        ["Programme", escapeHtml(x.programme)],
        ["Date", `${x.date} · ${x.heure}`],
        ["Sens", SENS_LABEL[x.sens]],
        ["Départ", escapeHtml(x.pickupAdresse)],
      ];
      if (x.distance) rows.push(["Distance", `${x.distance} de ton départ`]);
      if (nb > 1) rows.push(["Ta voiture", x.placeLibre ? "Tu as de la place" : "Pas encore de trajet"]);
      return infoBox(rows);
    })
    .join("");
  const html = shell(
    nb === 1 ? "Quelqu'un cherche une place" : "Des fidèles cherchent une place",
    `<p>Bonjour ${escapeHtml(d.conducteurPrenom)},</p>
<p>${
      avecPlace
        ? "Il te reste de la place ce jour-là. Tu peux choisir qui tu emmènes en un clic, la personne est prévenue aussitôt."
        : "Personne n'a encore de place ce jour-là. Si tu viens en voiture, tu peux proposer un trajet."
    }</p>
${cartes}
${btn(`${d.appUrl}/dashboard#demandes`, avecPlace ? "Choisir qui j'emmène" : "Voir les demandes")}
<p style="color:#64748b;font-size:12px;">Tu peux couper ces alertes dans ton profil, réglage « Nouvelle demande de place ».</p>`,
  );
  return { subject, html };
}
