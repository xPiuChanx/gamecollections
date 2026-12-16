import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  // Public, browser-only: the recovery link in the URL is turned into a session by the client.
  ssr: false,
  beforeLoad: async () => {
    // getSession waits until the recovery link in the URL has been processed.
    const { data } = await supabase.auth.getSession();
    return { canReset: data.session !== null };
  },
  head: () => ({
    meta: [
      { title: "Neues Passwort – Spielregal" },
      { name: "description", content: "Lege ein neues Passwort für dein Spielregal fest." },
      { property: "og:title", content: "Neues Passwort – Spielregal" },
      { property: "og:description", content: "Lege ein neues Passwort für dein Spielregal fest." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { canReset } = Route.useRouteContext();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Das Passwort konnte nicht geändert werden. Bitte wähle ein anderes.");
      return;
    }
    toast.success("Passwort geändert");
    await navigate({ to: "/sammlung", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8">
        <Link to="/" className="font-mono text-xs uppercase tracking-[0.3em] text-primary">
          Spielregal
        </Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Neues Passwort</h1>
        {canReset ? (
          <form onSubmit={(e) => void submit(e)} className="mt-8 grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="new-password">Neues Passwort</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Mindestens 8 Zeichen.</p>
            </div>
            <Button type="submit" disabled={busy} className="h-11 w-full">
              Passwort speichern
            </Button>
          </form>
        ) : (
          <>
            <p className="mt-4 text-sm text-muted-foreground">
              Dieser Link ist ungültig oder abgelaufen. Fordere bitte einen neuen an.
            </p>
            <Button asChild className="mt-6 h-11 w-full">
              <Link to="/auth">Zur Anmeldung</Link>
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
