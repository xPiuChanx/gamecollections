import { Link, createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Spielregal – deine Videospielsammlung" },
      {
        name: "description",
        content:
          "Sortiere deine Videospiele nach Plattform, Genre, Spielstatus, digital oder retail und eigenen Kategorien.",
      },
      { property: "og:title", content: "Spielregal – deine Videospielsammlung" },
      {
        property: "og:description",
        content:
          "Sortiere deine Videospiele nach Plattform, Genre, Spielstatus, digital oder retail und eigenen Kategorien.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const SHELF = [
  { label: "Plattform", example: "Switch · PC · PS5", tone: "bg-chart-1" },
  { label: "Genre", example: "Rollenspiel · Shooter", tone: "bg-chart-3" },
  { label: "Spielstatus", example: "Ungespielt → Durchgespielt", tone: "bg-chart-2" },
  { label: "Digital / Retail", example: "Steam · eShop · Modul", tone: "bg-chart-4" },
  { label: "Eigene Kategorien", example: "Koop · Favorit · Geliehen", tone: "bg-chart-5" },
];

function Index() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-12 px-6 py-16">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-primary">Spielregal</p>
        <h1 className="mt-4 max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-7xl">
          Ordnung für deinen <span className="text-primary">Pile of Shame</span>.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Trag deine Videospiele ein und sortiere sie so, wie du sie suchst – auf jedem Gerät, nur
          für dich.
        </p>
        <Button asChild size="lg" className="mt-8 shadow-glow">
          <Link to="/sammlung">Zu meiner Sammlung</Link>
        </Button>
      </div>

      <ul className="grid gap-3 sm:grid-cols-5">
        {SHELF.map((item) => (
          <li key={item.label} className="rounded-lg border bg-card p-4">
            <span className={`block h-1.5 w-8 rounded-full ${item.tone}`} />
            <p className="mt-4 font-semibold">{item.label}</p>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{item.example}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
