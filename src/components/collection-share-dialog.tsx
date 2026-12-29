import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Link2, RefreshCw, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { changeCollectionShare, shareSettingsQuery } from "@/lib/collection-sharing";
import { shortenShareLink } from "@/lib/shorten-share-link";

export function CollectionShareDialog() {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [shortUrl, setShortUrl] = useState("");
  const [shortening, setShortening] = useState(false);
  const [shorteningFailed, setShorteningFailed] = useState(false);
  const queryClient = useQueryClient();
  const settings = useQuery({ ...shareSettingsQuery, enabled: open });
  const change = useMutation({
    mutationFn: changeCollectionShare,
    onSuccess: async (_, action) => {
      await queryClient.invalidateQueries({ queryKey: shareSettingsQuery.queryKey });
      setConfirmRenew(false);
      toast.success(action === "disable" ? "Freigabe deaktiviert" : "Neuer Freigabelink erstellt");
    },
    onError: () => toast.error("Die Freigabe konnte nicht geändert werden."),
  });
  const active = settings.data?.enabled === true;
  const token = active ? settings.data!.token : "";
  const url = active ? `${origin}/freigabe/${token}` : "";

  useEffect(() => {
    if (!open || !token || !url) return;
    let cancelled = false;
    setShortUrl("");
    setShorteningFailed(false);
    setShortening(true);
    void shortenShareLink(token, url).then((short) => {
      if (!cancelled) setShortUrl(short);
    }).catch(() => {
      if (!cancelled) {
        setShortUrl(url);
        setShorteningFailed(true);
      }
    }).finally(() => {
      if (!cancelled) setShortening(false);
    });
    return () => { cancelled = true; };
  }, [open, token, url]);

  return <Dialog open={open} onOpenChange={(value) => {
    setOpen(value); setConfirmRenew(false);
    if (value) {
      const host = window.location.hostname;
      const base = host.endsWith("github.io")
        ? `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, "")}`
        : host === "localhost" || host === "127.0.0.1"
          ? window.location.origin
          : "https://xpiuchanx.github.io/gamecollections";
      setOrigin(base);
    }
  }}>
    <DialogTrigger asChild><Button variant="outline" aria-label="Sammlung freigeben"><Share2 /><span className="hidden sm:inline">Freigeben</span></Button></DialogTrigger>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Sammlung freigeben</DialogTitle>
        <DialogDescription>Teile deine gesamte Sammlung mit Videospielen, Konsolen, Büchern und Filmen. Jeder mit dem Link kann sie ohne Anmeldung ansehen, suchen und filtern – aber nichts ändern.</DialogDescription>
      </DialogHeader>
      {settings.isPending ? <p role="status">Freigabe wird geladen …</p> : settings.isError ? <div className="grid gap-3"><p role="alert">Die Freigabe konnte nicht geladen werden.</p><Button variant="outline" onClick={() => void settings.refetch()}>Erneut versuchen</Button></div> : <div className="grid gap-4">
        <p className="text-sm font-medium" role="status">{active ? "Freigabe ist aktiv · Nur Lesezugang" : "Freigabe ist deaktiviert"}</p>
        {active ? <>
          <div className="grid gap-2">
            <label htmlFor="share-url" className="text-sm">Öffentlicher Leselink</label>
            <Input id="share-url" value={shortUrl || (shortening ? "Kurzlink wird erstellt …" : url)} readOnly
              onFocus={(event) => event.target.select()} />
            <Button variant="outline" disabled={shortening} onClick={async () => {
              try { await navigator.clipboard.writeText(shortUrl || url); toast.success("Link kopiert"); }
              catch { toast.error("Bitte markiere und kopiere den Link aus dem Feld."); }
            }}><Copy /> Link kopieren</Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {shorteningFailed
              ? "Der Kurzlink-Dienst war nicht erreichbar. Im Feld steht der lange Leselink."
              : "Der Kurzlink öffnet die Sammlung auf GitHub Pages. is.gd erhält den Freigabelink samt Zugriffsschlüssel. Leser brauchen kein Lovable- oder GitHub-Konto."}
          </p>
          <p className="text-sm text-muted-foreground">Der Link kann weitergegeben werden. Beim Deaktivieren oder Erneuern verliert der bisherige Link seinen Zugriff. Bereits angesehene Inhalte lassen sich nicht zurückholen.</p>
          {confirmRenew ? <div className="grid gap-3 rounded-lg border p-3">
            <p className="text-sm">Der bisherige Link wird ungültig. Möchtest du einen neuen erstellen?</p>
            <Button disabled={change.isPending} onClick={() => change.mutate("renew")}>Neuen Link erstellen</Button>
            <Button variant="ghost" disabled={change.isPending} onClick={() => setConfirmRenew(false)}>Abbrechen</Button>
          </div> : <Button variant="outline" disabled={change.isPending} onClick={() => setConfirmRenew(true)}><RefreshCw /> Link erneuern</Button>}
          <Button variant="destructive" disabled={change.isPending} onClick={() => change.mutate("disable")}>Freigabe deaktivieren</Button>
        </> : <>
          <p className="text-sm text-muted-foreground">Deine Sammlung bleibt privat, bis du einen Freigabelink erstellst. Frühere Links bleiben ungültig.</p>
          <Button disabled={change.isPending} onClick={() => change.mutate("renew")}><Link2 /> Freigabelink erstellen</Button>
        </>}
      </div>}
    </DialogContent>
  </Dialog>;
}
