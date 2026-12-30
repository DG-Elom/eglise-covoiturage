import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aujourdhuiParis } from "@/lib/annulation";
import { formatDateFr } from "@/lib/annulation-notify-logic";
import {
  DELAI_EMAIL_SANS_PLACE_MS,
  emailAutorise,
  identitePublique,
  planifierAlertes,
  texteAlerte,
  type DemandeAAlerter,
} from "@/lib/demandes-notify-logic";
import { formatDistance } from "@/lib/distance";
import { sendEmails, type EmailAEnvoyer } from "@/lib/email/send";
import { emailDemandesPassagers } from "@/lib/email/templates";
import { lirePoint } from "@/lib/geo-point";
import { placesRestantes, type Offre, type SensDemande, type SensTrajet } from "@/lib/placement";
import { sendPushTo } from "@/lib/push";
import { creerClientService } from "@/lib/supabase/service";
import type { Database } from "@/lib/supabase/types";

/**
 * Alertes « quelqu'un cherche une place » (v55). Les fonctions de ce fichier
 * s'appellent dans `after()` (ou en attente) : jamais en promesse perdue, la
 * fonction serverless s'arrêterait avant l'envoi.
 */

type Client = SupabaseClient<Database>;

export type BilanAlerte = {
  /** Demandes encore actives et à venir parmi celles reçues. */
  demandes: number;
  conducteurs: number;
  avecPlace: number;
  emails: number;
  pushs: number;
};

const BILAN_VIDE: BilanAlerte = { demandes: 0, conducteurs: 0, avecPlace: 0, emails: 0, pushs: 0 };

/** Dates de trajet à venir encore ouvertes, avec leurs places restantes. */
export async function chargerOffres(
  client: Client,
  filtre: { dates: string[]; culteIds: string[] },
): Promise<Offre[]> {
  if (filtre.dates.length === 0 || filtre.culteIds.length === 0) return [];
  const { data, error } = await client
    .from("trajets_instances")
    .select(
      `id, date,
       trajets!inner ( conducteur_id, culte_id, actif, sens, places_total, heure_depart, depart_position ),
       reservations ( statut )`,
    )
    .in("date", filtre.dates)
    .eq("annule_par_conducteur", false)
    .eq("trajets.actif", true)
    .in("trajets.culte_id", filtre.culteIds);
  if (error) {
    console.error("[demandes-notify] lecture trajets", error.message);
    return [];
  }
  const lignes = (data ?? []) as unknown as Array<{
    id: string;
    date: string;
    trajets: {
      conducteur_id: string;
      culte_id: string;
      sens: SensTrajet;
      places_total: number;
      heure_depart: string;
      depart_position: unknown;
    };
    reservations: Array<{ statut: string }>;
  }>;
  return lignes.map((l) => ({
    trajet_instance_id: l.id,
    conducteur_id: l.trajets.conducteur_id,
    culte_id: l.trajets.culte_id,
    date: l.date,
    sens: l.trajets.sens,
    heure_depart: l.trajets.heure_depart,
    places_restantes: placesRestantes(l.trajets.places_total, l.reservations ?? []),
    position: lirePoint(l.trajets.depart_position),
  }));
}

async function chargerDemandes(client: Client, ids: string[]): Promise<DemandeAAlerter[]> {
  const { data, error } = await client
    .from("demandes_passager")
    .select(
      `id, passager_id, culte_id, date, sens, pickup_adresse, pickup_position,
       culte:cultes ( libelle, heure ),
       passager:profiles!demandes_passager_passager_id_fkey ( prenom, nom, suspended )`,
    )
    .in("id", ids)
    .eq("statut", "active")
    .gte("date", aujourdhuiParis());
  if (error) {
    console.error("[demandes-notify] lecture demandes", error.message);
    return [];
  }
  const lignes = (data ?? []) as unknown as Array<{
    id: string;
    passager_id: string;
    culte_id: string;
    date: string;
    sens: SensDemande;
    pickup_adresse: string;
    pickup_position: unknown;
    culte: { libelle: string; heure: string } | null;
    passager: { prenom: string; nom: string; suspended: boolean } | null;
  }>;
  return lignes
    .filter((l) => l.passager && !l.passager.suspended)
    .map((l) => ({
      id: l.id,
      passager_id: l.passager_id,
      passager: identitePublique(l.passager?.prenom ?? null, l.passager?.nom ?? null),
      culte_id: l.culte_id,
      culte: l.culte?.libelle ?? "Programme",
      heure: (l.culte?.heure ?? "").slice(0, 5),
      date: l.date,
      sens: l.sens,
      pickup_adresse: l.pickup_adresse,
      position: lirePoint(l.pickup_position),
    }));
}

async function chargerEmails(client: Client, ids: string[]): Promise<Map<string, string>> {
  const emails = new Map<string, string>();
  const TAILLE = 10;
  for (let i = 0; i < ids.length; i += TAILLE) {
    await Promise.all(
      ids.slice(i, i + TAILLE).map(async (id) => {
        const { data } = await client.auth.admin.getUserById(id);
        if (data?.user?.email) emails.set(id, data.user.email);
      }),
    );
  }
  return emails;
}

