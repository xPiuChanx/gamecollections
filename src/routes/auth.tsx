import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  // The session is only readable in the browser.
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/sammlung" });
  },
  head: () => ({
    meta: [
      { title: "Anmelden – Spielregal" },
      { name: "description", content: "Melde dich an, um deine Videospielsammlung zu öffnen." },
      { property: "og:title", content: "Anmelden – Spielregal" },
      {
        property: "og:description",
        content: "Melde dich an, um deine Videospielsammlung zu öffnen.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="size-[18px]!"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function signIn(provider: "google" | "lovable") {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: `${window.location.origin}/auth`,
    });
    if (result.error) {
      setBusy(false);
      toast.error("Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal.");
      return;
    }
    if (result.redirected) return;
    await navigate({ to: "/sammlung", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8">
        <Link to="/" className="font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Spielregal
        </Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Anmelden</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Deine Sammlung ist privat und auf jedem Gerät dieselbe.
        </p>
        <div className="mt-8 grid gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void signIn("google")}
            className="google-button h-11 w-full gap-2.5 px-3 text-sm font-medium"
          >
            <GoogleLogo />
            Weiter mit Google
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void signIn("lovable")}
            className="h-11 w-full gap-2.5 px-3 text-sm font-medium"
          >
            <LovableMark className="size-[18px]!" />
            Weiter mit Lovable
          </Button>
        </div>
      </div>
    </main>
  );
}
