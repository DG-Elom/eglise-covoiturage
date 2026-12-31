import { Resend } from "resend";

export function getResend() {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return new Resend(key);
}

export const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ?? "Covoiturage Église <onboarding@resend.dev>";

export async function sendEmail(to: string, subject: string, html: string) {
  const resend = getResend();
  if (!resend) {
    console.warn("[email] RESEND_API_KEY non configuré, email ignoré:", subject);
    return { skipped: true };
  }
  const { error } = await resend.emails.send({ from: FROM_EMAIL, to, subject, html });
  if (error) {
    console.error("[email] erreur envoi:", error);
    return { error };
  }
  return { ok: true };
}

export type EmailAEnvoyer = { to: string; subject: string; html: string };

/** Limite de l'API batch de Resend. */
const TAILLE_LOT = 100;

/**
 * Envoie plusieurs e-mails personnalisés en un appel par lot de 100 : un envoi
 * par destinataire dépasserait la limite de débit de Resend. Rend les adresses
 * acceptées par Resend.
 */
export async function sendEmails(messages: EmailAEnvoyer[]): Promise<Set<string>> {
  const envoyes = new Set<string>();
  if (messages.length === 0) return envoyes;
  const resend = getResend();
  if (!resend) {
    console.warn("[email] RESEND_API_KEY non configuré, lot ignoré:", messages.length);
    return envoyes;
  }
  for (let i = 0; i < messages.length; i += TAILLE_LOT) {
    const lot = messages.slice(i, i + TAILLE_LOT);
    // « permissive » : une adresse invalide n'empêche pas les autres envois.
    const { data, error } = await resend.batch.send(
      lot.map((m) => ({ from: FROM_EMAIL, ...m })),
      { batchValidation: "permissive" as const },
    );
    if (error) {
      console.error("[email] erreur envoi groupé:", error);
      continue;
    }
    const refuses = new Set((data?.errors ?? []).map((e) => e.index));
    lot.forEach((m, index) => {
      if (!refuses.has(index)) envoyes.add(m.to);
    });
  }
  return envoyes;
}
