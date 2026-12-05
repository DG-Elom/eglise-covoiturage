"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Church, Mail, MailCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Logo } from "@/components/logo";
import { Button, Card, Field, Input } from "@/components/ui";

const EMAIL_COOLDOWN_SECONDS = 60;

/*
 * Texte prêt pour une connexion par code à 6 chiffres. Il suppose de changer
 * les modèles d'e-mail Supabase (pas fait) : ne pas l'afficher avant.
 * « On t'a envoyé un code à 6 chiffres. Tape-le ici pour te connecter. »
 */

export function LoginForm({ erreurLien = false }: { erreurLien?: boolean }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState<"google" | "email" | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [envoyeA, setEnvoyeA] = useState<string | null>(null);
  const configured = isSupabaseConfigured();
  const supabase = configured ? createClient() : null;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function signInWithGoogle() {
    if (!supabase) return;
    setLoading("google");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback` },
    });
    if (error) {
      toast.error("La connexion avec Google n'a pas marché. Réessaie, ou utilise ton e-mail.");
      setLoading(null);
    }
  }

  async function signInWithEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || cooldown > 0) return;
    setLoading("email");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback` },
    });
    setLoading(null);
    if (error) {
      if (error.message?.includes("rate_limit") || error.message?.includes("rate limit")) {
        toast.error("Trop de demandes d'un coup. Réessaie dans quelques minutes.");
      } else {
        toast.error("L'envoi n'a pas marché. Vérifie ton adresse e-mail et réessaie.");
      }
      return;
    }
    setEnvoyeA(email);
    setCooldown(EMAIL_COOLDOWN_SECONDS);
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-creme px-5 py-10 dark:bg-slate-950">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-3 text-center">
          <div className="flex justify-center">
            <Logo size="lg" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ardoise dark:text-slate-100">
            Covoiturage ICC Metz
          </h1>
          <p className="flex items-center justify-center gap-2 text-base text-ardoise-pale dark:text-slate-400">
            <Church className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
            Allons au culte ensemble.
          </p>
        </div>

        {erreurLien && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-bouton bg-attente-fond p-3 text-base text-attente-texte dark:bg-slate-800 dark:text-corail-200"
          >
            <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            Ce lien de connexion a expiré ou a déjà servi. Demande-en un nouveau ci-dessous.
          </p>
        )}

        {!configured && (
          <div className="flex items-start gap-2 rounded-bouton border border-or-600 bg-or-50 p-3 text-sm text-or-texte">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Configuration manquante. Renseigne <code>NEXT_PUBLIC_SUPABASE_URL</code> et{" "}
              <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> dans <code>.env.local</code>.
            </span>
          </div>
        )}

        <Card className="space-y-5 p-6">
          <Button
            variant="secondaire"
            size="lg"
            fullWidth
            onClick={signInWithGoogle}
            loading={loading === "google"}
            disabled={loading !== null || !configured}
          >
            {loading !== "google" && <GoogleIcon />}
            Continuer avec Google
          </Button>

          <div className="relative" aria-hidden="true">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-creme-300 dark:border-slate-700" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-white px-2 text-ardoise-pale dark:bg-slate-900 dark:text-slate-400">
                ou avec ton e-mail
              </span>
            </div>
          </div>

          {envoyeA ? (
            <div role="status" className="space-y-3 rounded-bouton bg-emeraude-50 p-4 text-ardoise dark:bg-emeraude-900/30 dark:text-slate-100">
              <p className="flex items-center gap-2 text-base font-semibold">
                <MailCheck className="size-5 text-emeraude-700 dark:text-emeraude-400" aria-hidden="true" />
                C&apos;est envoyé !
              </p>
              <p className="text-base">
                Un lien de connexion part vers <strong className="break-all">{envoyeA}</strong>.
                Ouvre-le <strong>sur ce téléphone</strong> : tu seras connecté·e directement.
              </p>
              <p className="text-sm text-ardoise-pale dark:text-slate-400">
                Rien reçu ? Regarde dans les courriers indésirables.
              </p>
              <Button
                variant="fantome"
                size="sm"
                fullWidth
                disabled={cooldown > 0}
                onClick={() => setEnvoyeA(null)}
              >
                {cooldown > 0
                  ? `Renvoyer un lien dans ${cooldown} s`
                  : "Renvoyer un lien ou changer d'adresse"}
              </Button>
            </div>
          ) : (
            <form onSubmit={signInWithEmail} className="space-y-3">
              <Field id="login-email" label="Adresse e-mail">
                <Input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  placeholder="toi@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                size="lg"
                fullWidth
                loading={loading === "email"}
                disabled={loading !== null || !configured || cooldown > 0}
              >
                {loading !== "email" && <Mail className="size-5" aria-hidden="true" />}
                {cooldown > 0
                  ? `Lien envoyé ! Réessayer dans ${cooldown} s`
                  : "Recevoir un lien de connexion"}
              </Button>
              <p className="text-center text-sm text-ardoise-pale dark:text-slate-400">
                Pas de mot de passe : on t&apos;envoie un lien, tu cliques, c&apos;est tout.
              </p>
            </form>
          )}
        </Card>

        <p className="text-center text-sm text-ardoise-pale dark:text-slate-400">
          Nouveau ? Ton compte se crée à la première connexion, en moins de 2 minutes.
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}
