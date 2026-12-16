import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

type Mode = "signin" | "signup" | "forgot";

const MODE_COPY: Record<Mode, { title: string; submit: string }> = {
  signin: { title: "Anmelden", submit: "Anmelden" },
  signup: { title: "Konto erstellen", submit: "Konto erstellen" },
  forgot: { title: "Passwort vergessen", submit: "Link zum Zurücksetzen senden" },
};

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setNotice(null);
    setPassword("");
  }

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

  async function submitEmail(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("Falls es ein Konto mit dieser E-Mail gibt, ist ein Link zum Zurücksetzen unterwegs.");
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        // With email confirmation on there is no session until the link is clicked.
        if (!data.session) {
          setNotice("Fast geschafft: Bitte bestätige deine E-Mail über den Link in deinem Postfach.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await navigate({ to: "/sammlung", replace: true });
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("not confirmed")) {
        toast.error("Bitte bestätige zuerst deine E-Mail über den Link in deinem Postfach.");
      } else if (mode === "signin") {
        toast.error("E-Mail oder Passwort stimmt nicht.");
      } else if (mode === "signup") {
        toast.error("Das Konto konnte nicht erstellt werden. Bitte prüfe E-Mail und Passwort.");
      } else {
        toast.error("Der Link konnte nicht gesendet werden. Bitte versuch es später noch einmal.");
      }
    } finally {
      setBusy(false);
    }
  }

  const copy = MODE_COPY[mode];

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8">
        <Link to="/" className="font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Spielregal
        </Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{copy.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Deine Sammlung ist privat und auf jedem Gerät dieselbe.
        </p>

        <form onSubmit={(e) => void submitEmail(e)} className="mt-8 grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="auth-email">E-Mail</Label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {mode !== "forgot" && (
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="auth-password">Passwort</Label>
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    Passwort vergessen?
                  </button>
                )}
              </div>
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {mode === "signup" && (
                <p className="text-xs text-muted-foreground">Mindestens 8 Zeichen.</p>
              )}
            </div>
          )}
          {notice && (
            <p role="status" className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">
              {notice}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-11 w-full">
            {copy.submit}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          {mode === "signin" ? "Noch kein Konto? " : "Schon ein Konto? "}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {mode === "signin" ? "Konto erstellen" : "Zur Anmeldung"}
          </button>
        </p>

        <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          oder
          <span className="h-px flex-1 bg-border" />
        </div>

        <div className="grid gap-3">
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
