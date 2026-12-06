"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Car,
  HeartHandshake,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { AvatarUpload } from "@/components/avatar-upload";
import { VoiturePhotoUpload } from "@/components/voiture-photo-upload";
import { confirmToast } from "@/lib/confirm";
import { AddSavedPlaceModal, SavedPlacesManager, iconEmoji } from "@/components/saved-places-manager";
import { NotificationSoundToggle } from "@/components/notification-sound-toggle";
import { NotificationPreferences } from "@/components/notification-preferences";
import { geocodeAddress } from "@/lib/mapbox";
import { humanizeApiError } from "@/lib/errors";
import { UserBadges } from "@/components/user-badges";
import { InviteFriend } from "@/components/invite-friend";
import { CharteText } from "@/components/charte";
import { Button, Card, Field, Input, Label, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import { TELEPHONE_FR_PATTERN } from "@/lib/onboarding";
import type { Database } from "@/lib/supabase/types";
import { dateCharte } from "./date-charte";

type SavedPlace = Database["public"]["Tables"]["saved_places"]["Row"];

type Role = "passager" | "conducteur" | "les_deux";

type Profile = {
  id: string;
  prenom: string;
  nom: string;
  telephone: string;
  role: Role;
  voiture_modele: string | null;
  voiture_couleur: string | null;
  voiture_plaque: string | null;
  voiture_photo_url: string | null;
  photo_url: string | null;
  bio: string | null;
  is_admin: boolean | null;
  charte_acceptee_at: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
};

const PHONE_PATTERN = `^${TELEPHONE_FR_PATTERN}$`;
const PHONE_TITLE = "Numéro français à 10 chiffres (ex : 06 12 34 56 78)";
/** Contact d'urgence : souple (numéro étranger accepté), pour ne jamais bloquer l'enregistrement du profil. */
// Parenthèses et tiret échappés : l'attribut `pattern` est compilé avec le drapeau `v`.
const PHONE_URGENCE_PATTERN = "[0-9+ .\\(\\)\\-]{6,25}";

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: "passager", label: "Passager", hint: "Je cherche une place" },
  { value: "conducteur", label: "Conducteur", hint: "J'emmène des fidèles" },
  { value: "les_deux", label: "Les deux", hint: "Selon les semaines" },
];

