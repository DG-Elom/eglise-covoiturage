import { LoginForm } from "./login-form";

/**
 * Écran 1 de l'inscription. Page serveur pour lire `?error=auth` (renvoyé par
 * /auth/callback) sans useSearchParams côté client.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  return <LoginForm erreurLien={error === "auth"} />;
}