/**
 * Prévient les conducteurs (push + e-mail) des demandes données, une seule
 * alerte par conducteur, et tient le journal demandes_notifications.
 */
export async function prevenirConducteurs(
  demandeIds: string[],
  opts: {
    appUrl: string;
    exclure?: string[];
    seulement?: string[];
    /** Prévient aussi les admins par push (nouvelle demande). */
    prevenirAdmins?: boolean;
  },
): Promise<BilanAlerte> {
  const ids = [...new Set(demandeIds)];
  if (ids.length === 0) return BILAN_VIDE;
  const client = creerClientService();
  if (!client) {
    console.warn("[demandes-notify] SUPABASE_SERVICE_ROLE_KEY manquant, alertes ignorées");
    return BILAN_VIDE;
  }

  const demandes = await chargerDemandes(client, ids);
  if (demandes.length === 0) return BILAN_VIDE;

  const [offres, { data: profils, error: profilsErr }] = await Promise.all([
    chargerOffres(client, {
      dates: [...new Set(demandes.map((d) => d.date))],
      culteIds: [...new Set(demandes.map((d) => d.culte_id))],
    }),
    client
      .from("profiles")
      .select("id, prenom, role, is_admin")
      .eq("suspended", false)
      .eq("statut_compte", "valide"),
  ]);
  if (profilsErr || !profils) {
    console.error("[demandes-notify] lecture profils", profilsErr?.message);
    return { ...BILAN_VIDE, demandes: demandes.length };
  }

  const conducteurs = profils.filter((p) => p.role === "conducteur" || p.role === "les_deux");
  const prenoms = new Map(profils.map((p) => [p.id, p.prenom]));
  const alertes = planifierAlertes(demandes, offres, new Set(conducteurs.map((p) => p.id)), opts);
  const destinataires = alertes.map((a) => a.conducteur_id);
  const maintenant = new Date();

  const hier = new Date(maintenant.getTime() - DELAI_EMAIL_SANS_PLACE_MS).toISOString();
  const [{ data: prefs }, { data: journal }, { data: emailsRecents }] = await Promise.all([
    client.from("notification_preferences").select("user_id, new_request").in("user_id", destinataires),
    client
      .from("demandes_notifications")
      .select("demande_id, conducteur_id, nb_envois, push_le, email_le")
      .in("demande_id", demandes.map((d) => d.id)),
    client
      .from("demandes_notifications")
      .select("conducteur_id, email_le")
      .in("conducteur_id", destinataires)
      .gte("email_le", hier),
  ]);
  const refus = new Set((prefs ?? []).filter((p) => p.new_request === false).map((p) => p.user_id));
  const dernierEmail = new Map<string, string>();
  for (const l of emailsRecents ?? []) {
    const connu = dernierEmail.get(l.conducteur_id);
    if (l.email_le && (!connu || l.email_le > connu)) dernierEmail.set(l.conducteur_id, l.email_le);
  }

  const aPrevenir = alertes.filter((a) => !refus.has(a.conducteur_id));
  const parMail = aPrevenir.filter((a) =>
    emailAutorise(a, dernierEmail.get(a.conducteur_id) ?? null, maintenant),
  );
  const adresses = await chargerEmails(client, parMail.map((a) => a.conducteur_id));
  const messages: EmailAEnvoyer[] = parMail.flatMap((a) => {
    const to = adresses.get(a.conducteur_id);
    if (!to) return [];
    const mail = emailDemandesPassagers({
      conducteurPrenom: prenoms.get(a.conducteur_id) ?? "",
      demandes: a.lignes.map((l) => ({
        passager: l.demande.passager,
        programme: l.demande.culte,
        date: formatDateFr(l.demande.date),
        heure: l.demande.heure,
        sens: l.demande.sens,
        pickupAdresse: l.demande.pickup_adresse,
        distance: l.distance_km === null ? null : formatDistance(l.distance_km),
        placeLibre: l.place_libre,
      })),
      appUrl: opts.appUrl,
    });
    return [{ to, ...mail }];
  });

  const [mails, pushs] = await Promise.all([
    sendEmails(messages).catch((e) => {
      console.error("[demandes-notify] e-mails", e);
      return new Set<string>();
    }),
    Promise.all(
      aPrevenir.map((a) =>
        sendPushTo(a.conducteur_id, "new_request", {
          ...texteAlerte(a),
          url: `${opts.appUrl}/dashboard#demandes`,
        }).catch((e) => {
          console.warn("[demandes-notify] push", e);
          return 0;
        }),
      ),
    ),
  ]);

  const envois = new Map((journal ?? []).map((l) => [`${l.demande_id}:${l.conducteur_id}`, l]));
  const horodatage = maintenant.toISOString();
  const lignes = aPrevenir.flatMap((a, i) => {
    const mailParti = mails.has(adresses.get(a.conducteur_id) ?? "");
    const pushParti = pushs[i] > 0;
    // Ni mail ni push : la personne n'a pas été prévenue, le journal ne le prétend pas.
    if (!mailParti && !pushParti) return [];
    return a.lignes.map((l) => {
      const avant = envois.get(`${l.demande.id}:${a.conducteur_id}`);
      return {
        demande_id: l.demande.id,
        conducteur_id: a.conducteur_id,
        place_libre: l.place_libre,
        nb_envois: (avant?.nb_envois ?? 0) + 1,
        dernier_envoi_le: horodatage,
        push_le: pushParti ? horodatage : (avant?.push_le ?? null),
        email_le: mailParti ? horodatage : (avant?.email_le ?? null),
      };
    });
  });
  if (lignes.length > 0) {
    const { error } = await client.from("demandes_notifications").upsert(lignes);
    if (error) console.error("[demandes-notify] journal", error.message);
  }

  const joints = new Set(lignes.map((l) => l.conducteur_id));
  const bilan: BilanAlerte = {
    demandes: demandes.length,
    conducteurs: joints.size,
    avecPlace: new Set(lignes.filter((l) => l.place_libre).map((l) => l.conducteur_id)).size,
    emails: mails.size,
    pushs: pushs.filter((n) => n > 0).length,
  };

  if (opts.prevenirAdmins) {
    const [d] = demandes;
    const suite =
      bilan.avecPlace > 0
        ? `${bilan.avecPlace} conducteur${bilan.avecPlace > 1 ? "s" : ""} avec une place prévenu${bilan.avecPlace > 1 ? "s" : ""}.`
        : "Aucun conducteur n'a de place ce jour-là.";
    await Promise.all(
      profils
        .filter((p) => p.is_admin && p.id !== d.passager_id && !joints.has(p.id))
        .map((p) =>
          sendPushTo(p.id, "new_request", {
            title: `Demande de ${d.passager}`,
            body: `${d.sens === "aller" ? "Aller" : "Retour"}, ${d.culte}, ${formatDateFr(d.date)}. ${suite}`,
            url: `${opts.appUrl}/admin/demandes`,
          }).catch((e) => console.warn("[demandes-notify] push admin", e)),
        ),
    );
  }

  return bilan;
}