/** Carte de section du profil : icône, titre (h2), sous-titre facultatif. */
function Section({
  icon: Icon,
  title,
  subtitle,
  action,
  children,
  className,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("space-y-4 p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-emeraude-50 text-emeraude-700 dark:bg-emerald-950/40 dark:text-emeraude-400"
          >
            <Icon className="size-5" strokeWidth={2} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-ardoise dark:text-slate-100">{title}</h2>
            {subtitle && <p className="text-base text-ardoise-pale dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function ProfilForm({ profile, email }: { profile: Profile; email: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [role, setRole] = useState<Role>(profile.role);
  const [photoUrl, setPhotoUrl] = useState<string | null>(profile.photo_url);
  const [voiturePhotoUrl, setVoiturePhotoUrl] = useState<string | null>(profile.voiture_photo_url);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [improvingBio, setImprovingBio] = useState(false);
  const isConducteur = role === "conducteur" || role === "les_deux";
  const charteLe = dateCharte(profile.charte_acceptee_at);

  async function handleImproveBio() {
    setImprovingBio(true);
    try {
      const res = await fetch("/api/ai/improve-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: bio, context: "bio" }),
      });
      const data = (await res.json()) as { improved?: string; error?: string };
      if (!res.ok) {
        toast.error(humanizeApiError(data.error));
        return;
      }
      if (data.improved) setBio(data.improved);
    } catch {
      toast.error("Pas de connexion. Réessaie dans un instant.");
    } finally {
      setImprovingBio(false);
    }
  }

  async function deleteAccount() {
    const ok = await confirmToast(
      "Supprimer définitivement ton compte ? Tes trajets, réservations et messages seront effacés.",
      { confirmLabel: "Supprimer", destructive: true },
    );
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/account/delete", { method: "POST" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(humanizeApiError(data.error));
        setDeleting(false);
        return;
      }
      toast.success("Ton compte est supprimé. À bientôt, que Dieu te garde.");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Pas de connexion. Réessaie dans un instant.");
      setDeleting(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        prenom: String(fd.get("prenom") || "").trim(),
        nom: String(fd.get("nom") || "").trim(),
        telephone: String(fd.get("telephone") || "").trim(),
        role,
        photo_url: photoUrl,
        bio: bio.trim() || null,
        emergency_contact_name: String(fd.get("emergency_contact_name") || "").trim() || null,
        emergency_contact_phone: String(fd.get("emergency_contact_phone") || "").trim() || null,
        voiture_photo_url: isConducteur ? voiturePhotoUrl : null,
        voiture_modele: isConducteur
          ? String(fd.get("voiture_modele") || "").trim() || null
          : null,
        voiture_couleur: isConducteur
          ? String(fd.get("voiture_couleur") || "").trim() || null
          : null,
        voiture_plaque: isConducteur
          ? String(fd.get("voiture_plaque") || "").trim() || null
          : null,
      } as never)
      .eq("id", profile.id);
    setLoading(false);
    if (error) {
      toast.error(humanizeApiError(error));
      return;
    }
    toast.success("C'est enregistré, merci !");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} className="space-y-6">
        <Section
          icon={UserRound}
          title="Qui je suis"
          subtitle="Les autres membres voient ton prénom, l'initiale de ton nom, ta photo et ta bio."
        >
          <div>
            <AvatarUpload
              userId={profile.id}
              prenom={profile.prenom}
              nom={profile.nom}
              value={photoUrl}
              onChange={setPhotoUrl}
            />
            <p className="mt-2 text-sm text-ardoise-pale dark:text-slate-400">
              Photo facultative : elle aide le conducteur à te reconnaître.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="profil-prenom" label="Prénom">
              <Input id="profil-prenom" name="prenom" defaultValue={profile.prenom} required autoComplete="given-name" />
            </Field>
            <Field id="profil-nom" label="Nom">
              <Input id="profil-nom" name="nom" defaultValue={profile.nom} required autoComplete="family-name" />
            </Field>
          </div>
          <Field id="profil-email" label="Adresse e-mail" hint="Elle sert à te connecter. Elle ne se change pas ici.">
            <Input id="profil-email" name="email" type="email" defaultValue={email} disabled />
          </Field>
          <Field id="profil-telephone" label="Téléphone" hint="Visible seulement par les membres de tes trajets et les responsables.">
            <Input
              id="profil-telephone"
              name="telephone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="06 12 34 56 78"
              defaultValue={profile.telephone}
              required
              pattern={PHONE_PATTERN}
              title={PHONE_TITLE}
            />
          </Field>
          <div>
            <Label htmlFor="profil-bio">
              Quelques mots sur toi{" "}
              <span className="font-normal text-ardoise-pale dark:text-slate-400">(facultatif)</span>
            </Label>
            <Textarea
              id="profil-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 280))}
              placeholder="Ce que tu fais, ce que tu aimes… De quoi rassurer ceux qui voyagent avec toi."
              rows={3}
              aria-describedby="profil-bio-compteur"
            />
            <div className="mt-1 flex items-center justify-between gap-2">
              <Button
                variant="fantome"
                size="sm"
                onClick={() => void handleImproveBio()}
                disabled={bio.trim().length < 10}
                loading={improvingBio}
              >
                {!improvingBio && <Sparkles className="size-4" aria-hidden="true" />}
                Améliorer mon texte
              </Button>
              <p id="profil-bio-compteur" className="text-sm text-ardoise-pale dark:text-slate-400">
                {bio.length}/280
              </p>
            </div>
          </div>
        </Section>

        <Section icon={Users} title="Comment je participe">
          <fieldset>
            <legend className="sr-only">Mon rôle</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ROLES.map((r) => (
                <label
                  key={r.value}
                  className={cn(
                    "flex min-h-11 cursor-pointer flex-col justify-center rounded-bouton border px-3 py-2 text-center transition",
                    "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-emeraude-600",
                    role === r.value
                      ? "border-emeraude-700 bg-emeraude-50 text-emeraude-900 dark:border-emeraude-400 dark:bg-emerald-950/40 dark:text-emeraude-200"
                      : "border-creme-300 text-ardoise-doux hover:bg-creme-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800",
                  )}
                >
                  <input
                    type="radio"
                    name="role"
                    value={r.value}
                    checked={role === r.value}
                    onChange={() => setRole(r.value)}
                    className="sr-only"
                  />
                  <span className="text-base font-semibold">{r.label}</span>
                  <span className="text-sm text-ardoise-pale dark:text-slate-400">{r.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        {isConducteur && (
          <Section icon={Car} title="Ma voiture" subtitle="Pour que tes passagers la repèrent facilement.">
            <div>
              <p className="mb-2 text-base font-medium text-ardoise-doux dark:text-slate-300">
                Photo de la voiture <span className="font-normal text-ardoise-pale dark:text-slate-400">(facultatif)</span>
              </p>
              <VoiturePhotoUpload userId={profile.id} value={voiturePhotoUrl} onChange={setVoiturePhotoUrl} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field id="profil-voiture-modele" label="Modèle">
                <Input
                  id="profil-voiture-modele"
                  name="voiture_modele"
                  defaultValue={profile.voiture_modele ?? ""}
                  placeholder="Toyota Corolla"
                />
              </Field>
              <Field id="profil-voiture-couleur" label="Couleur">
                <Input
                  id="profil-voiture-couleur"
                  name="voiture_couleur"
                  defaultValue={profile.voiture_couleur ?? ""}
                  placeholder="Blanche"
                />
              </Field>
              <Field id="profil-voiture-plaque" label="Plaque">
                <Input
                  id="profil-voiture-plaque"
                  name="voiture_plaque"
                  defaultValue={profile.voiture_plaque ?? ""}
                  placeholder="AA-123-BB"
                />
              </Field>
            </div>
          </Section>
        )}

        <Section
          icon={Phone}
          title="En cas d'urgence"
          subtitle="Un proche à appeler si besoin pendant un trajet. Visible seulement par toi et les responsables."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="profil-urgence-nom" label="Nom du proche" optional>
              <Input
                id="profil-urgence-nom"
                name="emergency_contact_name"
                defaultValue={profile.emergency_contact_name ?? ""}
                placeholder="Marie (ma sœur)"
              />
            </Field>
            <Field id="profil-urgence-tel" label="Son téléphone" optional>
              <Input
                id="profil-urgence-tel"
                name="emergency_contact_phone"
                type="tel"
                inputMode="tel"
                defaultValue={profile.emergency_contact_phone ?? ""}
                placeholder="06 12 34 56 78"
                pattern={PHONE_URGENCE_PATTERN}
                title="Chiffres, espaces, points, tirets ou + seulement"
              />
            </Field>
          </div>
        </Section>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {!loading && <Save className="size-5" aria-hidden="true" />}
          Enregistrer
        </Button>
      </form>

      <SavedPlacesSection userId={profile.id} />

      <Section icon={Bell} title="Notifications" subtitle="Choisis ce que tu veux recevoir.">
        <NotificationSoundToggle />
        <div className="border-t border-creme-200 pt-5 dark:border-slate-800">
          <NotificationPreferences userId={profile.id} isAdmin={!!profile.is_admin} />
        </div>
      </Section>

      <Section icon={HeartHandshake} title="Mes badges" subtitle="Un petit merci pour chaque pas fait ensemble.">
        <UserBadges userId={profile.id} />
      </Section>

      <InviteFriend prenom={profile.prenom} />

      <Section
        icon={ShieldCheck}
        title="Sécurité et charte"
        subtitle={charteLe ? `Tu as accepté la charte le ${charteLe}.` : undefined}
      >
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-emeraude-700 dark:text-emeraude-400">
            Relire la charte
          </summary>
          <div className="mt-2">
            <CharteText />
          </div>
        </details>
        <ul className="flex flex-wrap gap-x-4 text-base">
          <li>
            <Link
              href="/legal/confidentialite"
              className="inline-flex min-h-11 items-center font-medium text-emeraude-700 underline underline-offset-4 dark:text-emeraude-400"
            >
              Confidentialité
            </Link>
          </li>
          <li>
            <Link
              href="/legal/mentions-legales"
              className="inline-flex min-h-11 items-center font-medium text-emeraude-700 underline underline-offset-4 dark:text-emeraude-400"
            >
              Mentions légales
            </Link>
          </li>
        </ul>

        <div className="rounded-bouton border border-red-200 bg-erreur-fond p-4 dark:border-red-900/50 dark:bg-red-950/20">
          <h3 className="text-base font-semibold text-erreur-texte dark:text-red-300">Supprimer mon compte</h3>
          <p className="mt-1 text-base text-ardoise-doux dark:text-slate-300">
            Ton profil, tes trajets et tes réservations seront effacés pour de bon.
          </p>
          <Button variant="danger" size="sm" className="mt-3" onClick={deleteAccount} loading={deleting}>
            {!deleting && <Trash2 className="size-4" aria-hidden="true" />}
            Supprimer mon compte
          </Button>
        </div>
      </Section>
    </div>
  );
}

const MAX_PLACES = 8;

function SavedPlacesSection({ userId }: { userId: string }) {
  const supabase = createClient();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [managerOpen, setManagerOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newAdresse, setNewAdresse] = useState("");
  const [searching, setSearching] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("saved_places")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) {
          setPlaces(data ?? []);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, version]);

  const [pendingGeocode, setPendingGeocode] = useState<{
    adresse: string;
    lat: number;
    lng: number;
  } | null>(null);

  async function handleAdd() {
    const q = newAdresse.trim();
    if (!q) {
      toast.error("Écris une adresse d'abord.");
      return;
    }
    setSearching(true);
    const results = await geocodeAddress(q).catch(() => []);
    setSearching(false);
    if (results.length === 0) {
      toast.error("Adresse introuvable. Essaie avec le numéro, la rue et la ville.");
      return;
    }
    setPendingGeocode({
      adresse: results[0].address,
      lat: results[0].lat,
      lng: results[0].lng,
    });
    setNewAdresse("");
    setAddOpen(true);
  }

  return (
    <>
      <Section
        icon={MapPin}
        title="Mes lieux favoris"
        subtitle="Tes adresses habituelles, à un tap."
        action={
          places.length > 0 ? (
            <Button variant="fantome" size="sm" onClick={() => setManagerOpen(true)}>
              Gérer
            </Button>
          ) : undefined
        }
      >
        {loading ? (
          <div className="flex justify-center py-4" aria-busy="true">
            <Loader2 className="size-5 text-ardoise-pale motion-safe:animate-spin" aria-hidden="true" />
            <span className="sr-only">Chargement de tes lieux</span>
          </div>
        ) : (
          <>
            {places.length === 0 ? (
              <p className="text-base text-ardoise-pale dark:text-slate-400">
                Aucun lieu pour l&apos;instant. Ajoute ton domicile ou ton travail pour aller plus vite.
              </p>
            ) : (
              <ul className="space-y-2">
                {places.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 text-base text-ardoise-doux dark:text-slate-300">
                    <span aria-hidden="true">{iconEmoji(p.icon)}</span>
                    <span className="font-semibold">{p.label}</span>
                    <span className="truncate text-sm text-ardoise-pale dark:text-slate-400">{p.adresse}</span>
                  </li>
                ))}
              </ul>
            )}

            {places.length < MAX_PLACES && (
              <div>
                <Label htmlFor="profil-lieu-adresse">Ajouter une adresse</Label>
                <div className="flex gap-2">
                  <Input
                    id="profil-lieu-adresse"
                    type="text"
                    value={newAdresse}
                    onChange={(e) => setNewAdresse(e.target.value)}
                    placeholder="12 rue Serpenoise, Metz"
                    autoComplete="street-address"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAdd();
                      }
                    }}
                    className="flex-1"
                  />
                  <Button onClick={() => void handleAdd()} disabled={!newAdresse.trim()} loading={searching}>
                    {!searching && <Plus className="size-5" aria-hidden="true" />}
                    Ajouter
                  </Button>
                </div>
              </div>
            )}
            <p className="text-sm text-ardoise-pale dark:text-slate-400">
              {places.length}/{MAX_PLACES} lieux
            </p>
          </>
        )}
      </Section>

      {managerOpen && (
        <SavedPlacesManager
          userId={userId}
          onClose={() => {
            setManagerOpen(false);
            setVersion((v) => v + 1);
          }}
        />
      )}

      {addOpen && pendingGeocode && (
        <AddSavedPlaceModal
          adresse={pendingGeocode.adresse}
          lat={pendingGeocode.lat}
          lng={pendingGeocode.lng}
          userId={userId}
          onClose={() => {
            setAddOpen(false);
            setPendingGeocode(null);
          }}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
    </>
  );
}
