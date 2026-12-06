"use client";

import { useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";

const MAX_BYTES = 3 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp";

type Props = {
  userId: string;
  prenom?: string | null;
  nom?: string | null;
  value: string | null;
  onChange: (url: string | null) => void;
};

export function AvatarUpload({ userId, prenom, nom, value, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState<"upload" | "remove" | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("Image trop lourde (max 3 Mo)");
      return;
    }
    setLoading("upload");
    const supabase = createClient();
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
    const path = `${userId}/avatar.${ext}`;

    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, cacheControl: "0" });

    if (error) {
      setLoading(null);
      toast.error(error.message);
      return;
    }
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    onChange(`${data.publicUrl}?v=${Date.now()}`);
    setLoading(null);
    toast.success("Photo mise à jour");
  }

  async function remove() {
    setLoading("remove");
    const supabase = createClient();
    await supabase.storage.from("avatars").remove([
      `${userId}/avatar.jpg`,
      `${userId}/avatar.jpeg`,
      `${userId}/avatar.png`,
      `${userId}/avatar.webp`,
    ]);
    onChange(null);
    setLoading(null);
    toast.success("Photo supprimée");
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <Avatar photoUrl={value} prenom={prenom} nom={nom} size="lg" />
        {loading === "upload" && (
          <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
            <Loader2 className="size-5 text-white animate-spin" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          onChange={onPick}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={loading !== null}
          className="inline-flex min-h-11 items-center gap-2 rounded-bouton border border-creme-300 bg-white px-4 text-sm font-semibold text-ardoise hover:bg-creme-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <Camera className="size-4" aria-hidden="true" />
          {value ? "Changer la photo" : "Ajouter une photo"}
        </button>
        {value && (
          <button
            type="button"
            onClick={remove}
            disabled={loading !== null}
            className="inline-flex min-h-11 items-center gap-2 rounded-bouton px-4 text-sm font-medium text-ardoise-pale hover:bg-creme-200 hover:text-erreur-texte disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-red-300"
          >
            {loading === "remove" ? (
              <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <X className="size-4" aria-hidden="true" />
            )}
            Retirer
          </button>
        )}
      </div>
    </div>
  );
}
