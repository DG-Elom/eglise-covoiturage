import { redirect } from "next/navigation";

/**
 * Les diapositives d'intro ont été retirées de l'inscription (3 écrans au
 * plus). L'ancienne adresse reste valable : le middleware envoie un compte en
 * attente vers /compte-en-attente, un compte validé arrive au tableau de bord.
 * La visite guidée reste disponible depuis le menu (« Découvrir l'app », /welcome).
 */
export default function OnboardingIntroPage() {
  redirect("/dashboard");
}
