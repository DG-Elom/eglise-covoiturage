import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./form";

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) redirect("/dashboard");

  const meta = user.user_metadata ?? {};
  // La photo Google, si elle existe, est gardée ; sinon on la demandera plus tard, dans le profil.
  const photoUrl =
    (meta.avatar_url as string | undefined) ??
    (meta.picture as string | undefined) ??
    null;
  const fullName =
    (meta.full_name as string | undefined) ?? (meta.name as string | undefined) ?? "";
  const [prefilledPrenom = "", ...rest] = fullName.split(" ");
  const prefilledNom = rest.join(" ");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col bg-creme px-5 py-8 dark:bg-slate-950">
      <OnboardingForm
        userId={user.id}
        defaultPhotoUrl={photoUrl}
        defaultPrenom={prefilledPrenom}
        defaultNom={prefilledNom}
      />
    </main>
  );
}