type ResaBesoin = {
  passager_id: string;
  sens: SensDemande;
  trajets_instances: { date: string; trajets: { culte_id: string; conducteur_id: string } } | null;
};

/**
 * Un conducteur vient d'annuler : les passagers qu'il avait acceptés cherchent
 * de nouveau (la demande est rouverte par le trigger v55). Prévient les autres.
 */
export async function alerterDemandesRouvertes(
  reservationIds: string[],
  opts: { appUrl: string },
): Promise<void> {
  const client = creerClientService();
  if (!client || reservationIds.length === 0) return;
  // traitee_le : posée à l'acceptation, absente d'une demande restée en attente.
  const { data } = await client
    .from("reservations")
    .select("passager_id, sens, trajets_instances!inner ( date, trajets!inner ( culte_id, conducteur_id ) )")
    .in("id", reservationIds)
    .not("traitee_le", "is", null);
  const resas = ((data ?? []) as unknown as ResaBesoin[]).filter((r) => r.trajets_instances);
  if (resas.length === 0) return;

  const { data: actives } = await client
    .from("demandes_passager")
    .select("id, passager_id, culte_id, date, sens")
    .eq("statut", "active")
    .in("passager_id", [...new Set(resas.map((r) => r.passager_id))])
    .gte("date", aujourdhuiParis());
  const cle = (passager: string, culte: string, date: string, sens: string) =>
    [passager, culte, date, sens].join(":");
  const concernees = new Set(
    resas.map((r) =>
      cle(r.passager_id, r.trajets_instances!.trajets.culte_id, r.trajets_instances!.date, r.sens),
    ),
  );
  await prevenirConducteurs(
    (actives ?? [])
      .filter((d) => concernees.has(cle(d.passager_id, d.culte_id, d.date, d.sens)))
      .map((d) => d.id),
    {
      appUrl: opts.appUrl,
      exclure: [...new Set(resas.map((r) => r.trajets_instances!.trajets.conducteur_id))],
    },
  );
}

/**
 * Un passager vient de libérer une place : dit au conducteur qui attend
 * encore pour cette date.
 */
export async function alerterPlaceLiberee(
  reservationIds: string[],
  opts: { appUrl: string },
): Promise<void> {
  const client = creerClientService();
  if (!client || reservationIds.length === 0) return;
  const { data } = await client
    .from("reservations")
    .select("passager_id, sens, trajets_instances!inner ( date, trajets!inner ( culte_id, conducteur_id ) )")
    .in("id", reservationIds);
  for (const r of (data ?? []) as unknown as ResaBesoin[]) {
    if (!r.trajets_instances) continue;
    const { date, trajets } = r.trajets_instances;
    const { data: attente } = await client
      .from("demandes_passager")
      .select("id")
      .eq("statut", "active")
      .eq("culte_id", trajets.culte_id)
      .eq("date", date)
      .neq("passager_id", r.passager_id);
    await prevenirConducteurs((attente ?? []).map((d) => d.id), {
      appUrl: opts.appUrl,
      seulement: [trajets.conducteur_id],
    });
  }
}
