"use client";

import { useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/supabase/types";
import { Button, IconButton, Input, Label } from "@/components/ui";
import { cn } from "@/lib/utils";

type SavedPlace = Database["public"]["Tables"]["saved_places"]["Row"];

const ICON_OPTIONS = [
  { value: "home", emoji: "🏠", label: "Maison" },
  { value: "work", emoji: "💼", label: "Travail" },
  { value: "church", emoji: "⛪", label: "Église" },
  { value: "pin", emoji: "📍", label: "Épingle" },
  { value: "school", emoji: "🎓", label: "École" },
  { value: "heart", emoji: "❤️", label: "Favori" },
] as const;

export type IconValue = (typeof ICON_OPTIONS)[number]["value"];

export function iconEmoji(icon: string | null): string {
  return ICON_OPTIONS.find((o) => o.value === icon)?.emoji ?? "📍";
}

/** Choix d'icône : boutons 44 px, nommés, état « choisi » annoncé. */
function ChoixIcone({ value, onChange }: { value: string; onChange: (v: IconValue) => void }) {
  return (
    <div role="group" aria-label="Icône du lieu" className="flex flex-wrap gap-2">
      {ICON_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          aria-label={opt.label}
          aria-pressed={value === opt.value}
          className={cn(
            "inline-flex size-11 items-center justify-center rounded-bouton text-xl transition",
            value === opt.value
              ? "bg-emeraude-100 ring-2 ring-emeraude-700 dark:bg-emerald-900/50 dark:ring-emeraude-400"
              : "hover:bg-creme-200 dark:hover:bg-slate-800",
          )}
        >
          <span aria-hidden="true">{opt.emoji}</span>
        </button>
      ))}
    </div>
  );
}

type Props = {
  userId: string;
  onClose: () => void;
};

type FormState = {
  label: string;
  icon: IconValue;
};

export function SavedPlacesManager({ userId, onClose }: Props) {
  const supabase = createClient();
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ label: "", icon: "pin" });
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("saved_places")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) toast.error(error.message);
        else setPlaces(data ?? []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  function startEdit(place: SavedPlace) {
    setEditingId(place.id);
    setForm({
      label: place.label,
      icon: (ICON_OPTIONS.find((o) => o.value === place.icon)?.value ?? "pin") as IconValue,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({ label: "", icon: "pin" });
  }

  async function saveEdit() {
    if (!editingId) return;
    const trimmed = form.label.trim();
    if (!trimmed) {
      toast.error("Donne un nom à ce lieu.");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("saved_places")
      .update({ label: trimmed, icon: form.icon })
      .eq("id", editingId);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPlaces((prev) =>
      prev.map((p) =>
        p.id === editingId ? { ...p, label: trimmed, icon: form.icon } : p,
      ),
    );
    cancelEdit();
    toast.success("Lieu mis à jour");
  }

  async function deletePlace(id: string) {
    setDeletingId(id);
    const { error } = await supabase.from("saved_places").delete().eq("id", id);
    setDeletingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPlaces((prev) => prev.filter((p) => p.id !== id));
    toast.success("Lieu supprimé");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lieux-titre"
        className="w-full max-w-md rounded-carte bg-white shadow-flottante dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-creme-200 px-5 py-3 dark:border-slate-700">
          <h2 id="lieux-titre" className="text-lg font-bold text-ardoise dark:text-slate-100">
            Mes lieux favoris
          </h2>
          <IconButton onClick={onClose} aria-label="Fermer" icon={<X className="size-5" />} />
        </div>

        <div className="max-h-[60vh] space-y-2 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex justify-center py-8" aria-busy="true">
              <Loader2 className="size-5 text-ardoise-pale motion-safe:animate-spin" aria-hidden="true" />
              <span className="sr-only">Chargement de tes lieux</span>
            </div>
          ) : places.length === 0 ? (
            <p className="py-6 text-center text-base text-ardoise-pale dark:text-slate-400">
              Aucun lieu pour l&apos;instant.
            </p>
          ) : (
            places.map((place) =>
              editingId === place.id ? (
                <div
                  key={place.id}
                  className="space-y-3 rounded-bouton border border-emeraude-200 bg-emeraude-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/30"
                >
                  <ChoixIcone value={form.icon} onChange={(v) => setForm((f) => ({ ...f, icon: v }))} />
                  <div>
                    <Label htmlFor={`lieu-nom-${place.id}`}>Nom du lieu</Label>
                    <Input
                      id={`lieu-nom-${place.id}`}
                      type="text"
                      value={form.label}
                      onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                      placeholder="Maison, Travail…"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveEdit();
                        if (e.key === "Escape") cancelEdit();
                      }}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="secondaire" size="sm" onClick={cancelEdit}>
                      Annuler
                    </Button>
                    <Button size="sm" onClick={() => void saveEdit()} loading={saving}>
                      Enregistrer
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  key={place.id}
                  className="flex items-center gap-2 rounded-bouton border border-creme-200 bg-white py-1 pl-3 pr-1 dark:border-slate-700 dark:bg-slate-800/40"
                >
                  <span className="shrink-0 text-lg" aria-hidden="true">
                    {iconEmoji(place.icon)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-ardoise dark:text-slate-100">{place.label}</p>
                    <p className="truncate text-sm text-ardoise-pale dark:text-slate-400">{place.adresse}</p>
                  </div>
                  <IconButton
                    onClick={() => startEdit(place)}
                    aria-label={`Renommer ${place.label}`}
                    icon={<Pencil className="size-5" />}
                  />
                  <IconButton
                    onClick={() => void deletePlace(place.id)}
                    disabled={deletingId === place.id}
                    aria-label={`Supprimer ${place.label}`}
                    className="hover:text-erreur-texte"
                    icon={
                      deletingId === place.id ? (
                        <Loader2 className="size-5 motion-safe:animate-spin" />
                      ) : (
                        <Trash2 className="size-5" />
                      )
                    }
                  />
                </div>
              ),
            )
          )}
        </div>

        <div className="border-t border-creme-200 px-5 py-3 dark:border-slate-700">
          <p className="text-center text-sm text-ardoise-pale dark:text-slate-400">
            {places.length}/8 lieux enregistrés
          </p>
        </div>
      </div>
    </div>
  );
}

