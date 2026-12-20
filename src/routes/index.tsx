import { Link, createFileRoute } from "@tanstack/react-router";
import { BookOpen, Clapperboard, Gamepad2, Monitor } from "lucide-react";

import { Button } from "@/components/ui/button";
import { COLLECTIONS } from "@/lib/collections";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Meine Sammlung" },
      { name: "description", content: "Trag deine Sammlung ein und sortiere sie so, wie du möchtest" },
      { property: "og:title", content: "Meine Sammlung" },
      { property: "og:description", content: "Trag deine Sammlung ein und sortiere sie so, wie du möchtest" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const ICONS = { games: Gamepad2, consoles: Monitor, books: BookOpen, films: Clapperboard };

function Index() {
  return (
    <main className="collection-landing">
      <div className="landing-content mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-12 px-6 py-16">
      <div className="landing-hero">
      <div className="landing-copy">
        <h1 className="mt-4 max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
          Ordnung für deine <span className="text-primary">Sammlung</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Trag deine Sammlung ein und sortiere sie so, wie du möchtest
        </p>
        <Button asChild size="lg" className="mt-8 shadow-glow">
          <Link to="/sammlung">Zu meiner Sammlung</Link>
        </Button>
      </div>
      <img className="landing-art" src={`${import.meta.env.BASE_URL}collection-art.svg`} alt="" aria-hidden="true" />
      </div>
      <nav aria-label="Sammlungskategorien" className="landing-categories grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {COLLECTIONS.map((item) => {
          const Icon = ICONS[item.value];
          return <Link key={item.value} to="/sammlung" search={{ category: item.value }}
            className="flex items-center gap-3 rounded-lg border p-4 font-semibold transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
            <Icon className="size-5 text-primary" /> {item.label}
          </Link>;
        })}
      </nav>
      </div>
    </main>
  );
}
