import Link from "next/link";
import { CarFront } from "lucide-react";
import { EmptyState, buttonVariants } from "@/components/ui";

/**
 * Message clair quand un trajet n'est pas accessible (B23), au lieu d'un
 * retour muet vers l'accueil. Même texte que le trajet n'existe pas, ait été
 * supprimé ou appartienne à quelqu'un d'autre : on ne révèle rien de plus.
 */
export function TrajetIntrouvable() {
  return (
    <EmptyState
      icon={<CarFront className="size-8" strokeWidth={2} />}
      title="Ce trajet est introuvable"
      description="Il a peut-être été supprimé, ou le lien n'est plus valable. Tes trajets sont toujours sur ton accueil."
      action={
        <div className="flex flex-col items-center gap-2 sm:flex-row">
          <Link href="/dashboard" className={buttonVariants({ variant: "primaire" })}>
            Retour à l&apos;accueil
          </Link>
          <Link href="/trajets/recherche" className={buttonVariants({ variant: "secondaire" })}>
            Chercher un trajet
          </Link>
        </div>
      }
    />
  );
}