type AddPlaceModalProps = {
  adresse: string;
  lat: number;
  lng: number;
  userId: string;
  onClose: () => void;
  onSaved: () => void;
};

export function AddSavedPlaceModal({
  adresse,
  lat,
  lng,
  userId,
  onClose,
  onSaved,
}: AddPlaceModalProps) {
  const supabase = createClient();
  const [label, setLabel] = useState("");
  const [icon, setIcon] = useState<IconValue>("pin");
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = label.trim();
    if (!trimmed) {
      toast.error("Donne un nom à ce lieu.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("saved_places").insert({
      user_id: userId,
      label: trimmed,
      icon,
      adresse,
      position: `POINT(${lng} ${lat})`,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Lieu enregistré");
    onSaved();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ajout-lieu-titre"
        className="w-full max-w-sm rounded-carte bg-white shadow-flottante dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-creme-200 px-5 py-3 dark:border-slate-700">
          <h2 id="ajout-lieu-titre" className="text-lg font-bold text-ardoise dark:text-slate-100">
            Ajouter un lieu favori
          </h2>
          <IconButton onClick={onClose} aria-label="Fermer" icon={<X className="size-5" />} />
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="truncate text-sm text-ardoise-pale dark:text-slate-400">{adresse}</p>

          <div>
            <p className="mb-1.5 text-base font-medium text-ardoise-doux dark:text-slate-300">Icône</p>
            <ChoixIcone value={icon} onChange={setIcon} />
          </div>

          <div>
            <Label htmlFor="ajout-lieu-nom">Nom du lieu</Label>
            <Input
              id="ajout-lieu-nom"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Maison, Travail…"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") void save();
                if (e.key === "Escape") onClose();
              }}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-creme-200 px-5 py-3 dark:border-slate-700">
          <Button variant="secondaire" size="sm" onClick={onClose}>
            Annuler
          </Button>
          <Button size="sm" onClick={() => void save()} disabled={!label.trim()} loading={saving}>
            {!saving && <Plus className="size-4" aria-hidden="true" />}
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}
